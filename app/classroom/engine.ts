import {
  classroomResults, normalizeRaceAnswer,
  type ChatMessage, type RoomMember, type RoomRound, type RoomSnapshot, type RoundOptions, type ScoreAward,
} from './protocol.ts';

export type StoredMember = RoomMember & { tokenHash: string };
type StoredRound = Omit<RoomRound, 'solution'> & {
  answers: string[]; linkScore: boolean; timing?: { countdown: number; duration: number };
};
export type StoredRoom = {
  code: string;
  revision: number;
  expiresAt: number;
  status: 'open' | 'ended';
  members: StoredMember[];
  messages: ChatMessage[];
  round: StoredRound | null;
  awards: ScoreAward[];
};

export type Command =
  | { action: 'join'; member: StoredMember }
  | { action: 'leave' | 'clear' | 'end'; actor: string }
  | { action: 'kick'; actor: string; memberId: string }
  | { action: 'chat'; actor: string; id: string; value: string }
  | { action: 'start'; actor: string; id: string; prepare?: boolean } & RoundOptions
  | { action: 'closeRound' | 'beginRound' | 'cancelRecording'; actor: string; roundId: string }
  | { action: 'answer'; actor: string; id: string; roundId: string; value: string };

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

function getMember(room: StoredRoom, id: string) {
  const member = room.members.find((item) => item.id === id);
  if (!member) throw new RoomFault('session_invalid', 401);
  return member;
}

function publicMember({ id, name, role }: StoredMember): RoomMember { return { id, name, role }; }

export function createClassroom(code: string, member: StoredMember, at: number): StoredRoom {
  return { code, revision: 1, expiresAt: at + 8 * 60 * 60 * 1000, status: 'open', members: [member], messages: [], round: null, awards: [] };
}

export function classroomSnapshot(room: StoredRoom, memberId: string, at: number): RoomSnapshot {
  assertActive(room, at);
  const self = publicMember(getMember(room, memberId));
  let round: RoomRound | null = null;
  if (room.round) {
    const { answers, linkScore: _, timing: _timing, ...info } = room.round;
    const closed = info.closed || (!info.listening && info.endsAt <= at);
    round = { ...info, closed, ...(closed ? { solution: answers[0] } : {}) };
  }
  return {
    code: room.code, revision: room.revision, serverAt: at, status: room.status,
    self, members: room.members.map(publicMember), messages: room.messages,
    awards: self.role === 'teacher' ? room.awards : [], round,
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
    return update({ members: [...room.members, command.member] });
  }

  const member = getMember(room, command.actor);
  if (command.action === 'chat') {
    if (room.messages.some((message) => message.id === command.id && message.memberId === member.id)) return room;
    const entry = { id: command.id, memberId: member.id, name: member.name, text: command.value, at };
    return update({ messages: [...room.messages.slice(-119), entry] });
  }
  if (command.action === 'answer') {
    if (member.role !== 'student') throw new RoomFault('student_only', 403);
    const round = room.round;
    if (!round || command.roundId !== round.id || round.closed || (!round.listening && round.endsAt <= at)) {
      throw new RoomFault('round_closed', 409);
    }
    if (round.listening || at < round.startedAt) throw new RoomFault('not_started', 409);
    if (round.ranking.some((rank) => rank.memberId === member.id) ||
        round.submissions.some((answer) => answer.id === command.id && answer.memberId === member.id)) return room;
    if (round.submissions.filter((answer) => answer.memberId === member.id).length >= 12) {
      throw new RoomFault('attempt_limit', 429);
    }
    const correct = classroomResults(round.mode, round.answers, command.value);
    const previousElapsed = round.ranking.at(-1)?.elapsed ?? 0;
    const rank = { memberId: member.id, name: member.name, elapsed: Math.max(previousElapsed, at - round.startedAt) };
    const submission = { id: command.id, memberId: member.id, name: member.name, at, text: command.value, correct };
    return update({
      round: {
        ...round,
        submissions: [...round.submissions, submission],
        ranking: correct ? [...round.ranking, rank] : round.ranking,
      },
      awards: correct && round.linkScore && round.ranking.length === 0
        ? [...room.awards, { ...rank, roundId: round.id }] : room.awards,
    });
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
      return update({ members: room.members.filter((item) => item.id !== command.memberId) });
    case 'clear':
      return update({ messages: [] });
    case 'end':
    case 'leave':
      return update({ status: 'ended', round: room.round ? { ...room.round, listening: false, closed: true } : null });
    case 'closeRound':
    case 'beginRound':
    case 'cancelRecording': {
      if (!room.round || room.round.id !== command.roundId) throw new RoomFault('round_closed', 409);
      const { round } = room;
      if (command.action === 'closeRound') {
        return update({ round: { ...round, listening: false, closed: true } });
      }
      if (!round.listening || round.closed || !round.timing) return room;
      if (command.action === 'cancelRecording') return update({ round: null });
      const startedAt = at + round.timing.countdown * 1000;
      return update({
        round: { ...round, startedAt, endsAt: startedAt + round.timing.duration * 1000, listening: false, timing: undefined },
      });
    }
    case 'start': {
      if (room.round?.id === command.id) return room;
      if (room.round && !room.round.closed && (room.round.listening || room.round.endsAt > at)) throw new RoomFault('round_active', 409);
      if (!command.answers.some((answer) => normalizeRaceAnswer(command.mode, answer))) {
        throw new RoomFault('answer_required', 400);
      }
      const listening = Boolean(command.prepare && command.audio);
      const startedAt = listening ? 0 : at + command.countdown * 1000;
      return update({
        round: {
          id: command.id, mode: command.mode, difficulty: command.difficulty, prompt: command.prompt,
          audio: command.audio, answers: command.answers, startedAt, endsAt: listening ? 0 : startedAt + command.duration * 1000,
          listening, timing: listening ? { countdown: command.countdown, duration: command.duration } : undefined,
          closed: false, linkScore: command.linkScore, submissions: [], ranking: [],
        },
      });
    }
  }
}
