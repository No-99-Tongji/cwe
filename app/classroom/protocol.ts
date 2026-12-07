export type ClassroomLocale = 'zh' | 'en' | 'ko' | 'ja' | 'es' | 'fr';
export type AnswerMode = 'hanzi' | 'pinyin';
export type RaceDifficulty = 'beginner' | 'intermediate' | 'advanced';
export type RoomMember = { id: string; name: string; role: 'teacher' | 'student' };
export type ChatMessage = { id: string; memberId: string; name: string; text: string; at: number };
export type RaceSubmission = ChatMessage & { correct: boolean };
export type RaceRank = { memberId: string; name: string; elapsed: number };
export type ScoreAward = RaceRank & { roundId: string };
export type RoomRound = {
  id: string;
  mode: AnswerMode;
  difficulty: RaceDifficulty;
  prompt: string;
  audio?: string;
  startedAt: number;
  listening?: boolean;
  endsAt: number;
  closed: boolean;
  submissions: RaceSubmission[];
  ranking: RaceRank[];
  solution?: string;
};
export type RoomSnapshot = {
  code: string;
  status: 'open' | 'ended';
  revision: number;
  serverAt: number;
  self: RoomMember;
  members: RoomMember[];
  messages: ChatMessage[];
  round: RoomRound | null;
  awards: ScoreAward[];
};
export type RoomSession = { code: string; token: string };
export type RaceBankItem = {
  id: string;
  hanzi: string;
  pinyin: string;
  numeric: string;
  source: 'word' | 'sentence';
  audio?: string;
};
export type RoundOptions = {
  mode: AnswerMode;
  difficulty: RaceDifficulty;
  prompt: string;
  answers: string[];
  audio?: string;
  countdown: number;
  duration: number;
  linkScore: boolean;
};

export type RoomAction =
  | { action: 'create'; name: string }
  | { action: 'join'; code: string; name: string }
  | ({ action: 'view' | 'clear' | 'end' | 'leave' } & RoomSession)
  | ({ action: 'kick'; memberId: string } & RoomSession)
  | ({ action: 'chat'; id: string; value: string } & RoomSession)
  | ({ action: 'answer'; id: string; value: string; roundId: string } & RoomSession)
  | ({ action: 'start'; id: string; prepare?: boolean } & RoomSession & RoundOptions)
  | ({ action: 'closeRound' | 'beginRound' | 'cancelRecording'; roundId: string } & RoomSession);

export function normalizeRoomCode(value: string) {
  return value.trim().toUpperCase();
}

export function normalizeRaceAnswer(mode: AnswerMode, value: string) {
  const normalized = value.normalize('NFKC').toLowerCase();
  if (mode === 'hanzi') return normalized.replace(/[\s\p{P}]/gu, '');
  return normalized.replace(/u:|v/g, 'ü').replace(/[05]/g, '').replace(/[\s\p{P}]/gu, '').normalize('NFC');
}

export function classroomResults(mode: AnswerMode, answers: readonly string[], value: string) {
  const normalized = normalizeRaceAnswer(mode, value);
  return normalized.length > 0 && answers.some((answer) => normalizeRaceAnswer(mode, answer) === normalized);
}
