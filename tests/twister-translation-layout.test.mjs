import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("the long English tongue-twister translation follows the Chinese reading groups", async () => {
  const [page, css] = await Promise.all([
    readFile(new URL("app/page.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
  ]);

  assert.match(page, /id: 10,[\s\S]*?translationLines: \{[\s\S]*?en: \[[\s\S]*?In Seventh Alley there is a lacquerer; in West Alley there is a tinsmith\./);
  assert.match(page, /twister-translation--aligned-lines/);
  assert.match(css, /\.custom-main-card \.twister-translation--aligned-lines[\s\S]*?max-width: min\(100%, 880px\)/);
  assert.match(css, /\.custom-main-card \.twister-translation--aligned-lines[\s\S]*?font-size: clamp\(13px, \.95vw, 15px\)/);
});
