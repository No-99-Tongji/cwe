import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const pageUrl = new URL("../app/page.tsx", import.meta.url);

test("syllable table clicks select and play through the shared pinyin audio entry", async () => {
  const page = await readFile(pageUrl, "utf8");

  assert.match(
    page,
    /function focusSyllableInTable\(syllable: string\) \{\s*setFocusedSyllable\(syllable\);\s*playSyllableTableAudio\(syllable\);\s*\}/s,
  );
  assert.match(page, /onClick=\{\(\) => focusSyllableInTable\(syllable\)\}/);
  assert.match(page, /className="syllable-focus-listen" onClick=\{\(\) => playSyllableTableAudio\(focusedSyllable\)\}/);
});

test("missing pinyin recordings surface the selected syllable without falling back to another syllable", async () => {
  const page = await readFile(pageUrl, "utf8");

  assert.match(
    page,
    /function playSyllableTableAudio\(syllable: string\) \{\s*setAudioUnavailablePinyin\(""\);\s*if \(!playPinyinAudio\(syllable\)\) setAudioUnavailablePinyin\(syllable\);\s*\}/s,
  );
});
