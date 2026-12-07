import assert from 'node:assert/strict';
import test from 'node:test';
import { createClassroom, classroomCommand, classroomSnapshot } from '../app/classroom/engine.ts';
import { classroomResults } from '../app/classroom/protocol.ts';

const time = 1760000000000;
const host = { id: 'host', name: 'Teacher', tokenHash: 'host-hash', role: 'teacher' };
const one = { id: 'one', name: '小明', tokenHash: 'one-hash', role: 'student' };
const two = { id: 'two', name: 'Jina', tokenHash: 'two-hash', role: 'student' };

function fixture() {
  let room = createClassroom('ABCD1234EF', host, time);
  room = classroomCommand(room, { action: 'join', member: one }, time + 1);
  room = classroomCommand(room, { action: 'join', member: two }, time + 2);
  return room;
}

function start(room, mode = 'pinyin') {
  return classroomCommand(room, {
    action: 'start', actor: host.id, id: 'round-1', mode,
    prompt: '听一听', answers: mode === 'pinyin' ? ['nǐ hǎo', 'ni3 hao3'] : ['你好'],
    countdown: 3, duration: 20, difficulty: 'intermediate', linkScore: true,
  }, time + 3);
}

test('ranks first correct submissions, supports retries and awards one champion', () => {
  let room = start(fixture());
  const submit = (actor, id, value, at) =>
    room = classroomCommand(room, { action: 'answer', actor, id, roundId: 'round-1', value }, time + at);
  assert.throws(() => submit(one.id, 'early', 'nǐ hǎo', 500), /not_started/);
  submit(one.id, 'miss', 'ni2hao3', 3050);
  submit(two.id, 'first', 'NI3 HAO3', 3100);
  submit(one.id, 'second', 'nǐ hǎo', 3200);
  submit(two.id, 'replayed', 'nǐ hǎo', 3300);
  assert.deepEqual(room.round.ranking.map((row) => row.memberId), [two.id, one.id]);
  assert.equal(room.round.submissions.length, 3);
  assert.deepEqual(room.awards.map((award) => award.memberId), [two.id]);
  assert.equal(room.round.ranking[0].elapsed, 97);
  assert.throws(() => submit(one.id, 'late', 'nǐhǎo', 99999), /round_closed/);
});

test('restricts management and withholds the grading key and tokens from students', () => {
  let room = start(fixture(), 'hanzi');
  const visible = classroomSnapshot(room, one.id, time + 3500);
  assert.doesNotMatch(JSON.stringify(visible), /host-hash|one-hash|two-hash|"answers"|你好/);
  assert.throws(() => classroomCommand(room, { action: 'clear', actor: one.id }, time), /teacher_only/);
  room = classroomCommand(room, { action: 'answer', actor: two.id, id: 'win', roundId: 'round-1', value: '你 好！' }, time + 3500);
  assert.equal(room.round.ranking[0].name, two.name);
  room = classroomCommand(room, { action: 'kick', actor: host.id, memberId: two.id }, time + 3600);
  assert.throws(() => classroomSnapshot(room, two.id, time), /session_invalid/);
  room = classroomCommand(room, { action: 'end', actor: host.id }, time + 4000);
  assert.equal(classroomSnapshot(room, one.id, time + 4001).status, 'ended');
  assert.throws(() => classroomCommand(room, { action: 'join', member: two }, time + 4002), /room_ended/);
});

test('shares chat independently from the current round and clears it for all members', () => {
  let room = start(fixture());
  room = classroomCommand(room, { action: 'chat', actor: one.id, id: 'm1', value: '你好 nǐ hǎo' }, time + 100);
  assert.equal(classroomSnapshot(room, two.id, time).messages[0].text, '你好 nǐ hǎo');
  room = classroomCommand(room, { action: 'clear', actor: host.id }, time + 200);
  assert.deepEqual(classroomSnapshot(room, two.id, time).messages, []);
  assert.equal(room.round.id, 'round-1');
  assert.equal(classroomResults('pinyin', ['lǜ', 'lv4'], 'LU:4'), true);
  assert.equal(classroomResults('pinyin', ['māma', 'ma1ma5'], 'ma1 ma0'), true);
  assert.equal(classroomResults('pinyin', ['māma', 'ma1ma5'], 'mǎma'), false);
});

test('keeps recording and countdown separate and does not reveal the solution before time', () => {
  let room = classroomCommand(fixture(), {
    action: 'start', actor: host.id, id: 'listening', mode: 'hanzi', prompt: '', answers: ['你好'],
    audio: '/audio/manual/p0-106.m4a', prepare: true,
    countdown: 3, duration: 20, difficulty: 'beginner', linkScore: false,
  }, time + 3);
  const listening = classroomSnapshot(room, one.id, time + 1000).round;
  assert.equal(listening.listening, true);
  assert.equal(listening.closed, false);
  assert.equal(listening.solution, undefined);
  const answer = { action: 'answer', actor: one.id, id: 'a1', roundId: 'listening', value: '你好' };
  assert.throws(() => classroomCommand(room, answer, time + 1000), /not_started/);
  assert.throws(() => classroomCommand(room, { action: 'beginRound', actor: one.id, roundId: 'listening' }, time + 2000), /teacher_only/);
  room = classroomCommand(room, { action: 'beginRound', actor: host.id, roundId: 'listening' }, time + 2000);
  assert.equal(room.round.startedAt, time + 5000);
  assert.throws(() => classroomCommand(room, answer, time + 4999), /not_started/);
  room = classroomCommand(room, answer, time + 5000);
  assert.equal(room.round.ranking[0].name, one.name);
  assert.equal(room.awards.length, 0);
  assert.equal(classroomSnapshot(room, one.id, time + 25000).round.solution, '你好');
});
