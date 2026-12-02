import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const pageUrl = new URL("../app/page.tsx", import.meta.url);

test("typing start button invokes its mode helper without a click event", async () => {
  const page = await readFile(pageUrl, "utf8");
  const startButton = page.match(/<button className="typing-start-button"[\s\S]*?<\/button>/)?.[0] ?? "";

  assert.match(startButton, /onClick=\{\(\) => startTypingPractice\(\)\}/);
  assert.doesNotMatch(startButton, /onClick=\{startTypingPractice\}/);
});
