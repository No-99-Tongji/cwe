'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomAction, RoomSession, RoomSnapshot } from './protocol';

type RoomResult = { room: RoomSnapshot | null; session?: RoomSession; error?: string };
type SessionCommand = Exclude<RoomAction, { action: 'create' | 'join' }>;
type WithoutSession<T> = T extends RoomSession ? Omit<T, keyof RoomSession> : never;

async function callRoom(action: RoomAction, signal?: AbortSignal) {
  const response = await fetch('/api/classroom', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action), signal,
  });
  const result = await response.json() as RoomResult;
  if (!response.ok) throw new Error(result.error || 'unavailable');
  return result;
}

const terminalErrors = new Set(['session_invalid', 'room_missing', 'room_expired']);
const errorCode = (error: unknown) => error instanceof Error ? error.message : 'unavailable';

export function useClassroom(kind: 'teacher' | 'student', code = '') {
  const key = `cwe-classroom-session:${kind}:${code}`;
  const [session, setSession] = useState<RoomSession | null>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);
  const [connected, setConnected] = useState(false);
  const [adjustment, setAdjustment] = useState(0);
  const inFlight = useRef(false);

  useEffect(() => {
    setRoom(null);
    let saved: RoomSession | null = null;
    try {
      const item = JSON.parse(sessionStorage.getItem(key) ?? 'null');
      if (typeof item?.token === 'string' && typeof item?.code === 'string') saved = item;
    } catch { /* Session storage can be unavailable in a private window. */ }
    setSession(saved);
    setReady(true);
  }, [key]);

  const remember = useCallback((next: RoomSession | null) => {
    try {
      if (next) sessionStorage.setItem(key, JSON.stringify(next));
      else sessionStorage.removeItem(key);
    } catch { /* Room can continue for this page visit. */ }
    setSession(next);
  }, [key]);

  const apply = useCallback((snapshot: RoomSnapshot | null, sentAt: number) => {
    if (snapshot) {
      setAdjustment(snapshot.serverAt - (sentAt + Date.now()) / 2);
      setRoom((current) => {
        if (current?.code === snapshot.code && (current.revision > snapshot.revision ||
          (current.revision === snapshot.revision && current.serverAt > snapshot.serverAt))) return current;
        return snapshot;
      });
    } else setRoom(null);
  }, []);

  useEffect(() => {
    setConnected(false);
    if (!session || (room?.code === session.code && room.status === 'ended')) return;
    const abort = new AbortController();
    let reading = false;
    let again = false;
    let nextConnection: ReturnType<typeof setTimeout> | undefined;
    let fallback: ReturnType<typeof setInterval> | undefined;

    const refresh = async () => {
      if (abort.signal.aborted) return;
      if (reading) { again = true; return; }
      reading = true;
      const at = Date.now();
      try {
        const result = await callRoom({ ...session, action: 'view' }, abort.signal);
        if (!abort.signal.aborted) {
          apply(result.room, at);
          setConnected(true);
        }
      } catch (error) {
        if (abort.signal.aborted) return;
        const issue = errorCode(error);
        setConnected(false);
        if (terminalErrors.has(issue)) {
          setError(issue);
          apply(null, at);
          remember(null);
        }
      } finally {
        reading = false;
        if (again) { again = false; void refresh(); }
      }
    };

    const listen = async () => {
      try {
        const response = await fetch('/api/classroom/events', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(session), signal: abort.signal,
        });
        if (!response.ok || !response.body) return;
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let remainder = '';
        try {
          for (;;) {
            const chunk = await reader.read();
            if (chunk.done) break;
            remainder += decoder.decode(chunk.value, { stream: true });
            const messages = remainder.split('\n\n');
            remainder = messages.pop() ?? '';
            if (messages.length) void refresh();
          }
        } finally {
          reader.releaseLock();
        }
      } catch { /* The periodic read also supports a proxy that buffers streams. */ }
      finally {
        if (!abort.signal.aborted) nextConnection = setTimeout(() => void listen(), 3000);
      }
    };

    void refresh();
    void listen();
    fallback = setInterval(() => void refresh(), 3000);
    return () => {
      abort.abort();
      clearInterval(fallback);
      clearTimeout(nextConnection);
    };
  }, [session, room?.code, room?.status, apply, remember]);

  const perform = useCallback(async (input: RoomAction) => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setPending(true);
    setError('');
    const at = Date.now();
    try {
      const result = await callRoom(input);
      apply(result.room, at);
      if (result.session) remember(result.session);
      if (input.action === 'leave' && !result.room) remember(null);
      return true;
    } catch (error) {
      const issue = errorCode(error);
      setError(issue);
      if ('token' in input && terminalErrors.has(issue)) {
        apply(null, at);
        remember(null);
      }
      return false;
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }, [apply, remember]);

  const command = useCallback((input: WithoutSession<SessionCommand>) => {
    return session ? perform({ ...input, ...session }) : Promise.resolve(false);
  }, [session, perform]);

  const reset = useCallback(() => {
    remember(null);
    setRoom(null);
    setError('');
  }, [remember]);

  return { room, error, pending, ready, connected, adjustment, perform, command, reset, restoring: !!session && !room };
}

export type ClassroomConnection = ReturnType<typeof useClassroom>;
