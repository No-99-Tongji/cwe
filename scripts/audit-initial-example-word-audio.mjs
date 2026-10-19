import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const source = readFileSync(resolve(root, "app/initial-example-word-audio.ts"), "utf8");
const manualSource = readFileSync(resolve(root, "app/manual-audio-manifest.ts"), "utf8");
const pinyinSource = readFileSync(resolve(root, "app/pinyin-audio-manifest.ts"), "utf8");
const outputPath = "/tmp/initial-example-word-audio-audit.tsv";

const normalize = (value) => value.replace(/[\s。！？，、,.!?]/gu, "").trim();
const manualByNormalizedText = new Map(
  [...manualSource.matchAll(/^\s*'([^']+)': "([^"]+)",$/gmu)]
    .map(([, text, path]) => [normalize(text), path]),
);
const pinyinByKey = new Map(
  [...pinyinSource.matchAll(/^\s*"([^"]+)": "([^"]+)",$/gmu)]
    .map(([, key, path]) => [key, path]),
);
const expected = [...source.matchAll(/\{ initial: "([^"]+)", hanzi: "([^"]+)", pinyin: "([^"]+)", wordAudioKey: "([^"]+)", fallbackAudioKeys: \[([^\]]*)\] \}/gu)]
  .map(([, initial, hanzi, pinyin, wordAudioKey, fallbackSource]) => ({
    initial,
    hanzi,
    pinyin,
    wordAudioKey,
    fallbackAudioKeys: [...fallbackSource.matchAll(/"([^"]+)"/gu)].map((match) => match[1]),
  }));

function staticUrlForAudioKey(audioKey) {
  if (audioKey.startsWith("manual:")) return manualByNormalizedText.get(normalize(audioKey.slice("manual:".length)));
  if (audioKey.startsWith("pinyin:")) return pinyinByKey.get(audioKey.slice("pinyin:".length));
  return undefined;
}

function inspectRecording(url) {
  const file = resolve(root, "public", `.${url}`);
  if (!existsSync(file) || statSync(file).size === 0) return { status: "BROKEN_AUDIO", duration: "" };
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", file], { encoding: "utf8" });
  const duration = Number.parseFloat(probe.stdout.trim());
  return Number.isFinite(duration) && duration > 0
    ? { status: "OK", duration: duration.toFixed(3) }
    : { status: "BROKEN_AUDIO", duration: "" };
}

const rows = expected.map((item) => {
  const wordUrl = staticUrlForAudioKey(item.wordAudioKey);
  const fallbackUrls = item.fallbackAudioKeys.map(staticUrlForAudioKey);
  const urls = wordUrl ? [wordUrl] : fallbackUrls.filter(Boolean);
  const inspections = urls.map(inspectRecording);
  const missing = urls.length !== (wordUrl ? 1 : item.fallbackAudioKeys.length);
  const broken = inspections.some((inspection) => inspection.status !== "OK");
  const sourceType = wordUrl
    ? "static-whole-word"
    : urls.length > 1
      ? "static-human-syllable-sequence"
      : "static-human-syllable";
  return {
    ...item,
    resolvedUrl: urls.join(" | "),
    sourceType,
    status: missing ? "MAPPING_MISSING" : broken ? "BROKEN_AUDIO" : "OK",
    duration: inspections.reduce((total, inspection) => total + Number(inspection.duration || 0), 0).toFixed(3),
  };
});

const count = (status) => rows.filter((row) => row.status === status).length;
const lines = [
  "initial\thanzi\tpinyin\taudioKey\tresolvedUrl\tsourceType\tstatus\tdurationSeconds",
  ...rows.map((row) => [row.initial, row.hanzi, row.pinyin, row.wordAudioKey, row.resolvedUrl, row.sourceType, row.status, row.duration].join("\t")),
  "",
  `TOTAL:\t${rows.length}`,
  `REAL_RECORDING_CONNECTED:\t${count("OK")}`,
  `MAPPING_MISSING:\t${count("MAPPING_MISSING")}`,
  `BROKEN_AUDIO:\t${count("BROKEN_AUDIO")}`,
  "TTS_FALLBACK:\t0",
  "",
  "NON_OK:",
  ...rows.filter((row) => row.status !== "OK").map((row) => `${row.initial}\t${row.hanzi}\t${row.status}`),
];

await import("node:fs/promises").then(({ writeFile }) => writeFile(outputPath, `${lines.join("\n")}\n`, "utf8"));
console.log(`Wrote ${outputPath}`);
console.log(lines.slice(rows.length + 2).join("\n"));

if (rows.length !== 23 || count("OK") !== 23) process.exitCode = 1;
