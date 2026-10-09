#!/usr/bin/env node

import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";

const root = resolve(process.cwd());
const sourceRoot = resolve(root, "public/audio/pinyin-v2");
const workRoot = resolve(root, "work/audio-denoise");
const originalRoot = join(workRoot, "original");
const processedRoot = join(workRoot, "processed");
const reportPath = "/tmp/pinyin-denoise-report.tsv";
const allowedExtensions = new Set([".m4a", ".mp3", ".wav"]);

// Covers fricatives, aspiration, ü, complex finals, and all four tones without
// changing the live directory. Entries missing from a given catalog are skipped.
const sampleKeys = [
  "ba-1", "pa-1", "fa-1", "ha-1", "ji-1", "qi-1", "xi-1", "zha-1", "cha-1", "sha-1",
  "sa-1", "yu-1", "ma-1", "ma-2", "ma-3", "ma-4", "qiong-3", "xiao-3", "zhuang-4", "yun-2",
];

const args = new Set(process.argv.slice(2));
const sampleOnly = args.has("--sample");
const all = args.has("--all");
const promote = args.has("--promote");
const confirmed = args.has("--confirm-promote");

if ((sampleOnly && all) || (!sampleOnly && !all)) {
  throw new Error("Usage: node scripts/denoise-pinyin-audio.mjs --sample | --all [--promote --confirm-promote]");
}
if (promote && (!all || !confirmed)) {
  throw new Error("Promotion requires --all --promote --confirm-promote.");
}
if (!existsSync(sourceRoot)) throw new Error(`Missing audio directory: ${sourceRoot}`);

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".")) return [];
    const path = join(directory, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

function readPinyinManifest() {
  const content = readFileSync(join(root, "app/pinyin-audio-manifest.ts"), "utf8");
  return new Map([...content.matchAll(/^\s*"([^"]+)":\s*"\/audio\/pinyin-v2\/([^"]+)"/gmu)]
    .map(([, key, fileName]) => [key, fileName]));
}

function durationOf(path) {
  return Number(execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", path,
  ], { encoding: "utf8" }).trim());
}

function peakOf(path) {
  const result = spawnSync("ffmpeg", ["-hide_banner", "-i", path, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" });
  const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
  const match = output.match(/max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/u);
  return match ? Number(match[1]) : null;
}

function codecArgs(extension) {
  if (extension === ".m4a") return ["-c:a", "aac", "-b:a", "96k"];
  if (extension === ".mp3") return ["-c:a", "libmp3lame", "-q:a", "4"];
  return ["-c:a", "pcm_s16le"];
}

function filterFor(path) {
  const peak = peakOf(path);
  // Do not compress speech. Very quiet files get at most 4 dB of gain; every
  // file is capped at -1.5 dBFS after the conservative high-pass + afftdn pass.
  const gentleGain = peak !== null && peak < -6 ? Math.min(4, -1.5 - peak) : 0;
  return [
    "highpass=f=70",
    "afftdn=nr=8:nf=-35:tn=1",
    ...(gentleGain > 0 ? [`volume=${gentleGain.toFixed(2)}dB`] : []),
    "alimiter=limit=-1.5dB:attack=5:release=50",
  ].join(",");
}

function formatNumber(value) {
  return Number.isFinite(value) ? value.toFixed(3) : "";
}

function copyOriginal(source) {
  const target = join(originalRoot, relative(sourceRoot, source));
  mkdirSync(dirname(target), { recursive: true });
  if (!existsSync(target)) cpSync(source, target, { errorOnExist: false });
}

function processFile(source) {
  const relativePath = relative(sourceRoot, source);
  const output = join(processedRoot, relativePath);
  const originalSize = statSync(source).size;
  const originalDuration = durationOf(source);
  try {
    copyOriginal(source);
    mkdirSync(dirname(output), { recursive: true });
    const extension = extname(source).toLowerCase();
    execFileSync("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-y", "-i", source,
      "-af", filterFor(source),
      ...codecArgs(extension), output,
    ]);
    const processedSize = statSync(output).size;
    const processedDuration = durationOf(output);
    if (processedSize <= 0 || !Number.isFinite(processedDuration) || processedDuration <= 0) throw new Error("processed output failed validation");
    // ffmpeg filtering should not change duration; 25 ms tolerates container rounding.
    if (Math.abs(processedDuration - originalDuration) > 0.025) throw new Error(`duration changed from ${originalDuration} to ${processedDuration}`);
    return [relativePath, originalSize, processedSize, formatNumber(originalDuration), formatNumber(processedDuration), "processed"];
  } catch (error) {
    rmSync(output, { force: true });
    return [relativePath, originalSize, "", formatNumber(originalDuration), "", `failed: ${error instanceof Error ? error.message.replace(/\t|\n/g, " ") : "unknown error"}`];
  }
}

function selectedFiles() {
  if (all) return walk(sourceRoot).filter((path) => {
    const extension = extname(path).toLowerCase();
    return allowedExtensions.has(extension) && statSync(path).size > 0 && !basename(path).includes("_denoise") && !basename(path).includes("_original");
  });
  const manifest = readPinyinManifest();
  return sampleKeys.flatMap((key) => {
    const fileName = manifest.get(key);
    const source = fileName ? join(sourceRoot, fileName) : "";
    return source && existsSync(source) && statSync(source).size > 0 ? [source] : [];
  });
}

const files = selectedFiles();
if (!files.length) throw new Error("No readable audio files matched the selected scope.");
mkdirSync(originalRoot, { recursive: true });
mkdirSync(processedRoot, { recursive: true });
const rows = files.map(processFile);
const processed = rows.filter((row) => row[5] === "processed").length;
const failed = rows.length - processed;
const header = "file\toriginal_size\tprocessed_size\toriginal_duration\tprocessed_duration\tstatus";
writeFileSync(reportPath, `${header}\n${rows.map((row) => row.join("\t")).join("\n")}\nTOTAL:\t${rows.length}\nPROCESSED:\t${processed}\nFAILED:\t${failed}\nSKIPPED:\t0\n`);

if (promote) {
  if (failed > 0) throw new Error(`Refusing to promote: ${failed} files failed. See ${reportPath}`);
  const backupRoot = resolve(root, "public/audio/pinyin-v2-original-backup");
  if (existsSync(backupRoot)) throw new Error(`Refusing to overwrite existing backup: ${backupRoot}`);
  renameSync(sourceRoot, backupRoot);
  renameSync(processedRoot, sourceRoot);
  console.log(`Promoted ${processed} files. Original directory retained at ${backupRoot}`);
} else {
  console.log(`Processed ${processed}/${files.length} files into ${processedRoot}`);
}
console.log(`Report: ${reportPath}`);
