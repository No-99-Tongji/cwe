import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const sourcePath = new URL("../app/games/power-cup/power-cup-engine.ts", import.meta.url);
const source = await readFile(sourcePath, "utf8");
const questionBankPath = new URL("../app/games/power-cup/data/question-bank-v4.design.json", import.meta.url);
const questionBank = await readFile(questionBankPath, "utf8");
const testSource = source.replace(
  'import questionBankV4 from "./data/question-bank-v4.design.json";',
  `const questionBankV4 = ${questionBank} as const;`,
);
const compiled = ts.transpileModule(testSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const engine = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

const player = (overrides = {}) => ({
  id: "p1", name: "P1", isAi: false, color: "#f00", team: ["rabbit", "cow", "fox"], used: [], activeAthlete: "rabbit",
  position: 0, score: 0, stars: 0, collectedStarTiles: [], correctCount: 0, downed: false, protectionTurns: 0, skillsUsed: [], ...overrides,
});

assert.equal(engine.validatePowerCupTrack(), true, "track must keep its declared 28-tile design");
assert.equal(engine.powerCupTrack.length, 28, "declared board count must match actual tiles");
assert.equal(new Set(engine.powerCupTrack.map((tile) => tile.position.join(","))).size, 28, "all 28 board tiles must have distinct coordinates");
const nearestTileDistance = Math.min(...engine.powerCupTrack.flatMap((tile, index) => engine.powerCupTrack.slice(index + 1).map((other) => Math.hypot(tile.position[0] - other.position[0], tile.position[1] - other.position[1]))));
assert.ok(nearestTileDistance >= 1.25, "tile centres must retain a visible gap instead of overlapping at a corner");
assert.equal(engine.powerCupTrack[0].effect, "start", "start must remain at the first tile");
assert.equal(engine.powerCupTrack.at(-1).effect, "finish", "finish must remain at the final tile");
assert.equal(engine.powerCupTileMarker("boost3"), "+3", "boost labels must match their engine effect");
assert.equal(engine.powerCupTileMarker("back4"), "−4", "set-back labels must match their engine effect");
assert.equal(engine.powerCupTileMarker("trip"), "⚠", "trip tiles must use the board legend icon");
assert.equal(engine.validatePowerCupQuestionBank(), true, "the V4 design bank must meet its declared integrity checks");
assert.equal(engine.powerCupQuestions.length, 251, "the V4 design question bank must replace the former 19-card default");
assert.equal(engine.powerCupQuestions.filter((question) => question.kind === "read").length, 161, "V4 must retain 161 reading cards");
assert.equal(engine.powerCupQuestions.filter((question) => question.kind === "apply").length, 90, "V4 must retain 90 rule-application cards");
assert.deepEqual(engine.allPowerCupModules, ["initialFinal", "toneRecognition", "tonePlacement", "neutralTone", "sandhi", "spellingRules"], "the question modules must remain the six text-based learning areas");
assert.ok(engine.powerCupQuestions.every((question) => !Object.keys(question).some((key) => /audio|listen|record|playback/i.test(key))), "Power Cup questions must not carry listening or playback fields");
assert.ok(engine.powerCupQuestions.every((question) => question.reviewStatus === "design"), "the text questions must retain their design review status");
assert.ok(engine.createQuestionDeck(["initialFinal", "spellingRules"], "easy").every((item) => item.module === "initialFinal"), "Easy deck must retain only selected basic-level cards");
assert.ok(engine.createQuestionDeck(["initialFinal", "spellingRules"], "hard").some((item) => item.module === "spellingRules"), "Hard deck must include spelling-rule questions when selected");
const fullDeck = engine.createQuestionDeck(engine.allPowerCupModules, "hard", () => 0.5);
assert.equal(fullDeck.length, 251, "the full V4 deck must retain every candidate exactly once before recycling");
assert.equal(new Set(fullDeck.map((item) => item.id)).size, fullDeck.length, "each module bag must exhaust its distinct questions before recycling");
const recentIds = fullDeck.slice(-10).map((question) => question.id);
const recycledDeck = engine.recycleQuestionDeck(engine.allPowerCupModules, "hard", fullDeck.at(-1).id, () => 0.5, recentIds);
assert.notEqual(recycledDeck[0].id, fullDeck.at(-1).id, "a recycled multi-question deck must avoid an immediate repeat");
assert.ok(!recentIds.includes(recycledDeck[0].id), "a recycled deck should avoid the most recent ten questions when alternatives exist");
assert.equal(engine.movePowerCupPlayer(26, 6).to, 27, "moves must cap at the finish");
assert.deepEqual(engine.followDistance(6), 3, "follow is capped at three spaces");
assert.deepEqual(engine.followDistance(2), 2, "follow retains a shorter actual die move");

const star = engine.applyPowerCupTile(player({ position: 4 }), engine.powerCupTrack[4]);
assert.equal(star.stars, 1, "star tile grants exactly one star");
assert.equal(star.position, 4, "star tile does not chain to another tile");
assert.equal(star.collectedStarTile, 4, "a first star records the tile for this player");
assert.equal(engine.applyPowerCupTile(player({ position: 4, collectedStarTiles: [4] }), engine.powerCupTrack[4]).stars, 0, "a player cannot collect the same star tile twice in one race");
const boost = engine.applyPowerCupTile(player({ position: 10 }), engine.powerCupTrack[10]);
assert.equal(boost.position, 13, "boost resolves once by its declared distance");
assert.equal(engine.applyPowerCupTile(player({ position: 18 }), engine.powerCupTrack[18]).position, 19, "+1 from tile 18 must not trigger tile 19's -2");
assert.equal(engine.applyPowerCupTile(player({ position: 22 }), engine.powerCupTrack[22]).position, 24, "+2 from tile 22 must not trigger tile 24's trip");
assert.equal(engine.applyPowerCupTile(player({ position: 14 }), engine.powerCupTrack[14]).position, 10, "backward movement does not resolve its destination again");

const actor = player({ id: "a", position: 7, activeAthlete: "grayPointedEar" });
const target = player({ id: "b", position: 8, activeAthlete: "cow" });
assert.equal(engine.canTrip(actor, target), true, "trip target one tile ahead is legal");
assert.equal(engine.resolveTrip(target, true).blockedBy, "cow", "cow consumes the first actual trip attempt");
assert.equal(engine.resolveTrip(player({ protectionTurns: 1 }), false).blockedBy, "protection", "protection blocks before cow logic");
for (const tileIndex of [7, 16, 24]) {
  const tile = engine.powerCupTrack[tileIndex];
  const tripped = engine.applyPowerCupTile(player({ position: tileIndex }), tile);
  assert.equal(tile.effect, "trip", `tile ${tileIndex} must remain a trip tile`);
  assert.equal(tripped.downed, true, `tile ${tileIndex} must begin the shared fallen flow`);
}
for (const athlete of Object.keys(engine.powerCupAthletes)) {
  const attacked = player({ id: `${athlete}-attacked`, activeAthlete: athlete });
  const sameAnimalOtherPlayer = player({ id: `${athlete}-other`, activeAthlete: athlete });
  const result = engine.resolveTrip(attacked, false);
  const afterTrip = [attacked, sameAnimalOtherPlayer].map((item) => item.id === attacked.id && result.applied ? { ...item, downed: true } : item);
  assert.equal(afterTrip[0].downed, true, `${athlete} can enter the fallen state`);
  assert.equal(afterTrip[1].downed, false, `only the targeted ${athlete} player can fall`);
}
assert.equal(engine.resolveTrip(player({ activeAthlete: "cow" }), true).applied, false, "Spotty Moo stays upright when anti-trip applies");
assert.equal(engine.resolveTrip(player({ activeAthlete: "rabbit", protectionTurns: 1 }), false).applied, false, "recovery protection keeps an athlete upright");
assert.equal(engine.canSwap(player({ position: 5 }), player({ position: 8 })), true, "fox can swap at three ahead");
assert.equal(engine.canSwap(player({ position: 5 }), player({ position: 9 })), false, "fox cannot swap beyond three ahead");

assert.equal(engine.mainMovePassedOpponent(4, 7, 6), true, "rabbit qualification records a strict main-move pass");
assert.equal(engine.mainMovePassedOpponent(4, 6, 6), false, "landing on the opponent does not count as passing");
assert.equal(engine.mainMovePassedOpponent(6, 7, 6), false, "starting on the opponent does not count as passing");

const mover = player({ id: "mover", position: 5, activeAthlete: "rabbit" });
const chicken = player({ id: "chicken", position: 5, activeAthlete: "chicken" });
const snapshot = engine.createTurnSnapshot([mover, chicken], mover.id, engine.movePowerCupPlayer(5, 2));
assert.equal(engine.canChickenFollow(chicken, snapshot), true, "a chicken that started on the mover tile can follow");
const movedChickenSnapshot = engine.recordTurnPositionChange(snapshot, chicken.id);
assert.equal(engine.canChickenFollow(chicken, movedChickenSnapshot), false, "a chicken moved away and back cannot follow by comparing only final coordinates");
assert.equal(engine.followDistance(engine.movePowerCupPlayer(26, 6).actual), 1, "a chicken follows only the actual capped die movement near the finish");

for (const [id, letter, tone, display] of [["PPC-V4-162", "u", 2, "liú"], ["PPC-V4-163", "i", 4, "guì"], ["PPC-V4-164", "i", 3, "shuǐ"], ["PPC-V4-182", "ü", 3, "nǚ"]]) {
  const question = engine.powerCupQuestions.find((item) => item.id === id);
  assert.ok(question, `${id} must exist`);
  assert.equal(engine.isCorrectTonePlacement(question, letter, tone), true, `${display} must require both its letter and tone`);
  assert.equal(engine.isCorrectTonePlacement(question, letter, 1), false, `${display} must reject the wrong tone`);
}

for (const [hanzi, letter, tone, phrase] of [["一半", "i", 2, "yí bàn"], ["一天", "i", 4, "yì tiān"], ["不对", "u", 2, "bú duì"], ["不好", "u", 4, "bù hǎo"]]) {
  const question = engine.powerCupQuestions.find((item) => item.hanzi === hanzi);
  assert.ok(question, `${hanzi} must exist in the V4 bank`);
  assert.equal(question.correct, phrase, `${hanzi} must retain its actual sandhi reading`);
  assert.equal(engine.isCorrectTonePlacement(question, letter, tone), true, `${hanzi} must validate both vowel position and actual tone`);
}
assert.ok(engine.powerCupQuestions.some((question) => question.subtype === "third_2"), "the V4 deck must include two-syllable third-tone reading");
assert.ok(engine.powerCupQuestions.some((question) => question.subtype === "third_3"), "the V4 deck must include three-syllable third-tone reading");
assert.ok(engine.powerCupQuestions.some((question) => question.subtype === "third_4"), "the V4 deck must include four-syllable third-tone reading");
assert.ok(engine.powerCupQuestions.some((question) => question.hanzi === "狮子 / 识字" && question.requiresTeacher), "neutral-tone contrasts must remain teacher-confirmed reading cards");

const scored = engine.scoreRace([player({ id: "a", stars: 2 }), player({ id: "b", stars: 1 }), player({ id: "c", stars: 4 })], ["b", "a", "c"]);
assert.deepEqual(scored.map((item) => item.total), [4, 4, 4], "medals and stars must be totaled without an invented tie breaker");

console.log("Power Cup engine checks passed: track, movement, stars, strict pass/follow rules, tone placement, protection, skills, and scoring.");
