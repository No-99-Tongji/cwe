import assert from "node:assert/strict";
import test from "node:test";
import { addToneMark } from "../app/lib/pinyin-tone.js";

test("uses precomposed Unicode tone marks for u umlaut finals", () => {
  assert.deepEqual([1, 2, 3, 4].map((tone) => addToneMark("ü", tone)), ["ǖ", "ǘ", "ǚ", "ǜ"]);
  assert.deepEqual([1, 2, 3, 4].map((tone) => addToneMark("ün", tone)), ["ǖn", "ǘn", "ǚn", "ǜn"]);
  assert.deepEqual([1, 2, 3, 4].map((tone) => addToneMark("üe", tone)), ["üē", "üé", "üě", "üè"]);
  assert.equal(addToneMark("ün", 4), addToneMark("ün", 4).normalize("NFC"));
});

test("follows the shared pinyin tone placement rules", () => {
  assert.deepEqual([1, 2, 3, 4].map((tone) => addToneMark("a", tone)), ["ā", "á", "ǎ", "à"]);
  assert.deepEqual([1, 2, 3, 4].map((tone) => addToneMark("o", tone)), ["ō", "ó", "ǒ", "ò"]);
  assert.deepEqual([1, 2, 3, 4].map((tone) => addToneMark("e", tone)), ["ē", "é", "ě", "è"]);
  assert.deepEqual([1, 2, 3, 4].map((tone) => addToneMark("i", tone)), ["ī", "í", "ǐ", "ì"]);
  assert.deepEqual([1, 2, 3, 4].map((tone) => addToneMark("u", tone)), ["ū", "ú", "ǔ", "ù"]);
  assert.equal(addToneMark("iu", 1), "iū");
  assert.equal(addToneMark("ui", 1), "uī");
  assert.equal(addToneMark("vn", 2), "ǘn");
});
