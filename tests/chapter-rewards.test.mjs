import assert from "node:assert/strict";
import test from "node:test";

import { awardCompletedChapter, chapterProgress, totalChapterCoins } from "../app/lib/chapter-rewards.ts";

test("awards exactly 23 coins together when the last initial is completed", () => {
  const initials = "b p m f d t n l g k h j q x zh ch sh r z c s y w".split(" ");
  let wallet = {};
  for (const item of initials.slice(0, -1)) {
    const result = awardCompletedChapter(wallet, "initials", initials, [item]);
    assert.equal(result.coins, 0);
    wallet = result.wallet;
  }
  assert.deepEqual(chapterProgress(wallet, "initials", initials), { complete: 22, total: 23 });
  const { wallet: settled, coins } = awardCompletedChapter(wallet, "initials", initials, ["w"]);
  assert.equal(coins, 23);
  assert.equal(totalChapterCoins(settled), 23);
});

test("reloading, revisiting or replaying a completed chapter never pays again", () => {
  const required = ["b", "p"];
  const { wallet } = awardCompletedChapter({}, "initials", required, required);
  const restored = JSON.parse(JSON.stringify(wallet));
  const replay = awardCompletedChapter(restored, "initials", required, ["p", "b", "p"]);
  assert.equal(replay.coins, 0);
  assert.equal(replay.wallet, restored);
  assert.equal(totalChapterCoins(restored), 2);
});

test("invalid and repeated events do not count, and chapters settle independently", () => {
  const started = awardCompletedChapter({}, "first", ["x", "y", "y"], ["x", "x", "wrong"]);
  assert.deepEqual(chapterProgress(started.wallet, "first", ["x", "y"]), { complete: 1, total: 2 });
  assert.equal(started.coins, 0);
  const next = awardCompletedChapter(started.wallet, "second", ["z"], ["z"]);
  assert.equal(next.coins, 1);
  assert.equal(totalChapterCoins(next.wallet), 1);
  assert.equal(awardCompletedChapter(next.wallet, "game", [], ["level-1"]).coins, 0);
});

test("an updated chapter can award the new item without paying again for old content", () => {
  const first = awardCompletedChapter({}, "initials", ["b"], ["b"]);
  const next = awardCompletedChapter(first.wallet, "initials", ["b", "p"], ["p"]);
  assert.equal(next.coins, 1);
  assert.equal(totalChapterCoins(next.wallet), 2);
});
