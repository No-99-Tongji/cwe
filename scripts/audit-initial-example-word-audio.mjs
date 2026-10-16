import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const expectedSource = readFileSync(resolve(root, "app/initial-example-word-audio.ts"), "utf8");
const manualSource = readFileSync(resolve(root, "app/manual-audio-manifest.ts"), "utf8");
const outputPath = "/tmp/initial-example-word-audio-audit.tsv";

const normalize = (value) => value.replace(/[\s。！？，、,.!?]/gu, "").trim();
const expected = [...expectedSource.matchAll(/\{ initial: "([^"]+)", hanzi: "([^"]+)", pinyin: "([^"]+)" \}/gu)]
  .map(([, initial, hanzi, pinyin]) => ({ initial, hanzi, pinyin }));
const manualByNormalizedText = new Map(
  [...manualSource.matchAll(/^\s*'([^']+)': "([^"]+)",$/gmu)]
    .map(([, text, path]) => [normalize(text), { text, path }]),
);

function inspectRecording(url) {
  const file = resolve(root, "public", `.${url}`);
  if (!existsSync(file) || statSync(file).size === 0) return { status: "BROKEN_URL", duration: "" };
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", file], { encoding: "utf8" });
  const duration = Number.parseFloat(probe.stdout.trim());
  return Number.isFinite(duration) && duration > 0
    ? { status: "OK", duration: duration.toFixed(3) }
    : { status: "BROKEN_URL", duration: "" };
}

const rows = expected.map((item) => {
  const recording = manualByNormalizedText.get(normalize(item.hanzi));
  if (!recording) {
    return { ...item, audioKey: `manual:${item.hanzi}`, resolvedUrl: "", sourceType: "missing", status: "MISSING", duration: "" };
  }
  const inspected = inspectRecording(recording.path);
  return {
    ...item,
    audioKey: `manual:${recording.text}`,
    resolvedUrl: recording.path,
    sourceType: "static-recording",
    status: inspected.status,
    duration: inspected.duration,
  };
});

const counts = Object.fromEntries(["OK", "MISSING", "TTS_ONLY", "BROKEN_URL"].map((status) => [status, rows.filter((row) => row.status === status).length]));
const lines = [
  "initial\thanzi\tpinyin\taudioKey\tresolvedUrl\tsourceType\tstatus\tdurationSeconds",
  ...rows.map((row) => [row.initial, row.hanzi, row.pinyin, row.audioKey, row.resolvedUrl, row.sourceType, row.status, row.duration].join("\t")),
  "",
  `TOTAL_INITIALS:\t${rows.length}`,
  `OK:\t${counts.OK}`,
  `MISSING:\t${counts.MISSING}`,
  `TTS_ONLY:\t${counts.TTS_ONLY}`,
  `BROKEN_URL:\t${counts.BROKEN_URL}`,
  "",
  "NON_OK:",
  ...rows.filter((row) => row.status !== "OK").map((row) => `${row.initial}\t${row.hanzi}\t${row.status}`),
];

await import("node:fs/promises").then(({ writeFile }) => writeFile(outputPath, `${lines.join("\n")}\n`, "utf8"));
console.log(`Wrote ${outputPath}`);
console.log(lines.slice(rows.length + 2).join("\n"));
