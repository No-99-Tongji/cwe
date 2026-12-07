import { chmodSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { StoredRoom } from './engine.ts';

export type ClassroomStore = {
  find(code: string): Promise<StoredRoom | undefined>;
  create(room: StoredRoom): Promise<boolean>;
  update(room: StoredRoom, revision: number): Promise<boolean>;
  prune(expiredBefore: number): Promise<void>;
};

const stores = new Map<string, Promise<ClassroomStore>>();

async function openStore(filename: string): Promise<ClassroomStore> {
  const { DatabaseSync } = await import('node:sqlite');
  mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
  const database = new DatabaseSync(filename);
  try {
    chmodSync(filename, 0o600);
    database.exec(`
      PRAGMA busy_timeout = 2000;
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS classroom_rooms (
        code TEXT PRIMARY KEY,
        revision INTEGER NOT NULL,
        expires_at REAL NOT NULL,
        state TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS classroom_expires_at ON classroom_rooms (expires_at);
    `);
    const find = database.prepare('SELECT state FROM classroom_rooms WHERE code = ?');
    const create = database.prepare(
      'INSERT INTO classroom_rooms (code, revision, expires_at, state) VALUES (?, ?, ?, ?) ON CONFLICT(code) DO NOTHING',
    );
    const update = database.prepare(
      'UPDATE classroom_rooms SET revision = ?, expires_at = ?, state = ? WHERE code = ? AND revision = ?',
    );
    const prune = database.prepare('DELETE FROM classroom_rooms WHERE expires_at < ?');

    return {
      async find(code) {
        const row = find.get(code);
        return row ? JSON.parse(String(row.state)) as StoredRoom : undefined;
      },
      async create(room) {
        return create.run(room.code, room.revision, room.expiresAt, JSON.stringify(room)).changes === 1;
      },
      async update(room, revision) {
        return update.run(room.revision, room.expiresAt, JSON.stringify(room), room.code, revision).changes === 1;
      },
      async prune(expiredBefore) {
        prune.run(expiredBefore);
      },
    };
  } catch (error) {
    database.close();
    throw error;
  }
}

export function sqliteClassroomStore(filename: string) {
  const existing = stores.get(filename);
  if (existing) return existing;
  const store = openStore(filename).catch((error) => {
    stores.delete(filename);
    throw error;
  });
  stores.set(filename, store);
  return store;
}
