import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");

test("Pinyin Builder fits the main syllable to width without self-limiting its height", () => {
  const spellLab = source.match(/if \(lesson === "spellLab"\) \{[\s\S]*?\n    if \(lesson === "speak"\)/);

  assert.ok(spellLab, "expected the Pinyin Builder lesson");
  assert.match(
    spellLab[0],
    /<SafePinyinText text=\{combinedSyllable \|\| "—"\} maxFontSize=\{132\} minFontSize=\{22\} heightFit=\{false\} \/>/,
  );
});
