import assert from 'node:assert/strict';
import test from 'node:test';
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

test('persists one champion across concurrent requests and broadcasts new classroom data', { timeout: 20000 }, async () => {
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
    await command({ ...student, action: 'clear' }, 403);
    await command({ ...teacher, action: 'clear' });
    assert.deepEqual((await command({ ...other, action: 'view' })).room.messages, []);
    await command({
      ...teacher, action: 'start', id: 'r1', mode: 'pinyin', difficulty: 'beginner',
      prompt: 'Listen', answers: ['nǐ hǎo', 'ni3 hao3'], countdown: 0, duration: 20, linkScore: true,
    });
    await Promise.all([student, other].map((session, index) => command({
      ...session, action: 'answer', id: `correct-${index}`, roundId: 'r1', value: 'ni3hao3',
    })));
    const teacherRoom = (await command({ ...teacher, action: 'view' })).room;
    assert.equal(teacherRoom.round.ranking.length, 2);
    assert.equal(teacherRoom.awards.length, 1);
    assert.equal(teacherRoom.awards[0].memberId, teacherRoom.round.ranking[0].memberId);
    const studentRoom = (await command({ ...student, action: 'view' })).room;
    assert.equal(studentRoom.round.solution, undefined);
    assert.deepEqual(studentRoom.awards, []);
    assert.doesNotMatch(JSON.stringify(studentRoom), /tokenHash|ni3 hao3/);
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
