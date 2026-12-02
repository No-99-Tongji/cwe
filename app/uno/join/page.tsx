"use client";

import { useEffect, useRef, useState } from "react";
import {
  UnoRoomService,
  type UnoOnlineCard,
  type UnoOnlineColor,
  type UnoRoomSnapshot,
} from "../../lib/uno-room-service";

const SUPABASE_URL = "https://afqefjnmkhscmenuqvqb.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_ZGSigYCZdMwpD0wqTm70kQ_5U7hP9sW";
const roomService = new UnoRoomService(`${SUPABASE_URL}/functions/v1/uno-room`, SUPABASE_PUBLISHABLE_KEY);
const SESSION_KEY = "cwe-pinyin-uno-student-session";

const copy = {
  title: "拼音UNO",
  subtitle: "学生参与页",
  joinTitle: "加入牌局",
  name: "你的昵称",
  code: "邀请码",
  join: "加入游戏",
  waiting: "等待房主开始",
  turn: "轮到你出牌",
  otherTurn: "等待其他玩家",
  draw: "摸一张",
  play: "出牌",
  select: "选择一张可出的牌",
  chooseTone: "选择声调颜色",
  finished: "本局结束",
  leave: "离开房间",
  refresh: "刷新状态",
  missingName: "请输入昵称",
  missingCode: "请输入邀请码",
  unavailable: "房间暂时不可用，请检查邀请码后重试。",
};

function cardLabel(card: UnoOnlineCard) {
  if (card.type === "pinyin") return card.pinyin ?? "";
  return { skip: "跳过", reverse: "转向", draw2: "+2", wild: "WILD", wild4: "+4" }[card.type];
}

function StudentUnoCard({ card, selected, legal, onClick }: { card: UnoOnlineCard; selected?: boolean; legal?: boolean; onClick?: () => void }) {
  const color = card.type === "wild" || card.type === "wild4" ? "wild" : card.color ?? "blue";
  return <button
    className={`student-uno-card student-uno-card-${color}${selected ? " selected" : ""}${legal === false ? " illegal" : ""}`}
    disabled={!onClick}
    onClick={onClick}
    aria-label={cardLabel(card)}
  >
    <span className="student-uno-card-corner uno-card-tone-badge">{card.tone ?? "★"}</span>
    <strong className={`student-uno-card-face student-uno-card-face--${card.type === "pinyin" ? "pinyin" : "action"} student-uno-card-face--${card.type}`}>
      <span className="student-uno-card-face-text">{cardLabel(card)}</span>
    </strong>
    <span className="student-uno-card-corner uno-card-tone-badge bottom">{card.tone ?? "★"}</span>
  </button>;
}

function StudentUnoCardBack() {
  return <span className="student-uno-card-back" aria-hidden="true" />;
}

function StudentUnoPlayerSummary({ player, current }: { player: UnoRoomSnapshot["players"][number]; current?: boolean }) {
  // A player's card data never enters this component. The room API returns only
  // the viewer's hand; every player summary is a shared card back plus a count.
  return <div className={current ? "current" : ""}>
    <strong>{player.display_name}{player.is_host ? " · 房主" : ""}</strong>
    <span className="student-uno-private-count"><StudentUnoCardBack /><em>× {player.hand_count}</em></span>
  </div>;
}

export default function UnoStudentJoinPage() {
  const [displayName, setDisplayName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [snapshot, setSnapshot] = useState<UnoRoomSnapshot | null>(null);
  const [sessionToken, setSessionToken] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [wildCardId, setWildCardId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const restoredRef = useRef(false);

  const top = snapshot?.room.public_state.top_card;
  const currentColor = snapshot?.room.public_state.current_color ?? top?.color ?? "blue";
  const currentPlayerId = snapshot?.room.public_state.current_player_id;
  const isMyTurn = Boolean(snapshot && snapshot.room.status === "playing" && currentPlayerId === snapshot.self.player_id);
  const hand = snapshot?.self.hand ?? [];
  const selected = hand.find((card) => card.id === selectedId) ?? null;
  const winner = snapshot?.players.find((player) => player.id === snapshot.room.public_state.winner_id);

  const persist = (next: UnoRoomSnapshot) => {
    setSnapshot(next);
    if (!next.session_token) return;
    setSessionToken(next.session_token);
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ sessionToken: next.session_token }));
  };
  const request = async (operation: () => Promise<UnoRoomSnapshot>) => {
    setLoading(true);
    setError("");
    try { persist(await operation()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : copy.unavailable); }
    finally { setLoading(false); }
  };
  const refreshRoom = async () => {
    if (!sessionToken) return;
    try { persist(await roomService.viewRoom(sessionToken)); }
    catch { /* Keep the last valid private snapshot and retry on the next poll. */ }
  };
  const isLegal = (card: UnoOnlineCard) => {
    if (card.type === "wild") return true;
    if (card.type === "wild4") return !hand.some((item) => item.type === "pinyin" && item.color === currentColor);
    if (card.color === currentColor) return true;
    if (card.type !== "pinyin" && top?.type === card.type) return true;
    return card.type === "pinyin" && top?.type === "pinyin" && card.baseSyllable === top.baseSyllable;
  };
  const playCard = (card: UnoOnlineCard, color?: UnoOnlineColor) => {
    if (!sessionToken || !snapshot || !isLegal(card)) return;
    if ((card.type === "wild" || card.type === "wild4") && !color) { setWildCardId(card.id); return; }
    request(async () => {
      const next = await roomService.playCard(sessionToken, card.id, color, snapshot.room.public_state.version);
      setSelectedId(null);
      setWildCardId(null);
      return next;
    });
  };
  const leave = async () => {
    if (sessionToken) await roomService.leaveRoom(sessionToken).catch(() => undefined);
    window.sessionStorage.removeItem(SESSION_KEY);
    setSnapshot(null);
    setSessionToken("");
    setSelectedId(null);
    setWildCardId(null);
  };

  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    const code = new URLSearchParams(window.location.search).get("code")?.toUpperCase().replace(/[^A-Z0-9]/g, "") ?? "";
    setRoomCode(code);
    const saved = window.sessionStorage.getItem(SESSION_KEY);
    if (!saved) return;
    try {
      const parsed = JSON.parse(saved) as { sessionToken?: string };
      const savedToken = parsed.sessionToken;
      if (savedToken) {
        setSessionToken(savedToken);
        request(() => roomService.viewRoom(savedToken));
      }
    } catch { window.sessionStorage.removeItem(SESSION_KEY); }
  }, []);
  useEffect(() => {
    if (!sessionToken || !snapshot || snapshot.room.status === "finished") return;
    const poll = window.setInterval(refreshRoom, 1100);
    return () => window.clearInterval(poll);
  }, [sessionToken, snapshot?.room.id, snapshot?.room.status]);

  if (!snapshot) return <main className="uno-student-page"><section className="uno-student-panel uno-student-join"><span className="uno-student-kicker">CWE</span><h1>{copy.title}</h1><p>{copy.subtitle}</p><label>{copy.name}<input value={displayName} maxLength={24} autoComplete="nickname" onChange={(event) => setDisplayName(event.target.value)} /></label><label>{copy.code}<input value={roomCode} maxLength={6} inputMode="text" onChange={(event) => setRoomCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} /></label><button className="uno-student-primary" disabled={loading} onClick={() => { if (!displayName.trim()) { setError(copy.missingName); return; } if (!roomCode) { setError(copy.missingCode); return; } request(() => roomService.joinRoom(roomCode, displayName)); }}>{copy.join}</button>{error && <p role="alert" className="uno-student-error">{error}</p>}</section></main>;

  if (snapshot.room.status === "waiting") return <main className="uno-student-page"><section className="uno-student-panel uno-student-lobby"><span className="uno-student-kicker">CWE</span><h1>{copy.waiting}</h1><p>房间 <b>{snapshot.room.code}</b></p><div className="uno-student-players">{snapshot.players.map((player) => <StudentUnoPlayerSummary key={player.id} player={player} />)}</div><small>房主开始后会自动进入牌局。</small><button onClick={leave}>{copy.leave}</button></section></main>;

  if (snapshot.room.status === "finished") return <main className="uno-student-page"><section className="uno-student-panel uno-student-result"><div className="uno-student-trophy">🏆</div><h1>{winner ? `${winner.display_name} 获胜！` : copy.finished}</h1><button className="uno-student-primary" onClick={leave}>{copy.leave}</button></section></main>;

  return <main className="uno-student-page"><section className="uno-student-game">
    <header className="uno-student-header"><div><span className="uno-student-kicker">CWE · 拼音UNO</span><h1>{isMyTurn ? copy.turn : copy.otherTurn}</h1></div><button onClick={() => request(() => roomService.viewRoom(sessionToken))}>{copy.refresh}</button></header>
    <div className="uno-student-players">{snapshot.players.map((player) => <StudentUnoPlayerSummary key={player.id} player={player} current={player.id === currentPlayerId} />)}</div>
    <div className="uno-student-table"><button className="uno-student-draw" disabled={!isMyTurn || loading} onClick={() => request(() => roomService.drawCard(sessionToken, snapshot.room.public_state.version))}><StudentUnoCardBack /><small>{copy.draw}</small></button>{top && <div className="uno-student-discard"><StudentUnoCard card={top} /><small>弃牌堆</small></div>}{wildCardId && <div className="uno-student-wild"><strong>{copy.chooseTone}</strong>{(["blue", "green", "yellow", "red"] as UnoOnlineColor[]).map((color, index) => <button className={color} key={color} onClick={() => { const card = hand.find((item) => item.id === wildCardId); if (card) playCard(card, color); }}>{index + 1}</button>)}</div>}</div>
    {selected && isMyTurn && <div className="uno-student-selected"><strong>{cardLabel(selected)}</strong><span>{copy.select}</span><button className="uno-student-primary" disabled={loading} onClick={() => playCard(selected)}>{copy.play}</button></div>}
    <div className="uno-student-hand" aria-label="我的手牌">{hand.map((card) => <StudentUnoCard key={card.id} card={card} selected={selectedId === card.id} legal={isMyTurn ? isLegal(card) : undefined} onClick={isMyTurn && isLegal(card) ? () => setSelectedId(card.id) : undefined} />)}</div>
    <footer><button onClick={leave}>{copy.leave}</button></footer>{error && <p role="alert" className="uno-student-error">{error}</p>}
  </section></main>;
}
