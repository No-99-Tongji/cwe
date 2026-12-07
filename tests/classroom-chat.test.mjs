import assert from 'node:assert/strict';
import test from 'node:test';
import { createClassroom, classroomCommand, classroomSnapshot } from '../app/classroom/engine.ts';

const time = 1760000000000;
const teacher = { id: 'host', name: 'Teacher', tokenHash: 'host-hash', role: 'teacher' };
const one = { id: 'one', name: '小明', tokenHash: 'one-hash', role: 'student' };
const two = { id: 'two', name: 'Julie', tokenHash: 'two-hash', role: 'student' };

function fixture() {
  const room = createClassroom('ABCD2345', teacher, time);
  const joined = classroomCommand(room, { action: 'join', member: one }, time + 1);
  return classroomCommand(joined, { action: 'join', member: two }, time + 2);
}

const chat = (room, actor, id, text, offset) =>
  classroomCommand(room, { action: 'chat', actor, id, value: text }, time + offset);

function mark(room, id, kind, enabled = true, actor = teacher.id) {
  const message = room.messages.find((message) => message.id === id);
  return classroomCommand(room, { action: 'mark', actor, id, memberId: message.memberId, kind, enabled }, time + 90);
}

test('orders chat by server receipt, even when write order differs or requests are replayed', () => {
  let room = chat(fixture(), two.id, 'later', 'nǐ hǎo', 30);
  room = chat(room, one.id, 'earlier', '你好！', 20);
  room = chat(room, teacher.id, 'tie', '您好', 30);
  room = chat(room, one.id, 'earlier', '你好！', 40);
  assert.deepEqual(room.messages.map(({ id }) => id), ['earlier', 'later', 'tie']);
  assert.equal(room.messages[1].text, 'nǐ hǎo');
  room = classroomCommand(room, { action: 'clear', actor: teacher.id }, time + 45);
  room = chat(room, one.id, 'still-in-flight', '旧消息', 42);
  room = chat(room, two.id, 'new', '新消息', 50);
  assert.deepEqual(room.messages.map(({ id }) => id), ['new']);
});

test('only a teacher can mark student messages and first place is unique within each round', () => {
  let room = chat(fixture(), one.id, 'a', '苹果', 15);
  room = chat(room, two.id, 'b', 'píngguǒ', 16);
  room = chat(room, teacher.id, 'teacher', '听写', 19);
  assert.throws(() => mark(room, 'a', 'first', true, one.id), /teacher_only/);
  assert.throws(() => mark(room, 'teacher', 'correct'), /message_missing/);
  room = mark(room, 'a', 'first');
  room = mark(room, 'b', 'first');
  assert.deepEqual(room.messages.slice(0, 2).map(({ correct, first }) => [correct, first]), [[true, false], [true, true]]);
  room = mark(room, 'b', 'correct', false);
  assert.deepEqual(room.messages.slice(0, 2).map(({ correct, first }) => [correct, first]), [[true, false], [false, false]]);
});

test('starts a new round while retaining earlier messages and teacher marks', () => {
  let room = mark(chat(fixture(), one.id, 'previous', '你好', 20), 'previous', 'first');
  const next = { action: 'newRound', actor: teacher.id, round: 1 };
  assert.throws(() => classroomCommand(room, next, time + 100), /round_still_open/);
  room = classroomCommand(room, { action: 'endRound', actor: teacher.id, round: 1 }, time + 98);
  room = classroomCommand(room, next, time + 100);
  room = classroomCommand(room, next, time + 101);
  assert.throws(() => chat(room, two.id, 'received-earlier', '您好', 95), /round_changed/);
  room = chat(room, two.id, 'current', '谢谢', 110);
  room = mark(room, 'current', 'first');
  const snapshot = classroomSnapshot(room, two.id, time + 200);
  assert.equal(snapshot.round, 2);
  assert.deepEqual(snapshot.messages.map(({ round, first }) => [round, first ?? false]), [[1, true], [2, true]]);
  assert.throws(() => mark(room, 'previous', 'correct'), /round_changed/);
});

test('presence expires and reconnects while member tokens stay private', () => {
  let room = fixture();
  assert.equal(classroomSnapshot(room, teacher.id, time + 3000).members.filter((member) => member.online).length, 3);
  room = classroomCommand(room, { action: 'presence', actor: one.id }, time + 60000);
  const snapshot = classroomSnapshot(room, one.id, time + 90000);
  assert.deepEqual(snapshot.members.filter((member) => member.online).map((member) => member.name), ['小明']);
  assert.doesNotMatch(JSON.stringify(snapshot), /tokenHash|one-hash|lastSeenAt/);
});


test('counts each emoji once per participant and allows removal without changing teacher marks', () => {
  let room = mark(chat(fixture(), one.id, 'answer', '你好', 10), 'answer', 'first');
  const react = (actor, emoji, enabled) => {
    room = classroomCommand(room, { action: 'react', actor, id: 'answer', memberId: one.id, emoji, enabled }, time + 100);
  };
  react(teacher.id, '❤️', true);
  react(two.id, '❤️', true);
  react(two.id, '❤️', true);
  react(one.id, '👏', true);
  const teacherView = classroomSnapshot(room, teacher.id, time + 101);
  assert.deepEqual(teacherView.messages[0].reactions, [
    { emoji: '❤️', count: 2, mine: true }, { emoji: '👏', count: 1, mine: false },
  ]);
  assert.equal(teacherView.messages[0].correct, true);
  assert.equal(teacherView.messages[0].first, true);
  react(two.id, '❤️', false);
  const studentView = classroomSnapshot(room, two.id, time + 102);
  assert.deepEqual(studentView.messages[0].reactions, [
    { emoji: '❤️', count: 1, mine: false }, { emoji: '👏', count: 1, mine: false },
  ]);
  assert.equal(studentView.messages[0].first, true);
});

test('finalizes by receipt order and counts only each student’s earliest correct message', () => {
  let room = chat(fixture(), one.id, 'incorrect', '错', 10);
  room = chat(room, one.id, 'second-correct', '苹果', 30);
  room = chat(room, two.id, 'first-correct', '苹果', 20.1);
  room = chat(room, two.id, 'again', 'píngguǒ', 20.2);
  room = mark(room, 'second-correct', 'first');
  room = mark(room, 'first-correct', 'correct');
  room = mark(room, 'again', 'correct');
  const end = { action: 'endRound', actor: teacher.id, round: 1 };
  assert.throws(() => classroomCommand(room, { ...end, actor: one.id }, time + 100), /teacher_only/);
  room = classroomCommand(room, end, time + 100);
  assert.equal(classroomCommand(room, end, time + 101), room);
  const result = classroomSnapshot(room, two.id, time + 102);
  assert.equal(result.roundClosed, true);
  assert.deepEqual(result.results[0].placements.map(({ memberId, messageId }) => [memberId, messageId]), [
    [two.id, 'first-correct'], [one.id, 'second-correct'],
  ]);
  assert.deepEqual(result.messages.filter((message) => message.first).map((message) => message.id), ['first-correct']);
  assert.throws(() => chat(room, one.id, 'too-late', '苹果', 103), /round_closed/);
  assert.throws(() => mark(room, 'first-correct', 'correct', false), /round_closed/);
  room = chat(room, teacher.id, 'teacher-announcement', '看结果', 104);
  room = classroomCommand(room, { action: 'newRound', actor: teacher.id, round: 1 }, time + 105);
  assert.throws(() => classroomCommand(room, { action: 'chat', actor: one.id, id: 'unsent', value: '苹果', round: 1 }, time + 106), /round_changed/);
  room = chat(room, one.id, 'next-round', '香蕉', 107);
  const next = classroomSnapshot(room, one.id, time + 108);
  assert.equal(next.roundClosed, false);
  assert.equal(next.results.length, 1);
  assert.equal(next.messages.at(-1).round, 2);
});

test('keeps adjudicated answers eligible after the visible chat window has filled', () => {
  let room = mark(chat(fixture(), one.id, 'earliest', '你好', 5), 'earliest', 'correct');
  for (let i = 0; i < 125; i++) room = chat(room, teacher.id, `note-${i}`, '继续', i + 100);
  room = classroomCommand(room, { action: 'endRound', actor: teacher.id, round: 1 }, time + 300);
  const result = classroomSnapshot(room, one.id, time + 301);
  assert.equal(result.results[0].placements[0].messageId, 'earliest');
  assert.equal(result.messages.length, 120);
});
