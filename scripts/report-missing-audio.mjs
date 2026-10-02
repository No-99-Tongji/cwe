import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const manifestSource = readFileSync(resolve(root, "app/pinyin-audio-manifest.ts"), "utf8");
const manifestJson = manifestSource.match(/=\s*\n(\{[\s\S]*\});\s*$/u)?.[1];
if (!manifestJson) throw new Error("Could not read pinyin audio manifest.");
const pinyinManifest = JSON.parse(manifestJson);

const required = {
  "我": ["wo-3"],
  "喜欢": ["xi-3", "huan"],
  "喝": ["he-1"],
  "咖啡": ["ka-1", "fei-1"],
  "朋友": ["peng-2", "you"],
  "爸爸": ["ba-4", "ba"],
  "妈妈": ["ma-1", "ma"],
  "苹果": ["ping-2", "guo-3"],
  "你好": ["ni-2", "hao-3"],
  "不对": ["bu-2", "dui-4"],
  "一天": ["yi-4", "tian-1"],
};

const report = Object.entries(required).map(([text, keys]) => {
  const missing = keys.filter((key) => !pinyinManifest[key]);
  return {
    text,
    status: missing.length ? "missing" : "available",
    audioKeys: keys,
    missing,
  };
});

writeFileSync(resolve(root, "public/audio/missing-audio-report.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(`Audio report: ${report.filter((entry) => entry.status === "available").length}/${report.length} available.`);
