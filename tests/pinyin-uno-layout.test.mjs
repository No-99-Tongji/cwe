import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("Pinyin UNO keeps every locale on the shared adaptive card-face renderer", async () => {
  const page = await readFile(new URL("app/page.tsx", root), "utf8");
  const css = await readFile(new URL("app/globals.css", root), "utf8");

  for (const locale of ["zh", "en", "ko", "ja", "es", "fr"]) {
    assert.match(page, new RegExp(`${locale}: \\{[^\\n]*wild:`));
  }

  assert.match(page, /function PinyinUnoCardView/);
  assert.match(page, /<SafePinyinText text=\{card\.pinyin \?\? ""\} maxFontSize=\{42\} minFontSize=\{14\}/);
  assert.match(page, /className="uno-card-corner uno-card-tone-badge"/);
  assert.match(page, /<AutoFitText className="uno-card-face-text"[\s\S]*fitHeight>/);
  assert.match(page, /const wraps = allowWrap && widthFit/);
  assert.match(css, /\.custom-main-card \.uno-card-face,[\s\S]*?inset: 25% 24% 23%/);
  assert.match(css, /\.uno-card-tone-badge[\s\S]*?inline-size: clamp\(20px, 2\.2vw, 28px\)/);
  assert.match(css, /word-break: keep-all/);
  assert.match(css, /\.custom-main-card \.uno-hand,[\s\S]*?gap: clamp\(4px, 1vw, 10px\)/);
  assert.match(css, /\.custom-main-card \.uno-hand \.uno-card,[\s\S]*?margin-left: 0/);
});
