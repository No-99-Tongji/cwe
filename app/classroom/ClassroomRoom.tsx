'use client';

import QRCode from 'qrcode';
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react';
import { classroomCopy, classroomError } from './copy';
import type { ChatMessage, ClassroomLocale, MessageMark, RoomSnapshot } from './protocol';
import type { ClassroomConnection } from './useClassroom';

type Props = {
  connection: ClassroomConnection;
  locale: ClassroomLocale;
  role: 'teacher' | 'student';
  code?: string;
  projected?: boolean;
  onProject?: (active: boolean) => void;
};

type Copy = typeof classroomCopy.en;
type Confirmation = { label: string; run: () => Promise<boolean> };

function SubmissionForm({ label, title, limit, busy, submit, multiline = false }: {
  label: string; title: string; limit: number; busy: boolean; multiline?: boolean; submit: (value: string) => Promise<boolean>;
}) {
  const composing = useRef(false);
  const [value, setValue] = useState('');

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (composing.current || !value.trim() || busy) return;
    const submitted = value;
    if (await submit(value.trim())) setValue((current) => current === submitted ? '' : current);
  }

  const input = {
    'aria-label': label,
    placeholder: label,
    value,
    maxLength: limit,
    onChange: (event: { target: { value: string } }) => setValue(event.target.value),
    onCompositionStart: () => { composing.current = true; },
    onCompositionEnd: () => { composing.current = false; },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (event.key !== 'Enter') return;
      if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) {
        if (!multiline) event.preventDefault();
        return;
      }
      if (multiline && !event.shiftKey) {
        event.preventDefault();
        event.currentTarget.form?.requestSubmit();
      }
    },
    autoComplete: 'off',
    spellCheck: false,
  };

  return <form className="classroom-submit" onSubmit={send}>
    {multiline ? <textarea {...input} rows={1} /> : <input {...input} />}
    <button className="classroom-primary" type="submit" disabled={busy || !value.trim()}>{title}</button>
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
    void QRCode.toDataURL(url.href, { width: 160, margin: 2, color: { dark: '#183052' } }).then((result) => {
      if (active) setQr(result);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [code, locale]);

  return <div className="classroom-share">
    {qr && <img src={qr} alt={t.qr} width="88" height="88" />}
    <div>
      {link && <a href={link} target="_blank" rel="noreferrer">{link}</a>}
      <button type="button" disabled={!link} onClick={() => {
        if (navigator.clipboard) void navigator.clipboard.writeText(link).then(() => setCopied(true)).catch(() => undefined);
      }}>{copied ? t.copied : t.copy}</button>
    </div>
  </div>;
}

function Avatar({ id, name, teacher }: { id: string; name: string; teacher?: boolean }) {
  const hue = Array.from(id).reduce((result, character) => (result * 31 + character.charCodeAt(0)) % 360, 0);
  return <span className="classroom-avatar" aria-hidden="true" style={{ '--avatar-hue': hue } as CSSProperties}>
    {teacher ? '🧑‍🏫' : Array.from(name)[0]?.toUpperCase()}
  </span>;
}

function ChatMessageRow({ message, own, mark, busy, time, t }: {
  message: ChatMessage; own: boolean; mark?: (mark: MessageMark) => Promise<boolean>; busy: boolean; time: string; t: Copy;
}) {
  return <li className={`classroom-chat-row${own ? ' own' : ''}`}>
    <Avatar id={message.memberId} name={message.name} teacher={message.role === 'teacher'} />
    <div className="classroom-chat-entry">
      <div className="classroom-chat-meta">
        <b>{message.name}</b><time dateTime={new Date(message.at).toISOString()}>{time}</time>
      </div>
      <div className="classroom-chat-line">
        <p className="classroom-chat-bubble">{message.text}</p>
        {mark && <details className="classroom-message-menu">
          <summary aria-label={t.messageActions} title={t.messageActions}>⋯</summary>
          <div className="classroom-message-actions">
            <button type="button" disabled={busy} onClick={() => void mark({ id: message.id, memberId: message.memberId, kind: 'correct', enabled: !message.correct })}>
              {message.correct ? t.unmarkCorrect : t.markCorrect}
            </button>
            <button type="button" disabled={busy} onClick={() => void mark({ id: message.id, memberId: message.memberId, kind: 'first', enabled: !message.first })}>
              {message.first ? t.unmarkFirst : t.markFirst}
            </button>
          </div>
        </details>}
      </div>
      {(message.correct || message.first) && <div className="classroom-chat-marks">
        {message.correct && <span>✓ {t.correct}</span>}
        {message.first && <span className="first">🏅 {t.first}</span>}
      </div>}
    </div>
  </li>;
}

function ChatFeed({ room, locale, projected, mark, busy }: {
  room: RoomSnapshot; locale: ClassroomLocale; projected: boolean; mark?: (mark: MessageMark) => Promise<boolean>; busy: boolean;
}) {
  const t = classroomCopy[locale];
  const displayTime = useMemo(() => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }), [locale]);
  const container = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const last = room.messages.at(-1);

  useEffect(() => {
    const feed = container.current;
    if (feed && follow.current) feed.scrollTop = feed.scrollHeight;
  }, [last?.id, last?.at, room.messages.length, room.round, projected]);

  return <div className="classroom-chat-messages" role="log" aria-label={t.chat} ref={container} tabIndex={0}
    onScroll={(event) => {
      const feed = event.currentTarget;
      follow.current = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 70;
    }}>
    {room.messages.length === 0 && <p className="classroom-chat-empty">{t.noMessages}</p>}
    <ol>
      {room.messages.map((message, index) => <Fragment key={`${message.memberId}:${message.id}`}>
        {room.messages[index - 1]?.round !== message.round && <li className="classroom-round-divider"><span>{t.round.replace('{n}', String(message.round))}</span></li>}
        <ChatMessageRow message={message} own={!projected && message.memberId === room.self.id}
          mark={message.role === 'student' && message.round === room.round ? mark : undefined}
          time={displayTime.format(message.at)} busy={busy} t={t} />
      </Fragment>)}
      {!!last && last.round < room.round && <li className="classroom-round-divider"><span>{t.round.replace('{n}', String(room.round))}</span></li>}
    </ol>
  </div>;
}

export function ClassroomRoom({ connection, locale, role, code = '', projected = false, onProject }: Props) {
  const t = classroomCopy[locale];
  const { room, error, pending, ready, connected, restoring } = connection;
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [peopleExpanded, setPeopleExpanded] = useState(false);
  const projectButton = useRef<HTMLButtonElement>(null);
  const exitButton = useRef<HTMLButtonElement>(null);
  const wasProjected = useRef(false);
  const teacher = role === 'teacher';

  useEffect(() => {
    if (teacher) setPeopleExpanded(window.matchMedia('(min-width: 761px)').matches);
  }, [teacher, room?.code]);

  useEffect(() => {
    if (projected) exitButton.current?.focus();
    else if (wasProjected.current) projectButton.current?.focus();
    wasProjected.current = projected;
  }, [projected]);

  const errorText = error && <p className="classroom-error" role="alert">{classroomError(error, locale)}</p>;
  if (!ready || restoring) return <div className="classroom-room-empty"><p role="status">{t.connecting}</p>
    {restoring && <button type="button" onClick={connection.reset}>{t.cancel}</button>}</div>;

  if (!room || room.status === 'ended') return <div className="classroom-room-empty">
    <div className="classroom-hero-icon" aria-hidden="true">💬</div>
    <h2>{room ? t.ended : t.live}</h2>
    {code && <p className="classroom-room-code">{code}</p>}
    {errorText}
    {(!room || teacher) && <SubmissionForm label={t.nickname} title={teacher ? t.create : t.join} limit={40} busy={pending}
      submit={(name) => connection.perform(teacher ? { action: 'create', name } : { action: 'join', code, name })} />}
  </div>;

  const roundLabel = t.round.replace('{n}', String(room.round));
  const members = [...room.members].sort((left, right) => Number(right.online) - Number(left.online));
  const onlineCount = members.filter((member) => member.online).length;
  const finish = () => setConfirmation(teacher
    ? { label: t.end, run: () => connection.command({ action: 'end' }) }
    : { label: t.leave, run: () => connection.command({ action: 'leave' }) });
  const mark = teacher && !projected ? (value: MessageMark) => connection.command({ action: 'mark', ...value }) : undefined;

  return <section className="classroom-room-view" data-teacher={teacher} data-projected={projected} aria-label={t.live}
    onKeyDown={(event) => {
      if (projected && event.key === 'Escape') {
        event.stopPropagation();
        onProject?.(false);
      }
    }}>
    <header className="classroom-room-heading">
      <div className="classroom-room-identity">
        <span className="classroom-chat-icon" aria-hidden="true">💬</span>
        <h2>{t.live}</h2>
        <span className="classroom-round-chip">{roundLabel}</span>
        {!connected && <small role="status">{t.connecting}</small>}
      </div>
      {projected ? <button type="button" ref={exitButton} onClick={() => onProject?.(false)}>{t.exitProjection}</button>
        : <div className="classroom-room-actions">
          {teacher && <>
            <button type="button" ref={projectButton} onClick={() => onProject?.(true)}>⤢ {t.project}</button>
            <button type="button" disabled={pending} onClick={() => void connection.command({ action: 'newRound', round: room.round })}>＋ {t.newRound}</button>
            <button type="button" disabled={!room.messages.length || pending}
              onClick={() => setConfirmation({ label: t.clear, run: () => connection.command({ action: 'clear' }) })}>{t.clear}</button>
          </>}
          <button type="button" className="classroom-room-finish" onClick={finish}>{teacher ? t.end : t.leave}</button>
        </div>}
    </header>
    {errorText}
    {!projected && confirmation && <div className="classroom-confirm-row" role="group" aria-label={confirmation.label}>
      <strong>{confirmation.label}</strong>
      <button type="button" onClick={() => setConfirmation(null)}>{t.cancel}</button>
      <button className="classroom-primary" type="button" disabled={pending} onClick={async () => {
        const completed = await confirmation.run();
        if (completed) setConfirmation(null);
      }}>{t.confirm}</button>
    </div>}
    <div className="classroom-room-layout">
      {teacher && !projected && <details className="classroom-room-people" open={peopleExpanded}
        onToggle={(event) => setPeopleExpanded(event.currentTarget.open)}>
        <summary><span className="classroom-online-dot" aria-hidden="true" /> {t.online} <strong>{onlineCount}</strong></summary>
        <div className="classroom-people-body">
          <ShareRoom locale={locale} code={room.code} t={t} />
          <ul className="classroom-roster">
            {members.map((member) => <li key={member.id}>
              <Avatar id={member.id} name={member.name} teacher={member.role === 'teacher'} />
              <div><strong>{member.name}</strong>{!member.online && <small>{t.offline}</small>}</div>
              {member.role === 'student' && <button type="button" aria-label={`${t.remove} ${member.name}`} onClick={() => setConfirmation({
                label: `${t.remove} ${member.name}`, run: () => connection.command({ action: 'kick', memberId: member.id }),
              })}>{t.remove}</button>}
            </li>)}
          </ul>
        </div>
      </details>}
      <div className="classroom-chat">
        <ChatFeed key={room.code} room={room} locale={locale} projected={projected} mark={mark} busy={pending} />
        <div className="classroom-chat-composer" hidden={projected}>
          <SubmissionForm label={t.message} title={t.send} limit={500} busy={pending} multiline
            submit={(value) => connection.command({ action: 'chat', id: crypto.randomUUID(), value })} />
        </div>
      </div>
    </div>
  </section>;
}
