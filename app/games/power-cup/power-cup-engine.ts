import questionBankV4 from "./data/question-bank-v4.design.json";

export const POWER_CUP_TRACK_LENGTH = 28;

export type PowerCupMode = "ai" | "classroom";
export type PowerCupDifficulty = "easy" | "normal" | "hard";
export type PowerCupModule = "initialFinal" | "toneRecognition" | "tonePlacement" | "neutralTone" | "sandhi" | "spellingRules";
export type PowerCupAthleteId = "rabbit" | "chicken" | "pony" | "cow" | "grayPointedEar" | "fox";
export type PowerCupSkill = "leap" | "follow" | "reroll" | "antiTrip" | "trip" | "swap";
export type PowerCupTileEffect = "start" | "normal" | "star" | "trip" | "boost1" | "boost2" | "boost3" | "back2" | "back4" | "finish";

export type PowerCupTile = {
  tileId: string;
  order: number;
  position: readonly [number, number];
  color: "blue" | "yellow" | "pink" | "purple" | "green" | "orange";
  effect: PowerCupTileEffect;
  safe: boolean;
};

export type PowerCupPlayer = {
  id: string;
  name: string;
  isAi: boolean;
  color: string;
  team: PowerCupAthleteId[];
  used: PowerCupAthleteId[];
  activeAthlete?: PowerCupAthleteId;
  position: number;
  score: number;
  stars: number;
  /** Star tiles are collectible once per player in each race. */
  collectedStarTiles: number[];
  correctCount: number;
  downed: boolean;
  protectionTurns: number;
  skillsUsed: PowerCupAthleteId[];
  finishedAt?: number;
};

export type PowerCupQuestion = {
  id: string;
  module: PowerCupModule;
  kind: "read" | "apply";
  subtype: PowerCupQuestionSubtype;
  level: "basic" | "intermediate" | "advanced";
  prompt: string;
  display: string;
  hanzi?: string;
  teacherNote?: string;
  requiresTeacher: boolean;
  options: readonly string[];
  correct: string;
  clue?: string;
  toneTask?: {
    base: string;
    display: string;
    letters: readonly string[];
    correctLetter: string;
    correctTone: 1 | 2 | 3 | 4;
  };
  reviewStatus: "design";
};

export type PowerCupQuestionSubtype =
  | "syllable" | "word" | "phrase" | "third_2" | "third_3" | "third_4"
  | "tone_placement" | "yi_sandhi" | "bu_sandhi" | "neutral_contrast"
  | "neutral_read" | "spelling_application";

export type PowerCupMove = {
  from: number;
  to: number;
  requested: number;
  actual: number;
  passed: number[];
  finished: boolean;
};

export type PowerCupTileResult = {
  kind: PowerCupTileEffect;
  message: string;
  position: number;
  stars: number;
  downed: boolean;
  collectedStarTile?: number;
};

export type PowerCupTurnSnapshot = {
  playerId: string;
  from: number;
  actual: number;
  passedIds: string[];
  starts: Record<string, number>;
  positionChanges: Record<string, number>;
};

export type PowerCupTripResult = {
  applied: boolean;
  blockedBy: "protection" | "cow" | null;
  targetDowned: boolean;
};

// A 10-by-6 perimeter supplies exactly 28 unique stops.  The previous two
// inner top-left coordinates were closer than one tile width, which made the
// finish overlap the corner.  The finish is now the final outer-left stop:
// visibly adjacent to, but distinct from, the start at index 0.
const coordinates: Array<readonly [number, number]> = [
  [-5.8, 3.45], [-4.51, 3.45], [-3.22, 3.45], [-1.93, 3.45], [-0.64, 3.45], [0.65, 3.45], [1.94, 3.45], [3.23, 3.45], [4.52, 3.45], [5.81, 3.45],
  [5.81, 2], [5.81, 0.55], [5.81, -0.9], [5.81, -2.35], [5.81, -3.8],
  [4.52, -3.8], [3.23, -3.8], [1.94, -3.8], [0.65, -3.8], [-0.64, -3.8], [-1.93, -3.8], [-3.22, -3.8], [-4.51, -3.8], [-5.8, -3.8],
  [-5.8, -2.35], [-5.8, -0.9], [-5.8, 0.55], [-5.8, 2],
];

const effectAt: Record<number, PowerCupTileEffect> = {
  0: "start", 4: "star", 7: "trip", 10: "boost3", 12: "star", 14: "back4", 16: "trip", 18: "boost1", 19: "back2", 20: "star", 22: "boost2", 24: "trip", 27: "finish",
};
const colors: PowerCupTile["color"][] = ["blue", "yellow", "pink", "purple", "green", "orange"];

export const powerCupTrack: readonly PowerCupTile[] = coordinates.map((position, order) => ({
  tileId: `cup-${order}`,
  order,
  position,
  color: colors[order % colors.length],
  effect: effectAt[order] ?? "normal",
  safe: order === 0 || order === 1 || order === POWER_CUP_TRACK_LENGTH - 2 || order === POWER_CUP_TRACK_LENGTH - 1,
}));

export function powerCupTileMarker(effect: PowerCupTileEffect) {
  if (effect === "start") return "START";
  if (effect === "finish") return "FINISH";
  if (effect === "star") return "★";
  if (effect === "trip") return "⚠";
  if (effect === "boost1") return "+1";
  if (effect === "boost2") return "+2";
  if (effect === "boost3") return "+3";
  if (effect === "back2") return "−2";
  if (effect === "back4") return "−4";
  return "";
}

export const powerCupAthletes: Record<PowerCupAthleteId, { skill: PowerCupSkill; image: string; englishName: string }> = {
  rabbit: { skill: "leap", image: "/assets/games/pinyin-power-cup/characters/rabbit.png", englishName: "Toothy Bunny" },
  chicken: { skill: "follow", image: "/assets/games/pinyin-power-cup/characters/chicken.png", englishName: "Morny Roosty" },
  pony: { skill: "reroll", image: "/assets/games/pinyin-power-cup/characters/pony.png", englishName: "Pinky Pony" },
  cow: { skill: "antiTrip", image: "/assets/games/pinyin-power-cup/characters/cow.png", englishName: "Spotty Moo" },
  grayPointedEar: { skill: "trip", image: "/assets/games/pinyin-power-cup/characters/gray_pointed_ear.png", englishName: "Cooly Wolfy" },
  fox: { skill: "swap", image: "/assets/games/pinyin-power-cup/characters/fox.png", englishName: "Clever Fo" },
};

export const allPowerCupModules: readonly PowerCupModule[] = ["initialFinal", "toneRecognition", "tonePlacement", "neutralTone", "sandhi", "spellingRules"];

type V4Answer = string | {
  vowel?: string;
  tone?: number;
  result?: string;
  pronouncedPhrase?: string;
  toneOn?: string;
  pinyin?: string;
  left?: string;
  right?: string;
};

type V4Card = {
  id: string;
  kind: "read" | "apply";
  subtype: PowerCupQuestionSubtype;
  status: "design";
  level: PowerCupQuestion["level"];
  display: string;
  hanzi?: string;
  teacherNote?: string;
  answer?: V4Answer;
  untonedPinyin?: string;
};

const moduleBySubtype: Record<PowerCupQuestionSubtype, PowerCupModule> = {
  syllable: "initialFinal", word: "initialFinal", phrase: "initialFinal",
  third_2: "toneRecognition", third_3: "toneRecognition", third_4: "toneRecognition",
  tone_placement: "tonePlacement", yi_sandhi: "sandhi", bu_sandhi: "sandhi",
  neutral_contrast: "neutralTone", neutral_read: "neutralTone", spelling_application: "spellingRules",
};

const weightedQuestionBuckets: Record<PowerCupQuestionSubtype, number> = {
  syllable: 18, word: 22, phrase: 15, third_2: 7, third_3: 5, third_4: 3,
  tone_placement: 10, yi_sandhi: 5, bu_sandhi: 5, neutral_contrast: 2,
  neutral_read: 5, spelling_application: 3,
};

function answerObject(answer: V4Answer | undefined) {
  return typeof answer === "object" && answer !== null ? answer : {};
}

function buildToneTask(base: string, answer: V4Answer | undefined, display: string) {
  const parsed = answerObject(answer);
  if (!parsed.vowel || !parsed.tone || !parsed.result) return undefined;
  return {
    base,
    display,
    letters: [...base],
    correctLetter: parsed.vowel,
    correctTone: parsed.tone as 1 | 2 | 3 | 4,
  };
}

function buildQuestion(card: V4Card): PowerCupQuestion {
  const answer = answerObject(card.answer);
  const sandhiBase = card.subtype === "yi_sandhi" ? "yi" : card.subtype === "bu_sandhi" ? "bu" : undefined;
  const correct = typeof card.answer === "string"
    ? card.answer
    : answer.result ?? answer.pronouncedPhrase ?? answer.pinyin ?? ([answer.left, answer.right].filter(Boolean).join(" / ") || card.display);
  const toneTask = card.subtype === "tone_placement"
    ? buildToneTask(card.untonedPinyin ?? "", card.answer, correct)
    : sandhiBase ? buildToneTask(sandhiBase, { vowel: answer.toneOn, tone: answer.tone, result: answer.pronouncedPhrase }, correct) : undefined;
  const requiresTeacher = card.kind === "read" || card.subtype === "neutral_contrast" || card.subtype === "neutral_read" || card.subtype === "spelling_application";
  return {
    id: card.id,
    kind: card.kind,
    subtype: card.subtype,
    level: card.level,
    module: moduleBySubtype[card.subtype],
    prompt: card.display,
    display: card.display,
    hanzi: card.hanzi,
    teacherNote: card.teacherNote,
    requiresTeacher,
    options: [],
    correct,
    toneTask,
    reviewStatus: "design",
  };
}

const v4Cards = (questionBankV4 as { cards: V4Card[] }).cards;

// The V4 bank is deliberately text-only: teacher-confirmed reading, rule
// application, and tone placement. It never loads or synthesizes question audio.
export const powerCupQuestions: readonly PowerCupQuestion[] = v4Cards.map(buildQuestion);

export function shuffled<T>(items: readonly T[], random = Math.random) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const next = Math.floor(random() * (index + 1));
    [result[index], result[next]] = [result[next], result[index]];
  }
  return result;
}

const levelRank: Record<PowerCupQuestion["level"], number> = { basic: 0, intermediate: 1, advanced: 2 };

export function validatePowerCupQuestionBank() {
  return powerCupQuestions.length === 251
    && new Set(powerCupQuestions.map((question) => question.id)).size === powerCupQuestions.length
    && powerCupQuestions.filter((question) => question.kind === "read").length === 161
    && powerCupQuestions.filter((question) => question.kind === "apply").length === 90
    && powerCupQuestions.every((question) => question.reviewStatus === "design" && !Object.keys(question).some((key) => /audio|listen|record|playback/i.test(key)));
}

export function createQuestionDeck(
  modules: readonly PowerCupModule[],
  difficulty: PowerCupDifficulty = "hard",
  random = Math.random,
  recentQuestionIds: readonly string[] = [],
) {
  const ceiling = difficulty === "easy" ? 0 : difficulty === "normal" ? 1 : 2;
  const allowed = powerCupQuestions.filter((question) => modules.includes(question.module) && levelRank[question.level] <= ceiling);
  const candidates = allowed.length ? allowed : powerCupQuestions.filter((question) => levelRank[question.level] <= ceiling);
  const bags = new Map<PowerCupQuestionSubtype, PowerCupQuestion[]>();
  for (const question of candidates) bags.set(question.subtype, [...(bags.get(question.subtype) ?? []), question]);
  for (const [subtype, bag] of bags) bags.set(subtype, shuffled(bag, random));

  const deck: PowerCupQuestion[] = [];
  const recent = new Set(recentQuestionIds.slice(-10));
  while ([...bags.values()].some((bag) => bag.length)) {
    const available = [...bags.entries()].filter(([, bag]) => bag.length);
    const totalWeight = available.reduce((total, [subtype]) => total + weightedQuestionBuckets[subtype], 0);
    let ticket = random() * totalWeight;
    let selected = available[available.length - 1];
    for (const candidate of available) {
      ticket -= weightedQuestionBuckets[candidate[0]];
      if (ticket < 0) { selected = candidate; break; }
    }
    const [subtype, bag] = selected;
    const preferredIndex = bag.findIndex((question) => !recent.has(question.id));
    const [question] = bag.splice(preferredIndex >= 0 ? preferredIndex : 0, 1);
    if (question) deck.push(question);
    if (!bag.length) bags.delete(subtype);
  }
  return deck;
}

export function recycleQuestionDeck(
  modules: readonly PowerCupModule[],
  difficulty: PowerCupDifficulty,
  previousQuestionId: string | null,
  random = Math.random,
  recentQuestionIds: readonly string[] = [],
) {
  const deck = createQuestionDeck(modules, difficulty, random, recentQuestionIds);
  if (deck.length > 1 && deck[0]?.id === previousQuestionId) {
    const replacement = deck.findIndex((question, index) => index > 0 && question.id !== previousQuestionId);
    if (replacement > 0) [deck[0], deck[replacement]] = [deck[replacement], deck[0]];
  }
  return deck;
}

export function rollPowerCupDie(random = Math.random) {
  return Math.min(6, Math.max(1, Math.floor(random() * 6) + 1));
}

export function movePowerCupPlayer(position: number, requested: number): PowerCupMove {
  const from = Math.max(0, Math.min(position, POWER_CUP_TRACK_LENGTH - 1));
  const to = Math.min(POWER_CUP_TRACK_LENGTH - 1, from + Math.max(0, requested));
  return { from, to, requested, actual: to - from, passed: Array.from({ length: to - from }, (_, index) => from + index + 1), finished: to === POWER_CUP_TRACK_LENGTH - 1 };
}

export function applyPowerCupTile(player: PowerCupPlayer, tile = powerCupTrack[player.position]): PowerCupTileResult {
  let position = player.position;
  let stars = 0;
  let downed = player.downed;
  let message = "";
  let collectedStarTile: number | undefined;
  if (tile.effect === "star" && !player.collectedStarTiles.includes(tile.order)) {
    stars = 1;
    collectedStarTile = tile.order;
    message = "Star +1";
  }
  if (tile.effect === "boost1" || tile.effect === "boost2" || tile.effect === "boost3") {
    const distance = Number(tile.effect.slice(-1));
    position = movePowerCupPlayer(position, distance).to;
    message = `Boost +${distance}`;
  }
  if (tile.effect === "back2" || tile.effect === "back4") {
    const distance = Number(tile.effect.slice(-1));
    position = Math.max(0, position - distance);
    message = `Back -${distance}`;
  }
  if (tile.effect === "trip") { downed = true; message = "Tripped"; }
  return { kind: tile.effect, message, position, stars, downed, collectedStarTile };
}

export function mainMovePassedOpponent(from: number, to: number, opponentPosition: number) {
  return from < opponentPosition && to > opponentPosition;
}

export function createTurnSnapshot(players: readonly PowerCupPlayer[], playerId: string, move: PowerCupMove): PowerCupTurnSnapshot {
  const starts = Object.fromEntries(players.map((player) => [player.id, player.position]));
  return {
    playerId,
    from: move.from,
    actual: move.actual,
    starts,
    positionChanges: Object.fromEntries(players.map((player) => [player.id, 0])),
    passedIds: players
      .filter((player) => player.id !== playerId && player.finishedAt === undefined && mainMovePassedOpponent(move.from, move.to, player.position))
      .map((player) => player.id),
  };
}

export function recordTurnPositionChange(snapshot: PowerCupTurnSnapshot, playerId: string): PowerCupTurnSnapshot {
  return { ...snapshot, positionChanges: { ...snapshot.positionChanges, [playerId]: (snapshot.positionChanges[playerId] ?? 0) + 1 } };
}

export function canChickenFollow(player: PowerCupPlayer, snapshot: PowerCupTurnSnapshot) {
  return player.id !== snapshot.playerId
    && player.activeAthlete === "chicken"
    && !player.downed
    && player.finishedAt === undefined
    && snapshot.starts[player.id] === snapshot.from
    && snapshot.from !== 0
    && (snapshot.positionChanges[player.id] ?? 0) === 0
    && followDistance(snapshot.actual) > 0;
}

export function isCorrectTonePlacement(question: PowerCupQuestion, letter: string | null, tone: number | null) {
  return Boolean(question.toneTask && letter === question.toneTask.correctLetter && tone === question.toneTask.correctTone);
}

export function canTrip(actor: PowerCupPlayer, target: PowerCupPlayer) {
  return !actor.downed && !target.downed && target.finishedAt === undefined && (target.position === actor.position || target.position === actor.position + 1);
}

export function resolveTrip(target: PowerCupPlayer, cowAvailable: boolean): PowerCupTripResult {
  if (target.protectionTurns > 0) return { applied: false, blockedBy: "protection", targetDowned: false };
  if (cowAvailable) return { applied: false, blockedBy: "cow", targetDowned: false };
  return { applied: true, blockedBy: null, targetDowned: true };
}

export function canSwap(actor: PowerCupPlayer, target: PowerCupPlayer) {
  const distance = target.position - actor.position;
  return !actor.downed && !target.downed && actor.finishedAt === undefined && target.finishedAt === undefined && distance >= 1 && distance <= 3;
}

export function followDistance(actualDiceDistance: number) {
  return Math.min(Math.max(actualDiceDistance, 0), 3);
}

export function scoreRace(players: readonly PowerCupPlayer[], finishOrder: readonly string[]) {
  return players.map((player) => {
    const place = finishOrder.indexOf(player.id);
    const medal = place === 0 ? 3 : place === 1 ? 2 : 0;
    return { id: player.id, medal, stars: player.stars, total: medal + player.stars };
  });
}

export function validatePowerCupTrack() {
  const ids = new Set(powerCupTrack.map((tile) => tile.tileId));
  const stars = powerCupTrack.filter((tile) => tile.effect === "star").length;
  const trips = powerCupTrack.filter((tile) => tile.effect === "trip").length;
  return powerCupTrack.length === POWER_CUP_TRACK_LENGTH && ids.size === POWER_CUP_TRACK_LENGTH && stars === 3 && trips === 3 && powerCupTrack[1].safe && powerCupTrack.at(-2)?.safe;
}
