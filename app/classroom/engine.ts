import { classroomReactionEmojis, type ChatMessage, type MessageMark, type ReactionChange, type ReactionEmoji,
  type RoomMember, type RoomSnapshot, type RoundPlacement, type RoundResult } from './protocol.ts';

export type StoredMember = Omit<RoomMember, 'online'> & { tokenHash: string; lastSeenAt?: number };
type StoredMessage = Omit<ChatMessage, 'round' | 'role' | 'reactions'> & Partial<Pick<ChatMessage, 'round' | 'role'>> & {
  reactions?: Partial<Record<ReactionEmoji, string[]>>;
};
export type StoredRoom = {
  code: string;
  revision: number;
  expiresAt: number;
  status: 'open' | 'ended';
  members: StoredMember[];
  messages: StoredMessage[];
  roundStarts?: number[];
  roundResults?: RoundResult[];
  // Keep marked answers eligible after their messages leave the chat window.
  correctAnswers?: RoundPlacement[];
  clearedAt?: number;
};

export type Command =
  | { action: 'join'; member: StoredMember }
  | { action: 'presence' | 'leave' | 'clear' | 'end'; actor: string }
  | { action: 'kick'; actor: string; memberId: string }
  | { action: 'chat'; actor: string; id: string; value: string; round?: number }
  | { action: 'newRound' | 'endRound'; actor: string; round: number }
  | ({ action: 'react'; actor: string } & ReactionChange)
  | ({ action: 'mark'; actor: string } & MessageMark);

const presenceWindow = 65_000;
const minimumPresenceWriteInterval = 12_000;

export class RoomFault extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

function assertActive(room: StoredRoom, at: number) {
  if (room.expiresAt <= at) throw new RoomFault('room_expired', 410);
}

function publicMember({ id, name, role, lastSeenAt }: StoredMember, at: number, open: boolean): RoomMember {
  return { id, name, role, online: open && lastSeenAt !== undefined && at - lastSeenAt < presenceWindow };
}

function publicMessage({ reactions, ...message }: StoredMessage, teacherId: string | undefined, viewerId: string): ChatMessage {
  return {
    ...message,
    role: message.role ?? (message.memberId === teacherId ? 'teacher' : 'student'),
    round: message.round ?? 1,
    reactions: classroomReactionEmojis.flatMap((emoji) => {
      const participants = reactions?.[emoji];
      return participants?.length ? [{ emoji, count: participants.length, mine: participants.includes(viewerId) }] : [];
    }),
  };
}

function placement({ id, memberId, name, at }: StoredMessage): RoundPlacement {
  return { messageId: id, memberId, name, at };
}

function correctAnswers(room: StoredRoom, round: number) {
  return room.correctAnswers ?? room.messages
    .filter((message) => message.correct && (message.round ?? 1) === round)
    .map(placement);
}

export function createClassroom(code: string, member: StoredMember, at: number): StoredRoom {
  return {
    code, revision: 1, expiresAt: at + 8 * 60 * 60 * 1000, status: 'open',
    members: [{ ...member, lastSeenAt: at }], messages: [], roundStarts: [],
  };
}

export function classroomSnapshot(room: StoredRoom, memberId: string, at: number): RoomSnapshot {
  assertActive(room, at);
  const members = room.members.map((member) => publicMember(member, at, room.status === 'open'));
  const self = members.find((member) => member.id === memberId);
  if (!self) throw new RoomFault('session_invalid', 401);
  const teacher = members.find((member) => member.role === 'teacher');
  const round = (room.roundStarts?.length ?? 0) + 1;
  const results = room.roundResults ?? [];
  return {
    code: room.code, revision: room.revision, serverAt: at, status: room.status, self, members,
    messages: room.messages.map((message) => publicMessage(message, teacher?.id, memberId)),
    round, roundClosed: results.at(-1)?.round === round,
    results: results.filter((result) => result.at > (room.clearedAt ?? 0)),
  };
}

export function classroomCommand(room: StoredRoom, command: Command, at: number): StoredRoom {
  assertActive(room, at);
  if (room.status === 'ended') throw new RoomFault('room_ended', 409);
  const update = (patch: Partial<StoredRoom>): StoredRoom => ({ ...room, ...patch, revision: room.revision + 1 });

  if (command.action === 'join') {
    if (room.members.length >= 61) throw new RoomFault('room_full', 409);
    if (room.members.some((member) => member.name.localeCompare(command.member.name, undefined, { sensitivity: 'accent' }) === 0)) {
      throw new RoomFault('name_taken', 409);
    }
    return update({ members: [...room.members, { ...command.member, lastSeenAt: at }] });
  }

  const member = room.members.find((item) => item.id === command.actor);
  if (!member) throw new RoomFault('session_invalid', 401);
  const roundStarts = room.roundStarts ?? [];
  const round = roundStarts.length + 1;
  const results = room.roundResults ?? [];
  const latestResult = results.at(-1);
  const roundClosed = latestResult?.round === round;
  const members = at > (member.lastSeenAt ?? 0)
    ? room.members.map((item) => item.id === member.id ? { ...item, lastSeenAt: at } : item)
    : room.members;

  if (command.action === 'presence') {
    return at - (member.lastSeenAt ?? 0) >= minimumPresenceWriteInterval ? update({ members }) : room;
  }

  if (command.action === 'chat') {
    if (room.messages.some((message) => message.id === command.id && message.memberId === member.id)) return room;
    const receivedRound = roundStarts.findLastIndex((start) => start <= at) + 2;
    if (member.role === 'student') {
      if (receivedRound !== round || (command.round !== undefined && command.round !== round)) {
        throw new RoomFault('round_changed', 409);
      }
      if (roundClosed) throw new RoomFault('round_closed', 409);
    }
    if (at < (room.clearedAt ?? 0)) return room;
    const entry: StoredMessage = {
      id: command.id, memberId: member.id, name: member.name, role: member.role, text: command.value, at, round: receivedRound,
    };
    const ordered = [...room.messages, entry].sort((left, right) => left.at - right.at);
    return update({ members, messages: ordered.slice(-120) });
  }

  if (command.action === 'react') {
    const target = room.messages.find((message) => message.id === command.id && message.memberId === command.memberId);
    if (!target) throw new RoomFault('message_missing', 404);
    const participants = target.reactions?.[command.emoji] ?? [];
    if (participants.includes(member.id) === command.enabled) return room;
    const selected = command.enabled ? [...participants, member.id] : participants.filter((id) => id !== member.id);
    const reactions = { ...target.reactions, [command.emoji]: selected };
    return update({ members, messages: room.messages.map((message) => message === target ? { ...target, reactions } : message) });
  }

  if (command.action === 'leave' && member.role === 'student') {
    return update({ members: room.members.filter((item) => item.id !== member.id) });
  }
  if (member.role !== 'teacher') throw new RoomFault('teacher_only', 403);

  switch (command.action) {
    case 'kick':
      if (!room.members.some((item) => item.id === command.memberId && item.role === 'student')) {
        throw new RoomFault('student_missing', 404);
      }
      return update({ members: members.filter((item) => item.id !== command.memberId) });
    case 'clear':
      return update({
        members,
        clearedAt: Math.max(room.clearedAt ?? 0, at),
        messages: room.messages.filter((message) => message.at > at),
        correctAnswers: correctAnswers(room, round).filter((answer) => answer.at > at),
      });
    case 'end':
    case 'leave':
      return update({ status: 'ended' });
    case 'newRound': {
      if (command.round !== round) return room;
      if (!roundClosed) throw new RoomFault('round_still_open', 409);
      return update({ members, roundStarts: [...roundStarts, Math.max(at, latestResult.at)], correctAnswers: [] });
    }
    case 'endRound': {
      if (command.round !== round || roundClosed) return room;
      const ranked = [...correctAnswers(room, round)].sort((left, right) => left.at - right.at);
      const seen = new Set<string>();
      const placements = ranked.filter((answer) => {
        if (seen.has(answer.memberId)) return false;
        seen.add(answer.memberId);
        return true;
      });
      const winner = placements[0];
      const messages = room.messages.map((message) => {
        if ((message.round ?? 1) !== round) return message;
        const first = message.memberId === winner?.memberId && message.id === winner.messageId;
        return first !== !!message.first ? { ...message, first } : message;
      });
      return update({ members, messages, roundResults: [...results, { round, at, placements }] });
    }
    case 'mark': {
      const target = room.messages.find((message) => message.id === command.id && message.memberId === command.memberId);
      if (!target || target.memberId === member.id) throw new RoomFault('message_missing', 404);
      if ((target.round ?? 1) !== round) throw new RoomFault('round_changed', 409);
      if (roundClosed) throw new RoomFault('round_closed', 409);

      const correct = command.kind === 'correct' ? command.enabled : command.enabled || !!target.correct;
      const answers = correctAnswers(room, round).filter((answer) => answer.messageId !== target.id || answer.memberId !== target.memberId);
      if (correct) answers.push(placement(target));
      const messages = room.messages.map((message) => {
        if (message !== target) {
          return command.kind === 'first' && command.enabled && message.first && (message.round ?? 1) === round
            ? { ...message, first: false } : message;
        }
        if (command.kind === 'first') {
          return { ...message, first: command.enabled, correct };
        }
        return { ...message, correct: command.enabled, first: command.enabled && !!message.first };
      });
      return update({ members, messages, correctAnswers: answers });
    }
  }
}
