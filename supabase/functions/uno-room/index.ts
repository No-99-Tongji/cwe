import { createClient } from "npm:@supabase/supabase-js@2";

type Tone = 1 | 2 | 3 | 4;
type Color = "blue" | "green" | "yellow" | "red";
type CardType = "pinyin" | "skip" | "reverse" | "draw2" | "wild" | "wild4";
type Card = { id: string; type: CardType; tone?: Tone; color?: Color; baseSyllable?: string; pinyin?: string };
type Input = { action: "create" | "join" | "view" | "start" | "play" | "draw" | "leave"; roomCode?: string; displayName?: string; maxPlayers?: number; difficulty?: "beginner" | "intermediate" | "advanced"; sessionToken?: string; cardId?: string; color?: Color; version?: number };

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const tones: Record<string, string[]> = {
  a: ["ā", "á", "ǎ", "à"], e: ["ē", "é", "ě", "è"], i: ["ī", "í", "ǐ", "ì"],
  o: ["ō", "ó", "ǒ", "ò"], u: ["ū", "ú", "ǔ", "ù"], ü: ["ǖ", "ǘ", "ǚ", "ǜ"],
};
const colorForTone: Record<Tone, Color> = { 1: "blue", 2: "green", 3: "yellow", 4: "red" };
const pool = {
  beginner: ["ba", "pa", "ma", "fa", "da", "ta", "na", "la", "ga", "ka", "ha", "bo", "po", "mo", "fo", "de", "te", "ne", "le", "ge", "ke", "he", "mi", "li", "ni", "gu", "ku", "hu"],
  intermediate: ["zhe", "che", "she", "ri", "zhen", "chen", "shen", "ren", "bang", "peng", "ming", "ting", "shui", "xue", "yuan", "yue", "guo", "huan", "nian", "liang", "qiao", "xiao", "you", "mei"],
  advanced: ["zhuang", "chuai", "shuang", "xiong", "qiong", "juan", "quan", "xuan", "lüe", "nüe", "guang", "kuang", "huang", "jiong", "qiong", "xiong", "zhui", "chui", "shui", "yuan", "yue", "yan", "ying", "zhen"],
};

function json(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } }); }
function fail(message: string, status = 400) { return json({ error: message }, status); }
function shuffle<T>(items: T[]) { const result = [...items]; for (let i = result.length - 1; i > 0; i -= 1) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [result[i], result[j]] = [result[j], result[i]]; } return result; }
function toneMark(value: string, tone: Tone) {
  const priority = ["a", "o", "e"].find((letter) => value.includes(letter));
  const index = priority ? value.indexOf(priority) : value.includes("iu") ? value.indexOf("u") : value.includes("ui") ? value.indexOf("i") : Math.max(value.lastIndexOf("i"), value.lastIndexOf("u"), value.lastIndexOf("ü"));
  const character = value[index];
  return `${value.slice(0, index)}${tones[character][tone - 1]}${value.slice(index + 1)}`.normalize("NFC");
}
function deckFor(difficulty: "beginner" | "intermediate" | "advanced") {
  const bases = shuffle(pool[difficulty]).slice(0, difficulty === "beginner" ? 10 : difficulty === "intermediate" ? 12 : 15);
  const pinyin = bases.flatMap((base) => ([1, 2, 3, 4] as Tone[]).map((tone) => ({ id: crypto.randomUUID(), type: "pinyin" as const, tone, color: colorForTone[tone], baseSyllable: base, pinyin: toneMark(base, tone) })));
  const actions = ([1, 2, 3, 4] as Tone[]).flatMap((tone) => (["skip", "reverse", "draw2"] as const).map((type) => ({ id: crypto.randomUUID(), type, tone, color: colorForTone[tone] })));
  const wilds = Array.from({ length: 4 }, () => ({ id: crypto.randomUUID(), type: "wild" as const })).concat(Array.from({ length: 4 }, () => ({ id: crypto.randomUUID(), type: "wild4" as const })));
  return shuffle([...pinyin, ...actions, ...wilds]);
}
function roomCode() { const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; return Array.from({ length: 6 }, () => alphabet[crypto.getRandomValues(new Uint32Array(1))[0] % alphabet.length]).join(""); }
function nextSeat(seat: number, direction: number, count: number, steps = 1) { return (seat + direction * steps + count * 4) % count; }
function isLegal(card: Card, hand: Card[], top: Card | undefined, color: Color) {
  if (card.type === "wild") return true;
  if (card.type === "wild4") return !hand.some((item) => item.type === "pinyin" && item.color === color);
  if (card.color === color) return true;
  if (card.type !== "pinyin" && top?.type === card.type) return true;
  return card.type === "pinyin" && top?.type === "pinyin" && card.baseSyllable === top.baseSyllable;
}
function take(deck: Card[], discard: Card[], count: number) {
  let nextDeck = [...deck]; let nextDiscard = [...discard];
  if (nextDeck.length < count && nextDiscard.length > 1) { const top = nextDiscard.pop()!; nextDeck = shuffle([...nextDeck, ...nextDiscard]); nextDiscard = [top]; }
  return { deck: nextDeck.slice(count), discard: nextDiscard, cards: nextDeck.slice(0, count) };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return fail("POST only", 405);
  const endpoint = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!endpoint || !serviceKey) return fail("UNO room service is not configured", 500);
  const db = createClient(endpoint, serviceKey, { auth: { persistSession: false } });
  const input = await request.json() as Input;
  const displayName = input.displayName?.trim().slice(0, 24);
  const now = new Date().toISOString();

  const expireRooms = async () => { await db.from("uno_rooms").update({ status: "expired" }).in("status", ["waiting", "playing"]).lte("expires_at", now); };
  const viewer = async () => {
    if (!input.sessionToken) return null;
    const { data } = await db.from("uno_players").select("id, room_id, display_name, seat, is_host").eq("session_token", input.sessionToken).maybeSingle();
    return data;
  };
  const snapshot = async (playerId: string, roomId: string) => {
    const [{ data: room }, { data: players }, { data: hands }, { data: state }, { data: self }] = await Promise.all([
      db.from("uno_rooms").select("id, code, status, max_players, settings, public_state, expires_at").eq("id", roomId).single(),
      db.from("uno_players").select("id, display_name, seat, is_host, is_connected").eq("room_id", roomId).order("seat"),
      db.from("uno_hands").select("player_id, cards").eq("room_id", roomId),
      db.from("uno_game_state").select("version").eq("room_id", roomId).maybeSingle(),
      db.from("uno_hands").select("cards").eq("room_id", roomId).eq("player_id", playerId).maybeSingle(),
    ]);
    if (!room || !players) throw new Error("Room not found");
    const handCount = new Map((hands ?? []).map((item) => [item.player_id, (item.cards as Card[]).length]));
    return { room: { ...room, public_state: { ...room.public_state, version: state?.version ?? 0 } }, players: players.map((item) => ({ ...item, hand_count: handCount.get(item.id) ?? 0 })), self: { player_id: playerId, hand: (self?.cards ?? []) as Card[] } };
  };

  try {
    await expireRooms();
    if (input.action === "create") {
      if (!displayName || !input.maxPlayers || input.maxPlayers < 2 || input.maxPlayers > 4) return fail("A name and 2-4 players are required");
      let code = roomCode();
      for (let attempt = 0; attempt < 4; attempt += 1) { const { data } = await db.from("uno_rooms").select("id").eq("code", code).maybeSingle(); if (!data) break; code = roomCode(); }
      const { data: room, error: roomError } = await db.from("uno_rooms").insert({ code, max_players: input.maxPlayers, settings: { difficulty: input.difficulty ?? "beginner" } }).select("id").single();
      if (roomError || !room) return fail(roomError?.message ?? "Could not create room", 500);
      const { data: player, error: playerError } = await db.from("uno_players").insert({ room_id: room.id, display_name: displayName, seat: 0, is_host: true }).select("id, session_token").single();
      if (playerError || !player) return fail(playerError?.message ?? "Could not create player", 500);
      await Promise.all([
        db.from("uno_rooms").update({ host_player_id: player.id }).eq("id", room.id),
        db.from("uno_hands").insert({ room_id: room.id, player_id: player.id, cards: [] }),
        db.from("uno_game_state").insert({ room_id: room.id, deck: [], discard: [], current_player_id: player.id }),
      ]);
      return json({ ...(await snapshot(player.id, room.id)), session_token: player.session_token });
    }

    if (input.action === "join") {
      if (!displayName || !input.roomCode) return fail("A name and room code are required");
      const { data: room } = await db.from("uno_rooms").select("id, status, max_players").eq("code", input.roomCode.toUpperCase()).maybeSingle();
      if (!room || room.status === "expired") return fail("Room not found or expired", 404);
      if (room.status !== "waiting") return fail("This game has already started", 409);
      const { data: occupants } = await db.from("uno_players").select("id, seat").eq("room_id", room.id).eq("is_connected", true).order("seat");
      if (!occupants || occupants.length >= room.max_players) return fail("This room is full", 409);
      // PostgREST may serialize smallint values as strings. Normalize before
      // testing available numeric seats, otherwise a second player can reuse 0.
      const usedSeats = new Set(occupants.map((player) => Number(player.seat)));
      const seat = [0, 1, 2, 3].find((value) => !usedSeats.has(value));
      if (seat === undefined) return fail("No seat is available", 409);
      const { data: player, error } = await db.from("uno_players").insert({ room_id: room.id, display_name: displayName, seat }).select("id, session_token").single();
      if (error || !player) return fail(error?.message ?? "Could not join room", 500);
      await db.from("uno_hands").insert({ room_id: room.id, player_id: player.id, cards: [] });
      return json({ ...(await snapshot(player.id, room.id)), session_token: player.session_token });
    }

    const current = await viewer();
    if (!current) return fail("Room session is missing or expired", 401);
    if (input.action === "view") return json(await snapshot(current.id, current.room_id));
    const { data: room } = await db.from("uno_rooms").select("*").eq("id", current.room_id).single();
    if (!room || room.status === "expired") return fail("This room has expired", 410);

    if (input.action === "leave") { await db.from("uno_players").update({ is_connected: false }).eq("id", current.id); return json({ ok: true }); }

    if (input.action === "start") {
      if (!current.is_host || room.status !== "waiting") return fail("Only the host can start a waiting room", 403);
      const { data: players } = await db.from("uno_players").select("id, seat").eq("room_id", room.id).eq("is_connected", true).order("seat");
      if (!players || players.length < 2) return fail("At least two players are required");
      let deck = deckFor(room.settings.difficulty ?? "beginner");
      const hands = players.map((player) => ({ player_id: player.id, cards: deck.splice(0, 7) }));
      const first = deck.splice(Math.max(0, deck.findIndex((card) => card.type === "pinyin")), 1)[0] ?? deck.shift()!;
      await db.from("uno_hands").upsert(hands.map((hand) => ({ room_id: room.id, ...hand })));
      await db.from("uno_game_state").update({ deck, discard: [first], current_player_id: players[0].id, direction: 1, version: 1 }).eq("room_id", room.id);
      await db.from("uno_rooms").update({ status: "playing", public_state: { top_card: first, current_player_id: players[0].id, current_color: first.color, direction: 1, winner_id: null } }).eq("id", room.id);
      return json(await snapshot(current.id, room.id));
    }

    if (room.status !== "playing") return fail("This game is not active", 409);
    const [{ data: state }, { data: players }, { data: rows }] = await Promise.all([
      db.from("uno_game_state").select("*").eq("room_id", room.id).single(),
      db.from("uno_players").select("id, seat").eq("room_id", room.id).eq("is_connected", true).order("seat"),
      db.from("uno_hands").select("player_id, cards").eq("room_id", room.id),
    ]);
    if (!state || !players || !rows) return fail("Game state is incomplete", 500);
    if (state.current_player_id !== current.id) return fail("It is not your turn", 403);
    if (input.version !== undefined && input.version !== state.version) return fail("The room changed. Refreshing state.", 409);
    const allHands = new Map(rows.map((item) => [item.player_id, [...(item.cards as Card[])]]));
    const deck = [...(state.deck as Card[])]; const discard = [...(state.discard as Card[])]; const hand = allHands.get(current.id) ?? [];
    const publicState = room.public_state as { current_color?: Color };
    const color = publicState.current_color ?? (discard.at(-1)?.color as Color) ?? "blue";

    if (input.action === "draw") {
      const drawn = take(deck, discard, 1); allHands.set(current.id, [...hand, ...drawn.cards]);
      const next = players[nextSeat(current.seat, state.direction, players.length)];
      await db.from("uno_hands").upsert([...allHands].map(([player_id, cards]) => ({ room_id: room.id, player_id, cards })));
      await db.from("uno_game_state").update({ deck: drawn.deck, discard: drawn.discard, current_player_id: next.id, version: state.version + 1 }).eq("room_id", room.id);
      await db.from("uno_rooms").update({ public_state: { ...publicState, current_player_id: next.id, version: state.version + 1 } }).eq("id", room.id);
      return json(await snapshot(current.id, room.id));
    }

    if (input.action !== "play" || !input.cardId) return fail("Unknown UNO action");
    const card = hand.find((item) => item.id === input.cardId);
    if (!card || !isLegal(card, hand, discard.at(-1), color)) return fail("That card cannot be played", 409);
    if ((card.type === "wild" || card.type === "wild4") && !input.color) return fail("Choose a tone color for a Wild card");
    allHands.set(current.id, hand.filter((item) => item.id !== card.id)); discard.push(card);
    let nextDirection = state.direction; let steps = 1; let nextDeck = deck; let nextDiscard = discard;
    if (card.type === "reverse") nextDirection = state.direction === 1 ? -1 : 1;
    if (card.type === "skip") steps = 2;
    const target = players[nextSeat(current.seat, nextDirection, players.length)];
    if (card.type === "draw2" || card.type === "wild4") { const drawn = take(nextDeck, nextDiscard, card.type === "draw2" ? 2 : 4); nextDeck = drawn.deck; nextDiscard = drawn.discard; allHands.set(target.id, [...(allHands.get(target.id) ?? []), ...drawn.cards]); steps = 2; }
    const next = players[nextSeat(current.seat, nextDirection, players.length, steps)];
    const winner = (allHands.get(current.id) ?? []).length === 0 ? current.id : null;
    await db.from("uno_hands").upsert([...allHands].map(([player_id, cards]) => ({ room_id: room.id, player_id, cards })));
    await db.from("uno_game_state").update({ deck: nextDeck, discard: nextDiscard, current_player_id: next.id, direction: nextDirection, version: state.version + 1 }).eq("room_id", room.id);
    await db.from("uno_rooms").update({ status: winner ? "finished" : "playing", public_state: { top_card: card, current_player_id: next.id, current_color: input.color ?? card.color ?? color, direction: nextDirection, winner_id: winner, version: state.version + 1 } }).eq("id", room.id);
    return json(await snapshot(current.id, room.id));
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Unexpected UNO room error", 500);
  }
});
