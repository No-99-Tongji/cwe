'use client';

import QRCode from 'qrcode';
import { Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react';
import { classroomCopy, classroomError } from './copy';
import { classroomReactionEmojis, type ChatMessage, type ClassroomLocale, type MessageMark, type ReactionChange, type RoomSnapshot } from './protocol';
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

function SubmissionForm({ label, title, limit, busy, submit, multiline = false, locked = false }: {
  label: string; title: string; limit: number; busy: boolean; multiline?: boolean; locked?: boolean; submit: (value: string) => Promise<boolean>;
}) {
  const composing = useRef(false);
  const [value, setValue] = useState('');

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (composing.current || !value.trim() || busy || locked) return;
    const submitted = value;
    if (await submit(value.trim())) setValue((current) => current === submitted ? '' : current);
  }

  const input = {
    'aria-label': label,
    placeholder: label,
    value,
    maxLength: limit,
    disabled: locked,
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
    <button className="classroom-primary" type="submit" disabled={busy || locked || !value.trim()}>{title}</button>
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

function MessageBubble({ message, changeReaction, panelOpen, setPanelOpen, busy, t }: {
  message: ChatMessage;
  changeReaction?: (change: ReactionChange) => Promise<boolean>;
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  busy: boolean;
  t: Copy;
}) {
  const panelId = useId();
  const bubbleButton = useRef<HTMLButtonElement>(null);
  const reactionPicker = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const openedOnHold = useRef(false);

  function cancelHold() {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  }
  useEffect(() => () => {
    if (press.current) clearTimeout(press.current.timer);
  }, []);
  useEffect(() => {
    if (panelOpen) reactionPicker.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [panelOpen]);

  const contents = <>
    {(message.correct || message.first) && <span className="classroom-chat-badges">
      {message.correct && <span role="img" aria-label={t.correct} title={t.correct}>✅</span>}
      {message.first && <span role="img" aria-label={t.first} title={t.first}>🥇</span>}
    </span>}
    <span className="classroom-chat-text">{message.text}</span>
  </>;
  const reactionTitle = (emoji: ReactionChange['emoji'], count: number) => t.reactionCount.replace('{emoji}', emoji).replace('{n}', String(count));
  const toggle = (emoji: ReactionChange['emoji'], mine: boolean) =>
    void changeReaction?.({ emoji, enabled: !mine, id: message.id, memberId: message.memberId });

  return <div className="classroom-reaction-scope" onKeyDown={(event) => {
    if (panelOpen && event.key === 'Escape') {
      event.stopPropagation();
      setPanelOpen(false);
      bubbleButton.current?.focus();
    }
  }}>
    {changeReaction ? <button type="button" className="classroom-chat-bubble" ref={bubbleButton}
      aria-expanded={panelOpen} aria-controls={panelOpen ? panelId : undefined}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        cancelHold();
        openedOnHold.current = false;
        press.current = {
          x: event.clientX, y: event.clientY,
          timer: setTimeout(() => {
            openedOnHold.current = true;
            setPanelOpen(true);
          }, 520),
        };
      }}
      onPointerMove={(event) => {
        const start = press.current;
        if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9) cancelHold();
      }}
      onPointerLeave={cancelHold} onPointerCancel={cancelHold} onPointerUp={cancelHold}
      onContextMenu={(event) => {
        event.preventDefault();
        if (press.current) openedOnHold.current = true;
        cancelHold();
        setPanelOpen(true);
      }}
      onClick={(event) => {
        if (openedOnHold.current && event.detail !== 0) {
          openedOnHold.current = false;
          return;
        }
        setPanelOpen(!panelOpen);
      }}>
      {contents}
    </button> : <div className="classroom-chat-bubble">{contents}</div>}
    {!!message.reactions.length && <div className="classroom-reaction-totals">
      {message.reactions.map(({ emoji, count, mine }) => changeReaction
        ? <button type="button" disabled={busy} key={emoji} aria-label={reactionTitle(emoji, count)} aria-pressed={mine} onClick={() => toggle(emoji, mine)}>{emoji} <b>{count}</b></button>
        : <span key={emoji} aria-label={reactionTitle(emoji, count)}>{emoji} <b>{count}</b></span>)}
    </div>}
    {changeReaction && panelOpen && <div id={panelId} ref={reactionPicker} className="classroom-reaction-picker" role="group" aria-label={t.reactions}>
      {classroomReactionEmojis.map((emoji) => {
        const reaction = message.reactions.find((entry) => entry.emoji === emoji);
        return <button type="button" key={emoji} disabled={busy} aria-label={reactionTitle(emoji, reaction?.count ?? 0)}
          aria-pressed={reaction?.mine ?? false} onClick={() => toggle(emoji, reaction?.mine ?? false)}>{emoji}</button>;
      })}
    </div>}
  </div>;
}

function ChatMessageRow({ message, own, mark, changeReaction, panelOpen, setPanelOpen, busy, time, t }: {
  message: ChatMessage; own: boolean; mark?: (mark: MessageMark) => Promise<boolean>;
  changeReaction?: (change: ReactionChange) => Promise<boolean>; panelOpen: boolean; setPanelOpen: (open: boolean) => void;
  busy: boolean; time: string; t: Copy;
}) {
  return <li className={`classroom-chat-row${own ? ' own' : ''}`}>
    <Avatar id={message.memberId} name={message.name} teacher={message.role === 'teacher'} />
    <div className="classroom-chat-entry">
      <div className="classroom-chat-meta">
        <b>{message.name}</b><time dateTime={new Date(message.at).toISOString()}>{time}</time>
      </div>
      <div className="classroom-chat-line">
        <MessageBubble message={message} changeReaction={changeReaction} panelOpen={panelOpen} setPanelOpen={setPanelOpen} busy={busy} t={t} />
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
    </div>
  </li>;
}

function ChatFeed({ room, locale, projected, mark, changeReaction, busy }: {
  room: RoomSnapshot; locale: ClassroomLocale; projected: boolean;
  mark?: (mark: MessageMark) => Promise<boolean>; changeReaction?: (change: ReactionChange) => Promise<boolean>; busy: boolean;
}) {
  const t = classroomCopy[locale];
  const displayTime = useMemo(() => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }), [locale]);
  const resultTime = useMemo(() => new Intl.DateTimeFormat(locale, {
    hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3,
  }), [locale]);
  const container = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const [reactionKey, setReactionKey] = useState<string | null>(null);
  const timeline = [
    ...room.messages.map((message) => ({ type: 'message' as const, at: message.at, round: message.round, key: `${message.memberId}:${message.id}`, message })),
    ...room.results.map((result) => ({ type: 'result' as const, at: result.at, round: result.round, key: `result:${result.round}`, result })),
  ].sort((left, right) => left.at - right.at);
  const last = timeline.at(-1);

  useEffect(() => {
    const feed = container.current;
    if (feed && follow.current) feed.scrollTop = feed.scrollHeight;
  }, [last?.key, last?.at, timeline.length, room.round, projected]);

  useEffect(() => {
    if (!reactionKey) return;
    const closeOutside = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('.classroom-reaction-scope')) setReactionKey(null);
    };
    // Keep the target in place until the outside click has landed.
    document.addEventListener('click', closeOutside);
    return () => document.removeEventListener('click', closeOutside);
  }, [reactionKey]);

  return <div className="classroom-chat-messages" role="log" aria-label={t.chat} ref={container} tabIndex={0}
    onScroll={(event) => {
      const feed = event.currentTarget;
      follow.current = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 70;
    }}>
    {timeline.length === 0 && <p className="classroom-chat-empty">{t.noMessages}</p>}
    <ol>
      {timeline.map((item, index) => <Fragment key={item.key}>
        {timeline[index - 1]?.round !== item.round && <li className="classroom-round-divider"><span>{t.round.replace('{n}', String(item.round))}</span></li>}
        {item.type === 'message' ? <ChatMessageRow message={item.message} own={!projected && item.message.memberId === room.self.id}
          mark={item.message.role === 'student' && item.round === room.round && !room.roundClosed ? mark : undefined}
          changeReaction={changeReaction} panelOpen={!projected && reactionKey === item.key}
          setPanelOpen={(open) => setReactionKey(open ? item.key : null)}
          time={displayTime.format(item.at)} busy={busy} t={t} />
          : <li className="classroom-result-card">
            <h3>🏆 {t.roundResults.replace('{n}', String(item.round))}</h3>
            {item.result.placements.length ? <ol>
              {item.result.placements.map((answer, place) => <li key={answer.memberId}>
                <span className="classroom-result-rank" aria-label={place === 0 ? t.first : undefined}>{place + 1}</span>
                <b>{answer.name}</b>
                <time dateTime={new Date(answer.at).toISOString()}>{resultTime.format(answer.at)}</time>
              </li>)}
            </ol> : <p>{t.noCorrectAnswers}</p>}
          </li>}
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
  const locked = !teacher && room.roundClosed;
  const changeReaction = !projected ? (change: ReactionChange) => connection.command({ action: 'react', ...change }) : undefined;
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
            <button type="button" disabled={pending || room.roundClosed} onClick={() => void connection.command({ action: 'endRound', round: room.round })}>{t.endRound}</button>
            <button type="button" disabled={pending || !room.roundClosed} onClick={() => void connection.command({ action: 'newRound', round: room.round })}>＋ {t.newRound}</button>
            <button type="button" disabled={(!room.messages.length && !room.results.length) || pending}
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
        <ChatFeed key={room.code} room={room} locale={locale} projected={projected} mark={mark} changeReaction={changeReaction} busy={pending} />
        <div className="classroom-chat-composer" hidden={projected}>
          {locked && <p className="classroom-round-paused" role="status">{t.submissionsPaused}</p>}
          <SubmissionForm label={t.message} title={t.send} limit={500} busy={pending} locked={locked} multiline
            submit={(value) => connection.command({ action: 'chat', id: crypto.randomUUID(), value, round: room.round })} />
        </div>
      </div>
    </div>
  </section>;
}
