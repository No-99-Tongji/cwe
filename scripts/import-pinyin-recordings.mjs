import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const sourceDir = resolve(process.argv[2] ?? "");
const outputDir = resolve(process.argv[3] ?? "public/audio/pinyin");

if (!sourceDir || !statSync(sourceDir).isDirectory()) {
  throw new Error("Usage: node scripts/import-pinyin-recordings.mjs <source-directory> [output-directory]");
}

const specialNames = new Map([
  ["东西方向", "dongxi-direction"],
  ["这个东西", "dongxi-object"],
]);

const toneMarks = new Map([
  ["\u0304", 1],
  ["\u0301", 2],
  ["\u030c", 3],
  ["\u0300", 4],
]);

function outputName(fileName) {
  const stem = basename(fileName, ".m4a").normalize("NFC");
  if (specialNames.has(stem)) return `${specialNames.get(stem)}.mp3`;

  const decomposed = stem.toLowerCase().normalize("NFD");
  const tone = [...decomposed].map((character) => toneMarks.get(character)).find(Boolean);
  const plain = decomposed
    .replace(/u\u0308/gu, "v")
    .replace(/[\u0300-\u036f]/gu, "")
    .replace(/[^a-zv]/gu, "");

  if (!plain) throw new Error(`Cannot normalize recording name: ${fileName}`);
  return `${plain}${tone ? `-${tone}` : ""}.mp3`;
}

function durationOf(filePath) {
  return Number(execFileSync("ffprobe", [
    "-v", "error",
    "-show_entries", "format=duration",
    "-of", "default=noprint_wrappers=1:nokey=1",
    filePath,
  ], { encoding: "utf8" }).trim());
}

function speechRange(filePath, duration) {
  const probe = spawnSync("ffmpeg", [
    "-hide_banner", "-loglevel", "info", "-i", filePath,
    "-af", "silencedetect=noise=-35dB:d=0.12",
    "-f", "null", "-",
  ], { encoding: "utf8" });
  const log = `${probe.stdout ?? ""}\n${probe.stderr ?? ""}`;
  const events = [...log.matchAll(/silence_(start|end):\s*([0-9.]+)/g)]
    .map((match) => ({ type: match[1], time: Number(match[2]) }))
    .sort((a, b) => a.time - b.time);

  const audible = [];
  let cursor = 0;
  for (const event of events) {
    if (event.type === "start" && event.time > cursor) audible.push([cursor, event.time]);
    if (event.type === "end") cursor = event.time;
  }
  if (cursor < duration) audible.push([cursor, duration]);

  const longest = audible
    .filter(([start, end]) => end - start >= 0.08)
    .sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0] ?? [0, duration];
  const start = Math.max(0, longest[0] - 0.08);
  const end = Math.min(duration, longest[1] + 0.12);
  return { start, length: Math.max(0.2, end - start) };
}

mkdirSync(outputDir, { recursive: true });
const sourceFiles = readdirSync(sourceDir)
  .filter((name) => name.toLowerCase().endsWith(".m4a"))
  .sort((a, b) => a.localeCompare(b));

const seen = new Set();
for (const sourceName of sourceFiles) {
  const targetName = outputName(sourceName);
  if (seen.has(targetName)) throw new Error(`Duplicate normalized name: ${targetName}`);
  seen.add(targetName);

  const sourcePath = join(sourceDir, sourceName);
  const targetPath = join(outputDir, targetName);
  const duration = durationOf(sourcePath);
  const range = speechRange(sourcePath, duration);
  const fadeOutStart = Math.max(0, range.length - 0.035).toFixed(3);

  execFileSync("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y",
    "-ss", range.start.toFixed(3),
    "-t", range.length.toFixed(3),
    "-i", sourcePath,
    "-af", [
      "highpass=f=65",
      "lowpass=f=12000",
      "afftdn=nr=8:nf=-40",
      "acompressor=threshold=-18dB:ratio=2:attack=10:release=120:makeup=2dB",
      "loudnorm=I=-18:TP=-2:LRA=7",
      "afade=t=in:st=0:d=0.015",
      `afade=t=out:st=${fadeOutStart}:d=0.035`,
    ].join(","),
    "-ar", "48000", "-ac", "1", "-b:a", "96k",
    targetPath,
  ]);
}

console.log(`Imported ${sourceFiles.length} recordings into ${outputDir}`);
