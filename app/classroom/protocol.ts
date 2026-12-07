export type ClassroomLocale = 'zh' | 'en' | 'ko' | 'ja' | 'es' | 'fr';
export type RoomMember = { id: string; name: string; role: 'teacher' | 'student'; online: boolean };
export type ChatMessage = {
  id: string;
  memberId: string;
  name: string;
  text: string;
  at: number;
  round: number;
  role: RoomMember['role'];
  correct?: boolean;
  first?: boolean;
};
export type MessageMark = { id: string; memberId: string; kind: 'correct' | 'first'; enabled: boolean };
export type RoomSnapshot = {
  code: string;
  status: 'open' | 'ended';
  revision: number;
  serverAt: number;
  self: RoomMember;
  members: RoomMember[];
  messages: ChatMessage[];
  round: number;
};
export type RoomSession = { code: string; token: string };
export type RoomAction =
  | { action: 'create'; name: string }
  | { action: 'join'; code: string; name: string }
  | ({ action: 'view' | 'presence' | 'clear' | 'end' | 'leave' } & RoomSession)
  | ({ action: 'kick'; memberId: string } & RoomSession)
  | ({ action: 'chat'; id: string; value: string } & RoomSession)
  | ({ action: 'newRound'; round: number } & RoomSession)
  | ({ action: 'mark' } & RoomSession & MessageMark);

export function normalizeRoomCode(value: string) {
  return value.trim().toUpperCase();
}
