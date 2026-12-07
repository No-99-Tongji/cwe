import type { ChatMessage, MessageMark, RoomMember, RoomSnapshot } from './protocol.ts';

export type StoredMember = Omit<RoomMember, 'online'> & { tokenHash: string; lastSeenAt?: number };
type StoredMessage = Omit<ChatMessage, 'round' | 'role'> & Partial<Pick<ChatMessage, 'round' | 'role'>>;
export type StoredRoom = {
  code: string;
  revision: number;
  expiresAt: number;
  status: 'open' | 'ended';
  members: StoredMember[];
  messages: StoredMessage[];
  roundStarts?: number[];
  clearedAt?: number;
};

export type Command =
  | { action: 'join'; member: StoredMember }
  | { action: 'presence' | 'leave' | 'clear' | 'end'; actor: string }
  | { action: 'kick'; actor: string; memberId: string }
  | { action: 'chat'; actor: string; id: string; value: string }
  | { action: 'newRound'; actor: string; round: number }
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

function publicMessage(message: StoredMessage, teacherId: string | undefined): ChatMessage {
  return {
    ...message,
    role: message.role ?? (message.memberId === teacherId ? 'teacher' : 'student'),
    round: message.round ?? 1,
  };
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
  return {
    code: room.code, revision: room.revision, serverAt: at, status: room.status, self, members,
    messages: room.messages.map((message) => publicMessage(message, teacher?.id)),
    round: (room.roundStarts?.length ?? 0) + 1,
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
  const members = at > (member.lastSeenAt ?? 0)
    ? room.members.map((item) => item.id === member.id ? { ...item, lastSeenAt: at } : item)
    : room.members;

  if (command.action === 'presence') {
    return at - (member.lastSeenAt ?? 0) >= minimumPresenceWriteInterval ? update({ members }) : room;
  }

  if (command.action === 'chat') {
    if (at < (room.clearedAt ?? 0) || room.messages.some((message) => message.id === command.id && message.memberId === member.id)) return room;
    const entry: ChatMessage = {
      id: command.id, memberId: member.id, name: member.name, role: member.role, text: command.value, at,
      round: roundStarts.findLastIndex((start) => start <= at) + 2,
    };
    const ordered = [...room.messages, entry].sort((left, right) => left.at - right.at);
    return update({ members, messages: ordered.slice(-120) });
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
      return update({ members, clearedAt: Math.max(room.clearedAt ?? 0, at), messages: room.messages.filter((message) => message.at > at) });
    case 'end':
    case 'leave':
      return update({ status: 'ended' });
    case 'newRound':
      return command.round === round ? update({ members, roundStarts: [...roundStarts, Math.max(at, roundStarts.at(-1) ?? 0)] }) : room;
    case 'mark': {
      const target = room.messages.find((message) => message.id === command.id && message.memberId === command.memberId);
      if (!target || target.memberId === member.id) throw new RoomFault('message_missing', 404);
      if ((target.round ?? 1) !== round) throw new RoomFault('round_changed', 409);

      const messages = room.messages.map((message) => {
        if (message !== target) {
          return command.kind === 'first' && command.enabled && message.first && (message.round ?? 1) === round
            ? { ...message, first: false } : message;
        }
        if (command.kind === 'first') {
          return { ...message, first: command.enabled, correct: command.enabled || !!message.correct };
        }
        return { ...message, correct: command.enabled, first: command.enabled && !!message.first };
      });
      return update({ members, messages });
    }
  }
}
