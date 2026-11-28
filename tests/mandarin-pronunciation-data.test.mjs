import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

async function loadDataModule() {
  const source = await readFile(new URL("../app/mandarin-pronunciation-data.ts", import.meta.url), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exportsTarget = {};
  new Function("exports", "module", output)(exportsTarget, { exports: exportsTarget });
  return exportsTarget;
}

test("Mandarin Pronunciation Challenge keeps the five stages and a separate g/k/h curriculum", async () => {
  const { mandarinGkhSteps, mandarinGkhWordGroups, mandarinTestStages } = await loadDataModule();
  assert.deepEqual(mandarinTestStages.map((stage) => stage.id), ["warmup", "words", "sentences", "story", "gkh"]);
  assert.deepEqual(mandarinTestStages.map((stage) => stage.items.length), [18, 16, 6, 6, 17]);
  assert.equal(mandarinTestStages.find((stage) => stage.id === "story").items.length, 6);
  assert.deepEqual(Object.values(mandarinGkhSteps).map((items) => items.length), [2, 12, 3]);
  assert.deepEqual(Object.values(mandarinGkhWordGroups).map((items) => items.length), [3, 3, 3, 3]);
  assert.equal(new Set(Object.values(mandarinGkhWordGroups).flat()).size, 12);
});

test("story pages preserve the required sandhi pinyin", async () => {
  const { mandarinTestStory } = await loadDataModule();
  const pinyin = mandarinTestStory.map((item) => item.pinyin).join("\n");
  for (const required of ["yì bǎ", "yì bēi", "bú jiàn le", "rěn bú zhù"]) {
    assert.ok(pinyin.includes(required), `expected story pinyin to include ${required}`);
  }
});

test("main-course reading items have NFC pinyin, translations, and English punctuation", async () => {
  const { mandarinTestStages } = await loadDataModule();
  const locales = ["en", "ko", "ja", "es", "fr"];
  for (const item of mandarinTestStages.filter((stage) => stage.id !== "gkh").flatMap((stage) => stage.items)) {
    assert.equal(item.pinyin, item.pinyin.normalize("NFC"), `${item.id} pinyin must be NFC`);
    for (const locale of locales) assert.ok(item.translation?.[locale], `${item.id} requires ${locale} translation`);
    if (item.kind === "sentence") {
      assert.doesNotMatch(item.pinyin, /[，、。！？：]/, `${item.id} must use English punctuation`);
      assert.match(item.pinyin, /^\p{Lu}/u, `${item.id} must start with a capitalized pinyin syllable`);
    }
  }
  const quoted = mandarinTestStages.find((stage) => stage.id === "sentences").items.find((item) => item.id === "sentence-6");
  assert.match(quoted.pinyin, /: “Qǐng jìn! Zhège/u, "quoted sentence must use English punctuation and start with a capital");
});
