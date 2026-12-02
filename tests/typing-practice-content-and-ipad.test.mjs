import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const pageUrl = new URL("../app/page.tsx", import.meta.url);
const stylesUrl = new URL("../app/globals.css", import.meta.url);

test("apple typing prompt uses the second tone for ping", async () => {
  const page = await readFile(pageUrl, "utf8");
  const appleExercise = page.split("\n").find((line) => line.includes('typingExercise("word-apple"')) ?? "";

  assert.match(appleExercise, /\{ hanzi: "苹", base: "ping", tone: 2 \}/);
});

test("tablet typing sentence groups wrap inside the available response panel", async () => {
  const styles = await readFile(stylesUrl, "utf8");

  assert.match(
    styles,
    /@media \(min-width: 761px\) and \(max-width: 1280px\)[\s\S]*?\.custom-main-card \.typing-syllable-group \{[\s\S]*?flex: 1 1 100%;[\s\S]*?flex-wrap: wrap;/,
  );
});
