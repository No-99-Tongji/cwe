import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("pinyin phrases can wrap inside both ordinary and explicitly grouped twister rows", async () => {
  const css = await readFile(new URL("app/globals.css", root), "utf8");
  const phraseRule = css.match(/\.twister-reading-copy \.pinyin-phrase-group\s*\{([^}]+)\}/)?.[1] ?? "";
  const lineGrid = css.match(/\.twister-reading-copy p\.twister-pinyin-lines\s*\{([^}]+)\}/)?.[1] ?? "";

  assert.match(phraseRule, /max-width: 100%/);
  assert.match(phraseRule, /white-space: normal/);
  assert.match(lineGrid, /grid-template-columns: minmax\(0, 1fr\)/);
});

test("final overview rows can wrap between complete finals and scale to the card", async () => {
  const css = await readFile(new URL("app/globals.css", root), "utf8");
  const row = css.match(/\.final-category-card \.final-items-row\s*\{([^}]+)\}/)?.[1] ?? "";
  const tripleRow = css.match(/\.final-items-triple \.final-items-row\s*\{([^}]+)\}/)?.[1] ?? "";

  assert.match(row, /flex-wrap: wrap/);
  assert.match(row, /white-space: nowrap/);
  assert.match(tripleRow, /font-size:.*cqi/);
});
