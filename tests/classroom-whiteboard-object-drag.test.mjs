import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../app/ClassroomToolsOverlay.tsx", import.meta.url), "utf8");

test("inserting an independent pinyin card returns the board to object selection", () => {
  const addPinyin = source.match(/const addPinyin = \([\s\S]*?\n  \};\n  const activateTool/);
  assert.ok(addPinyin, "expected the pinyin insertion handler");
  assert.match(addPinyin[0], /setSelectedId\(object\.id\);\s*activateTool\("select"\);/);
});

test("the canvas pan tool remains separate from single-object movement", () => {
  const objectDown = source.match(/const objectDown = [\s\S]*?\n  \};\n  const textDoubleClick/);
  assert.ok(objectDown, "expected the board object pointer handler");
  assert.match(objectDown[0], /if \(tool === "pan"\) return;/);
  assert.match(objectDown[0], /objectId: id/);
});
