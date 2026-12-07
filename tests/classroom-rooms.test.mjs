import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { POST } from '../app/api/classroom/route.ts';
import { POST as events } from '../app/api/classroom/events/route.ts';
import { startClassroomDatabase } from '../scripts/classroom-preview.mjs';

function request(body, signal) {
  return new Request('http://localhost/api/classroom', { method: 'POST', body: JSON.stringify(body), signal });
}

async function command(body, status = 200) {
  const result = await POST(request(body));
  const json = await result.json();
  assert.equal(result.status, status, JSON.stringify(json));
  return json;
}

test('broadcasts messages and persists teacher moderation across concurrent requests', { timeout: 20000 }, async () => {
  const database = await startClassroomDatabase();
  process.env.CWE_CLASSROOM_LOCAL_DB_URL = database.url;
  const signal = new AbortController();
  try {
    const { session: teacher } = await command({ action: 'create', name: 'Coach' });
    const { session: student } = await command({ action: 'join', code: teacher.code, name: '小明' });
    const { session: other } = await command({ action: 'join', code: teacher.code, name: 'Julie' });
    const stream = await events(request(student, signal.signal));
    assert.match(stream.headers.get('Content-Type'), /text\/event-stream/);
    const reader = stream.body.getReader();
    const decoder = new TextDecoder();
    assert.match(decoder.decode((await reader.read()).value), /update/);
    await command({ ...teacher, action: 'chat', id: 't1', value: 'Nǐ hǎo!' });
    assert.match(decoder.decode((await reader.read()).value), /update/);
    assert.equal((await command({ ...student, action: 'view' })).room.messages[0].text, 'Nǐ hǎo!');
    assert.equal((await command({ ...student, action: 'presence' })).room.self.online, true);
    await command({ ...student, action: 'clear' }, 403);
    await command({ ...student, action: 'newRound', round: 1 }, 403);
    await command({ ...teacher, action: 'start' }, 400);
    const [studentRoom, secondRoom] = await Promise.all([student, other].map(async (session, index) => (await command({
      ...session, action: 'chat', id: `answer-${index}`, value: index ? 'ni3hao3' : '你好',
    })).room));
    const choose = (index, memberId, session = teacher) => command({
      ...session, action: 'mark', id: `answer-${index}`, memberId, kind: 'first', enabled: true,
    }, session === teacher ? 200 : 403);
    await choose(0, studentRoom.self.id, student);
    await Promise.all([choose(0, studentRoom.self.id), choose(1, secondRoom.self.id)]);
    const moderated = (await command({ ...other, action: 'view' })).room;
    assert.equal(moderated.messages.filter((message) => message.first).length, 1);
    assert.equal(moderated.messages.filter((message) => message.correct).length, 2);
    assert.doesNotMatch(JSON.stringify(moderated), /tokenHash|ranking|awards/);
    await command({ ...teacher, action: 'newRound', round: 1 }, 409);
    const react = (session, enabled, emoji = '👍', status = 200) => command({
      ...session, action: 'react', id: 'answer-0', memberId: studentRoom.self.id, emoji, enabled,
    }, status);
    await Promise.all([react(student, true), react(other, true)]);
    await react(other, true, '✅', 400);
    const reactionView = (await command({ ...teacher, action: 'view' })).room;
    assert.deepEqual(reactionView.messages.find((message) => message.id === 'answer-0').reactions, [{ emoji: '👍', count: 2, mine: false }]);
    await react(student, false);
    await command({ ...other, action: 'endRound', round: 1 }, 403);
    const endedRound = (await command({ ...teacher, action: 'endRound', round: 1 })).room;
    assert.equal(endedRound.roundClosed, true);
    assert.equal(endedRound.results[0].placements.length, 2);
    await command({ ...other, action: 'chat', id: 'paused', value: '你好', round: 1 }, 409);
    const next = (await command({ ...teacher, action: 'newRound', round: 1 })).room;
    assert.equal(next.roundClosed, false);
    assert.equal(next.results.length, 1);
    assert.equal(next.round, 2);
    assert.equal(next.messages.length, 3);
    await command({ ...teacher, action: 'clear' });
    assert.deepEqual((await command({ ...other, action: 'view' })).room.messages, []);
    await command({ ...teacher, action: 'kick', memberId: studentRoom.self.id });
    await command({ ...student, action: 'view' }, 401);
    await command({ ...teacher, action: 'end' });
    assert.equal((await command({ ...other, action: 'view' })).room.status, 'ended');
  } finally {
    signal.abort();
    delete process.env.CWE_CLASSROOM_LOCAL_DB_URL;
    await database.close();
  }
});


test('standalone deployment keeps a classroom across process restarts', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'cwe-classroom-data-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filename = join(directory, 'runtime', 'rooms.sqlite');
  function separateProcess(body) {
    const { error, status, stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import { readFileSync } from 'node:fs';
      import { POST } from './app/api/classroom/route.ts';
      const response = await POST(new Request('http://localhost/api/classroom', {
        method: 'POST', body: readFileSync(0, 'utf8'),
      }));
      console.log(JSON.stringify({ status: response.status, result: await response.json() }));
    `], {
      encoding: 'utf8', input: JSON.stringify(body), timeout: 10_000,
      env: { ...process.env, CWE_CLASSROOM_LOCAL_DB_URL: '', CWE_CLASSROOM_DB_PATH: filename,
        SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '' },
    });
    if (error) throw error;
    assert.equal(status, 0, stderr);
    const output = JSON.parse(stdout);
    assert.equal(output.status, 200, output.result.error);
    return output.result;
  }
  const { session } = separateProcess({ action: 'create', name: 'Deployment test' });
  separateProcess({ ...session, action: 'chat', id: 'durable-message', value: '持久化测试' });
  const { room } = separateProcess({ ...session, action: 'view' });
  assert.equal(room.messages[0].text, '持久化测试');
});
