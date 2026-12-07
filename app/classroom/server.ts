import { classroomCommand, classroomSnapshot, createClassroom, RoomFault, type Command, type StoredMember, type StoredRoom } from './engine.ts';
import { classroomReactionEmojis, normalizeRoomCode, type RoomSession } from './protocol.ts';
import { sqliteClassroomStore, type ClassroomStore } from './sqlite-store.ts';

type Row = { code: string; revision: number; expires_at: string; state: StoredRoom };
type Input = Record<string, unknown>;
const roomAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codePattern = /^[A-Z2-9]{8}$/;
const identifierPattern = /^[a-zA-Z0-9_-]{1,80}$/;
const encoder = new TextEncoder();

function serverTime() {
  return performance.timeOrigin + performance.now();
}

function roundNumber(input: Input) {
  if (typeof input.round !== 'number' || !Number.isSafeInteger(input.round) || input.round < 1) {
    throw new RoomFault('invalid_request', 400);
  }
  return input.round;
}

function httpStore(url: string, key = ''): ClassroomStore {
  async function rows(query: URLSearchParams, method = 'GET', state?: StoredRoom): Promise<Row[] | null> {
    const body: Row | undefined = state && {
      code: state.code, revision: state.revision, expires_at: new Date(state.expiresAt).toISOString(), state,
    };
    const response = await fetch(`${url}/rest/v1/classroom_rooms?${query}`, {
      method,
      headers: {
        ...(key ? { apikey: key, Authorization: `Bearer ${key}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        Prefer: method === 'DELETE' ? 'return=minimal' : 'return=representation',
      },
      body: body && JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 409 && method === 'POST') return null;
    if (!response.ok) throw new RoomFault('unavailable', 503);
    return response.status === 204 ? [] : await response.json();
  }

  return {
    async find(code) {
      return (await rows(new URLSearchParams({ code: `eq.${code}` })))?.[0]?.state;
    },
    async create(room) {
      return Boolean((await rows(new URLSearchParams(), 'POST', room))?.length);
    },
    async update(room, revision) {
      const where = new URLSearchParams({ code: `eq.${room.code}`, revision: `eq.${revision}` });
      return Boolean((await rows(where, 'PATCH', room))?.length);
    },
    async prune(expiredBefore) {
      await rows(new URLSearchParams({ expires_at: `lt.${new Date(expiredBefore).toISOString()}` }), 'DELETE');
    },
  };
}

async function database(): Promise<ClassroomStore> {
  const local = process.env.CWE_CLASSROOM_LOCAL_DB_URL;
  if (local) {
    const url = new URL(local);
    if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(url.hostname)) {
      throw new RoomFault('unavailable', 503);
    }
    return httpStore(url.origin);
  }
  const filename = process.env.CWE_CLASSROOM_DB_PATH;
  if (filename) return sqliteClassroomStore(filename);
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new RoomFault('unavailable', 503);
  return httpStore(url.replace(/\/$/, ''), key);
}

function value(input: Input, field: string, max: number) {
  const raw = input[field];
  if (typeof raw !== 'string') throw new RoomFault('invalid_request', 400);
  const text = raw.trim();
  if (!text || text.length > max) throw new RoomFault('invalid_request', 400);
  return text;
}

function identifier(input: Input, field: string) {
  const id = value(input, field, 80);
  if (!identifierPattern.test(id)) throw new RoomFault('invalid_request', 400);
  return id;
}

function roomCode(input: Input) {
  const code = normalizeRoomCode(value(input, 'code', 12));
  if (!codePattern.test(code)) throw new RoomFault('room_missing', 404);
  return code;
}

function name(input: Input) {
  const name = value(input, 'name', 40).normalize('NFC');
  if (/[\p{Cc}\p{Cf}]/u.test(name)) throw new RoomFault('invalid_request', 400);
  return name;
}

async function hash(token: string) {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(token));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function identity(label: string, role: StoredMember['role']) {
  const token = `${crypto.randomUUID()}${crypto.randomUUID()}`;
  return { token, member: { id: crypto.randomUUID(), name: label, role, tokenHash: await hash(token) } };
}

function findActor(room: StoredRoom, tokenHash: string) {
  const actor = room.members.find((member) => member.tokenHash === tokenHash);
  if (!actor) throw new RoomFault('session_invalid', 401);
  return actor.id;
}

async function findRoom(store: ClassroomStore, code: string) {
  const room = await store.find(code);
  if (!room) throw new RoomFault('room_missing', 404);
  return room;
}

const channelKey = Symbol.for('cwe.classroom.notifications');
const channels = ((globalThis as typeof globalThis & { [channelKey]?: Map<string, Set<() => void>> })[channelKey] ??= new Map());

function publish(code: string) {
  for (const listener of channels.get(code) ?? []) listener();
}

export async function inputFrom(request: Request): Promise<Input> {
  if (Number(request.headers.get('content-length')) > 8192) throw new RoomFault('invalid_request', 413);
  const json = await request.text();
  if (json.length > 8192) throw new RoomFault('invalid_request', 413);
  try {
    const input: unknown = JSON.parse(json);
    if (input && typeof input === 'object' && !Array.isArray(input)) return input as Input;
  } catch {
    // Invalid JSON is handled by the shared classroom error response.
  }
  throw new RoomFault('invalid_request', 400);
}

async function mutate(store: ClassroomStore, code: string, getCommand: (room: StoredRoom) => Command, receivedAt: number) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const current = await findRoom(store, code);
    const command = getCommand(current);
    // Preserve receipt time across database retries so a slow write cannot reorder chat.
    const timed = command.action === 'chat' || command.action === 'newRound' || command.action === 'clear';
    const next = command.action === 'presence' && current.status === 'ended'
      ? current : classroomCommand(current, command, timed ? receivedAt : serverTime());
    if (next === current) return next;
    if (await store.update(next, current.revision)) {
      if (command.action !== 'presence') publish(code);
      return next;
    }
  }
  throw new RoomFault('retry', 503);
}

export async function respond(input: Input) {
  const receivedAt = serverTime();
  const store = await database();
  if (input.action === 'create') {
    const { token, member } = await identity(name(input), 'teacher');
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => roomAlphabet[byte & 31]).join('');
      const room = createClassroom(code, member, receivedAt);
      if (await store.create(room)) {
        void store.prune(receivedAt).catch(() => undefined);
        return { session: { code, token }, room: classroomSnapshot(room, member.id, Date.now()) };
      }
    }
    throw new RoomFault('retry', 503);
  }

  const code = roomCode(input);
  if (input.action === 'join') {
    const { token, member } = await identity(name(input), 'student');
    const room = await mutate(store, code, () => ({ action: 'join', member }), receivedAt);
    return { session: { code, token }, room: classroomSnapshot(room, member.id, Date.now()) };
  }

  const tokenHash = await hash(value(input, 'token', 80));
  let actor = '';
  if (input.action === 'view') {
    const room = await findRoom(store, code);
    return { room: classroomSnapshot(room, findActor(room, tokenHash), Date.now()) };
  }
  const room = await mutate(store, code, (current) => {
    actor = findActor(current, tokenHash);
    switch (input.action) {
      case 'chat': return {
        action: 'chat', actor, id: identifier(input, 'id'), value: value(input, 'value', 500),
        round: input.round === undefined ? undefined : roundNumber(input),
      };
      case 'kick': return { action: 'kick', actor, memberId: identifier(input, 'memberId') };
      case 'newRound':
      case 'endRound':
        return { action: input.action, actor, round: roundNumber(input) };
      case 'react': {
        const emoji = classroomReactionEmojis.find((choice) => choice === input.emoji);
        if (!emoji || typeof input.enabled !== 'boolean') throw new RoomFault('invalid_request', 400);
        return { action: 'react', actor, id: identifier(input, 'id'), memberId: identifier(input, 'memberId'), emoji, enabled: input.enabled };
      }
      case 'mark': {
        if ((input.kind !== 'correct' && input.kind !== 'first') || typeof input.enabled !== 'boolean') {
          throw new RoomFault('invalid_request', 400);
        }
        return { action: 'mark', actor, id: identifier(input, 'id'), memberId: identifier(input, 'memberId'), kind: input.kind, enabled: input.enabled };
      }
      case 'presence':
      case 'clear':
      case 'end':
      case 'leave': return { action: input.action, actor };
      default: throw new RoomFault('invalid_request', 400);
    }
  }, receivedAt);
  return { room: room.members.some((member) => member.id === actor) ? classroomSnapshot(room, actor, Date.now()) : null };
}

export function errorResponse(error: unknown) {
  const fault = error instanceof RoomFault ? error : new RoomFault('unavailable', 503);
  return Response.json({ error: fault.code }, { status: fault.status, headers: { 'Cache-Control': 'no-store' } });
}

export async function classroomEvents(input: Input, signal: AbortSignal) {
  const session: RoomSession = { code: roomCode(input), token: value(input, 'token', 80) };
  const { room } = await respond({ ...session, action: 'view' });
  const callbacks = channels.get(session.code) ?? new Set();
  channels.set(session.code, callbacks);
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = () => {
        if (!signal.aborted) controller.enqueue(encoder.encode('data: update\n\n'));
      };
      const timer = setInterval(send, 8000);
      cleanup = () => {
        clearInterval(timer);
        callbacks.delete(send);
        if (callbacks.size === 0) channels.delete(session.code);
        signal.removeEventListener('abort', close);
      };
      const close = () => { cleanup(); controller.close(); };
      if (signal.aborted || room?.status === 'ended') close();
      else {
        callbacks.add(send);
        signal.addEventListener('abort', close, { once: true });
        send();
      }
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: {
    'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  } });
}
