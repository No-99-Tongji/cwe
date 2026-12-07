'use client';

import QRCode from 'qrcode';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { classroomCopy, classroomError } from './copy';
import type { ClassroomConnection } from './useClassroom';
import type { AnswerMode, ClassroomLocale, RaceBankItem, RaceDifficulty, RoomRound } from './protocol';

export type RaceSettings = { nonce: number; difficulty: RaceDifficulty; duration: number; source: RaceBankItem['source'] };

type Props = {
  connection: ClassroomConnection;
  locale: ClassroomLocale;
  role: 'teacher' | 'student';
  code?: string;
  bank?: RaceBankItem[];
  settings?: RaceSettings;
};

type Copy = typeof classroomCopy.en;
type Confirmation = { label: string; run: () => Promise<boolean> };

let celebrationAudio: AudioContext | undefined;
function enableSound() {
  try {
    const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    celebrationAudio ??= new Context();
    if (celebrationAudio.state !== 'running') void celebrationAudio.resume().catch(() => undefined);
  } catch { /* Visual feedback remains available in browsers without Web Audio. */ }
}

function winnerSound() {
  const context = celebrationAudio;
  if (!context || context.state !== 'running') return;
  [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
    const note = context.createOscillator();
    const volume = context.createGain();
    const start = context.currentTime + index * 0.09;
    note.type = 'sine';
    note.frequency.value = frequency;
    volume.gain.setValueAtTime(0.001, start);
    volume.gain.exponentialRampToValueAtTime(0.2, start + 0.03);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.31);
    note.connect(volume).connect(context.destination);
    note.start(start);
    note.stop(start + 0.32);
  });
}

export function useClassroomChampion(connection: ClassroomConnection, kind: 'teacher' | 'student') {
  const [champion, setChampion] = useState<{ id: string; name: string } | null>(null);
  const last = useRef('');
  const room = connection.room;
  const round = room?.round;
  const first = round?.ranking[0];

  useEffect(() => {
    document.addEventListener('pointerdown', enableSound, { once: true });
    document.addEventListener('keydown', enableSound, { once: true });
    return () => {
      document.removeEventListener('pointerdown', enableSound);
      document.removeEventListener('keydown', enableSound);
    };
  }, []);

  useEffect(() => {
    if (!room || room.status !== 'open' || !round || !first || round.closed) return;
    const id = `${room.code}:${round.id}`;
    const key = `cwe-classroom-champion:${kind}:${id}`;
    if (last.current === id) return;
    last.current = id;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, 'played');
    } catch { /* In-memory detection still prevents duplicates. */ }
    setChampion({ id, name: first.name });
    winnerSound();
    const timer = setTimeout(() => setChampion((current) => current?.id === id ? null : current), 4500);
    return () => {
      clearTimeout(timer);
      setChampion((current) => current?.id === id ? null : current);
    };
  }, [room?.code, room?.status, round?.id, round?.closed, first?.memberId, first?.name, kind]);

  return { champion, dismiss: () => setChampion(null) };
}

export function ClassroomCelebration({ locale, event }: { locale: ClassroomLocale; event: ReturnType<typeof useClassroomChampion> }) {
  const t = classroomCopy[locale];
  if (!event.champion) return null;
  return <div className="classroom-celebration" role="status" key={event.champion.id}>
    <span aria-hidden="true">🏆</span>
    <div><small>{t.winner}</small><strong>{event.champion.name}</strong></div>
    <button type="button" aria-label={t.dismiss} onClick={event.dismiss}>×</button>
  </div>;
}

function SubmissionForm({ label, title, limit, disabled, submit, children }: {
  label: string; title: string; limit: number; disabled: boolean; submit: (value: string) => Promise<boolean>; children?: ReactNode;
}) {
  const composing = useRef(false);
  const [value, setValue] = useState('');
  async function send(event: FormEvent) {
    event.preventDefault();
    if (composing.current || !value.trim() || disabled) return;
    const sent = value;
    if (await submit(sent.trim())) setValue((current) => current === sent ? '' : current);
  }
  return <form className="classroom-submit" onSubmit={send}>
    <input aria-label={label} placeholder={label} value={value} maxLength={limit} onChange={(event) => setValue(event.target.value)}
      onCompositionStart={() => { composing.current = true; }}
      onCompositionEnd={() => { composing.current = false; }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && (composing.current || event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault();
      }} disabled={disabled} autoComplete="off" spellCheck={false} />
    <button className="classroom-primary" type="submit" disabled={disabled || !value.trim()}>{title}</button>
    {children}
  </form>;
}

function ShareRoom({ locale, code, t }: { locale: ClassroomLocale; code: string; t: Copy }) {
  const [link, setLink] = useState('');
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    const url = new URL('/classroom/join', window.location.origin);
    url.searchParams.set('room', code);
    url.searchParams.set('lang', locale);
    setLink(url.href);
    setCopied(false);
    void QRCode.toDataURL(url.href, { width: 144, margin: 2, color: { dark: '#183052' } }).then((result) => {
      if (active) setQr(result);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [code, locale]);

  return <div className="classroom-share">
    {qr && <img src={qr} alt={t.qr} width="92" height="92" />}
    <div><b>{code}</b>{link && <a href={link} target="_blank" rel="noreferrer">{link}</a>}
      <button type="button" disabled={!link} onClick={() => {
        if (navigator.clipboard) void navigator.clipboard.writeText(link).then(() => setCopied(true)).catch(() => undefined);
      }}>{copied ? t.copied : t.copy}</button>
    </div>
  </div>;
}

function useRaceClock(round: RoomRound | null | undefined, offset: number) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!round || round.closed) return;
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 150);
    return () => clearInterval(timer);
  }, [round?.id, round?.closed]);
  const serverNow = (now || Date.now()) + offset;
  return {
    waiting: !!round && !round.closed && !round.listening && serverNow < round.startedAt,
    open: !!round && !round.listening && !round.closed && serverNow >= round.startedAt && serverNow < round.endsAt,
    closed: !!round && (round.closed || (!round.listening && serverNow >= round.endsAt)),
    remaining: round ? Math.max(0, Math.ceil(((serverNow < round.startedAt ? round.startedAt : round.endsAt) - serverNow) / 1000)) : 0,
  };
}

function playRecording(url: string, playback: { current: HTMLAudioElement | null }) {
  playback.current?.pause();
  return new Promise<boolean>((resolve) => {
    const audio = new Audio(url);
    playback.current = audio;
    const finish = (ok: boolean) => {
      clearTimeout(timeout);
      audio.removeEventListener('pause', interrupted);
      audio.pause();
      if (playback.current === audio) playback.current = null;
      resolve(ok);
    };
    const interrupted = () => finish(audio.ended);
    const timeout = setTimeout(() => finish(false), 20000);
    audio.addEventListener('pause', interrupted, { once: true });
    audio.addEventListener('ended', () => finish(true), { once: true });
    audio.addEventListener('error', () => finish(false), { once: true });
    void audio.play().catch(() => finish(false));
  });
}

function RaceSetup({ connection, bank, settings, t, next }: {
  connection: ClassroomConnection; bank: RaceBankItem[]; settings?: RaceSettings; t: Copy; next: boolean;
}) {
  const [kind, setKind] = useState<'bank' | 'custom'>(bank.length ? 'bank' : 'custom');
  const [source, setSource] = useState(settings?.source ?? 'word');
  const [questionId, setQuestionId] = useState('');
  const [usedQuestions, setUsedQuestions] = useState<string[]>([]);
  const [mode, setMode] = useState<AnswerMode>('hanzi');
  const [difficulty, setDifficulty] = useState<RaceDifficulty>(settings?.difficulty ?? 'beginner');
  const [countdown, setCountdown] = useState(3);
  const [duration, setDuration] = useState(settings?.duration ?? 20);
  const [linkScore, setLinkScore] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [solution, setSolution] = useState('');
  const [starting, setStarting] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const playback = useRef<HTMLAudioElement | null>(null);
  const items = bank.filter((item) => item.source === source);
  const question = bank.find((item) => item.id === questionId) ?? items.find((item) => !usedQuestions.includes(item.id)) ?? items[0];
  const answers = kind === 'bank' && question ? mode === 'hanzi' ? [question.hanzi] : [question.pinyin, question.numeric]
    : solution.split('|').map((item) => item.trim()).filter(Boolean);
  const audio = kind === 'bank' ? question?.audio : undefined;

  useEffect(() => {
    if (!settings) return;
    setDifficulty(settings.difficulty);
    setDuration(settings.duration);
    setSource(settings.source);
    setQuestionId('');
  }, [settings]);

  useEffect(() => () => { playback.current?.pause(); }, []);

  async function start(withAudio: boolean) {
    if (starting || !answers.length) return;
    setStarting(true);
    setAudioError(false);
    try {
      const recording = withAudio ? audio : undefined;
      const id = crypto.randomUUID();
      // Audio is initiated inside the click gesture for Safari. Both clients see
      // the listening phase before the teacher opens the shared countdown.
      const recordingFinished = recording ? playRecording(recording, playback) : null;
      const ok = await connection.command({
        action: 'start', id, mode, difficulty, prompt: prompt.trim(), prepare: !!recording,
        answers, audio: recording, countdown, duration, linkScore,
      });
      if (!ok) {
        playback.current?.pause();
        return;
      }
      if (recordingFinished) {
        if (!(await recordingFinished)) {
          await connection.command({ action: 'cancelRecording', roundId: id });
          setAudioError(true);
          return;
        }
        await connection.command({ action: 'beginRound', roundId: id });
      }
      if (kind === 'bank' && question) {
        setUsedQuestions((current) => [...current, question.id]);
        setQuestionId('');
      }
    } finally {
      setStarting(false);
    }
  }

  return <form className="classroom-race-setup" onSubmit={(event) => { event.preventDefault(); void start(!!audio); }}>
    <strong>{next ? t.next : t.setup}</strong>
    <div className="classroom-field-grid">
      <label>{t.questionSource}<select aria-label={t.questionSource} value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>{bank.length > 0 && <option value="bank">{t.bank}</option>}<option value="custom">{t.custom}</option></select></label>
      <label>{t.difficulty}<select aria-label={t.difficulty} value={difficulty} onChange={(event) => {
        const value = event.target.value as RaceDifficulty;
        setDifficulty(value);
        setDuration({ beginner: 30, intermediate: 20, advanced: 10 }[value]);
      }}>{(['beginner', 'intermediate', 'advanced'] as const).map((item) => <option key={item} value={item}>{t[item]}</option>)}</select></label>
      {kind === 'bank' && <label>{t.bank}<select aria-label={t.bank} value={question?.id ?? ''} onChange={(event) => {
        const id = event.target.value;
        setQuestionId(id);
        const selected = bank.find((item) => item.id === id);
        if (selected) setSource(selected.source);
      }}>
        {(['word', 'sentence'] as const).map((group) => <optgroup key={group} label={t[group]}>
          {bank.filter((item) => item.source === group).map((item) => <option key={item.id} value={item.id}>{item.hanzi} · {item.pinyin}</option>)}
        </optgroup>)}
      </select></label>}
      <fieldset className="classroom-answer-mode"><legend>{t.answer}</legend>{(['hanzi', 'pinyin'] as const).map((choice) => <label key={choice}><input type="radio" checked={choice === mode} name="race-answer-mode" onChange={() => setMode(choice)} />{t[choice]}</label>)}</fieldset>
      <label className="classroom-field-wide">{t.prompt}<input value={prompt} maxLength={200} onChange={(event) => setPrompt(event.target.value)} /></label>
      {kind === 'custom' && <label className="classroom-field-wide">{t.solution}<input required value={solution} maxLength={200} onChange={(event) => setSolution(event.target.value)} /></label>}
      <label>{t.countdown}<input type="number" min="0" max="15" value={countdown} onChange={(event) => setCountdown(Number(event.target.value))} /></label>
      <label>{t.duration}<input type="number" min="5" max="300" value={duration} onChange={(event) => setDuration(Number(event.target.value))} /></label>
    </div>
    <label className="classroom-link-score"><input type="checkbox" checked={linkScore} onChange={(event) => setLinkScore(event.target.checked)} />{t.score}</label>
    {audioError && <p role="alert">{t.noAudio}</p>}
    <div className="classroom-room-actions">
      <button className="classroom-primary" disabled={starting || connection.pending || !answers.length}>{starting ? '…' : audio ? t.playStart : t.start}</button>
      {audioError && <button type="button" onClick={() => void start(false)} disabled={starting || connection.pending}>{t.start}</button>}
    </div>
  </form>;
}

export function ClassroomRoom({ connection, locale, role, code = '', bank = [], settings }: Props) {
  const t = classroomCopy[locale];
  const { room, error, pending, ready, connected, adjustment, restoring } = connection;
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [audioFailed, setAudioFailed] = useState(false);
  const playback = useRef<HTMLAudioElement | null>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const round = room?.round;
  const clock = useRaceClock(round, adjustment);
  const teacher = role === 'teacher';
  const lastMessage = room?.messages.at(-1);
  const myRank = round?.ranking.find((member) => member.memberId === room?.self.id);
  const lastAnswer = round?.submissions.findLast((answer) => answer.memberId === room?.self.id);

  useEffect(() => {
    const box = messagesRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [lastMessage?.id]);

  useEffect(() => () => { playback.current?.pause(); }, [round?.id]);
  useEffect(() => {
    setAudioFailed(false);
    if (!teacher && round?.listening && round.audio) {
      void playRecording(round.audio, playback).then((played) => setAudioFailed(!played));
    }
  }, [teacher, round?.id, round?.listening, round?.audio]);

  const errorText = error && <p className="classroom-error" role="alert">{classroomError(error, locale)}</p>;
  if (!ready || restoring) return <div className="classroom-room-empty"><p role="status">{t.connecting}</p>
    {restoring && <button type="button" onClick={connection.reset}>{t.cancel}</button>}</div>;
  if (!room || room.status === 'ended') return <div className="classroom-room-empty">
    <div className="classroom-hero-icon" aria-hidden="true">💬</div>
    <h2>{room ? t.ended : t.live}</h2>
    {code && <p className="classroom-room-code">{code}</p>}
    {errorText}
    {(!room || teacher) && <SubmissionForm label={t.nickname} title={teacher ? t.create : t.join} limit={40} disabled={pending}
      submit={(name) => {
        return connection.perform(teacher ? { action: 'create', name } : { action: 'join', code, name });
      }} />}
  </div>;

  return <section className="classroom-room-view" aria-label={t.live}>
    <div className="classroom-room-heading">
      <div><strong>{t.live}</strong> <span className="classroom-room-code">{room.code}</span>{!connected && <small role="status">{t.connecting}</small>}</div>
      <button type="button" onClick={() => setConfirmation(teacher
        ? { label: t.end, run: () => connection.command({ action: 'end' }) }
        : { label: t.leave, run: () => connection.command({ action: 'leave' }) })}>{teacher ? t.end : t.leave}</button>
    </div>
    {errorText}
    {confirmation && <div className="classroom-confirm-row" role="group" aria-label={confirmation.label}>
      <strong>{confirmation.label}</strong>
      <button type="button" onClick={() => setConfirmation(null)}>{t.cancel}</button>
      <button className="classroom-primary" type="button" disabled={pending} onClick={async () => {
        await confirmation.run();
        setConfirmation(null);
      }}>{t.confirm}</button>
    </div>}
    <div className="classroom-room-columns">
      <div className="classroom-room-stack">
        {teacher && <ShareRoom locale={locale} code={room.code} t={t} />}
        <div className="classroom-live-card classroom-roster">
          <h3>{t.members} <span>{room.members.length}</span></h3>
          <ul>{room.members.map((member) => <li key={member.id}><span>{member.role === 'teacher' ? '🧑‍🏫' : '👤'} {member.name}</span>
            {teacher && member.role === 'student' && <button type="button" aria-label={`${t.remove} ${member.name}`} onClick={() => setConfirmation({
              label: `${t.remove} ${member.name}`, run: () => connection.command({ action: 'kick', memberId: member.id }),
            })}>{t.remove}</button>}</li>)}</ul>
        </div>
        <div className="classroom-live-card classroom-chat">
          <header><h3>{t.chat}</h3>{teacher && <button type="button" disabled={!room.messages.length} onClick={() => setConfirmation({ label: t.clear, run: () => connection.command({ action: 'clear' }) })}>{t.clear}</button>}</header>
          <div className="classroom-chat-messages" role="log" aria-live="polite" ref={messagesRef}>
            {room.messages.map((message) => <p key={message.id} className={message.memberId === room.self.id ? 'own' : ''}><small>{message.name}</small><span>{message.text}</span></p>)}
          </div>
          <SubmissionForm label={t.message} title={t.send} limit={500} disabled={pending}
            submit={(value) => connection.command({ action: 'chat', id: crypto.randomUUID(), value })} />
        </div>
      </div>
      <div className="classroom-live-card classroom-race">
        <h3><span aria-hidden="true">🏁</span> {t.race}</h3>
        {!round && !teacher && <p>{t.waiting}</p>}
        {round && <div className="classroom-round">
          <header><span>{t[round.mode]} · {t[round.difficulty]}</span>{!clock.closed && !round.listening && <output className="classroom-clock" aria-label={clock.waiting ? t.countdown : t.duration}>{clock.remaining}</output>}</header>
          {round.listening && <p role="status">🔊 {t.listening}</p>}
          {clock.waiting && <p role="status">{t.ready}</p>}
          {round.prompt && <p className="classroom-round-prompt">{round.prompt}</p>}
          {round.audio && !clock.waiting && <button type="button" onClick={() => {
            setAudioFailed(false);
            void playRecording(round.audio!, playback).then((played) => setAudioFailed(!played));
          }}>🔊 {t.listen}</button>}
          {audioFailed && <p role="alert">{teacher ? t.noAudio : t.tapAudio}</p>}
          {round.solution && <p className="classroom-solution">{round.solution}</p>}
          {!teacher && !clock.closed && <>
            {myRank ? <p className="classroom-correct" role="status">✓ {t.correct}</p> : <SubmissionForm key={round.id} label={t.answer} title={t.submit} limit={200} disabled={!clock.open || pending}
              submit={(value) => connection.command({ action: 'answer', id: crypto.randomUUID(), roundId: round.id, value })} />}
            {lastAnswer && !lastAnswer.correct && !myRank && <small role="status">{t.incorrect}</small>}
            {!!round.ranking.length && !myRank && <small>{t.keepGoing}</small>}
          </>}
          {teacher && round.listening && <button type="button" disabled={pending} onClick={() => void connection.command({ action: 'beginRound', roundId: round.id })}>{t.start}</button>}
          {teacher && !clock.closed && <button type="button" disabled={pending} onClick={() => void connection.command({ action: 'closeRound', roundId: round.id })}>{t.close}</button>}
          {!!round.ranking.length && <section className="classroom-ranks"><h4>{t.ranking}</h4><ol>{round.ranking.map((rank, index) => <li key={rank.memberId}><span>{index === 0 ? '🏆 ' : ''}{rank.name}</span><time>{(rank.elapsed / 1000).toFixed(2)} s</time></li>)}</ol></section>}
          {!!round.submissions.length && <section className="classroom-answers"><h4>{t.submissions}</h4><ul>{round.submissions.map((answer) => <li key={`${answer.memberId}:${answer.id}`}><small>{answer.name}</small><span>{answer.text}</span><b aria-label={answer.correct ? t.correct : t.incorrect}>{answer.correct ? '✓' : '×'}</b></li>)}</ul></section>}
        </div>}
        {teacher && <div hidden={!!round && !clock.closed}><RaceSetup connection={connection} bank={bank} settings={settings} t={t} next={!!round} /></div>}
      </div>
    </div>
  </section>;
}
