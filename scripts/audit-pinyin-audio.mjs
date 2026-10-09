import { appendFileSync, lstatSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { spawn } from "node:child_process";

const verifyOnly = process.env.AUDIO_AUDIT_VERIFY_ONLY === "1";
const sourceRoot = join(process.cwd(), process.env.AUDIO_AUDIT_SOURCE ?? "public/audio/pinyin-v2");
const recoveredRoot = join(process.cwd(), "public/audio/pinyin-v2-recovered");
const reportPath = process.env.AUDIO_AUDIT_REPORT ?? "/tmp/pinyin-audio-audit.tsv";
const timeoutMs = 5_000;

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

function run(command, args, timeout = timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: "ignore" });
    const timer = setTimeout(() => child.kill("SIGKILL"), timeout);
    child.once("error", (error) => {
      clearTimeout(timer);
      resolve({ status: "error", error });
    });
    child.once("exit", (code, signal) => {
      clearTimeout(timer);
      resolve(signal === "SIGKILL" ? { status: "timeout" } : { status: code === 0 ? "ok" : "error" });
    });
  });
}

function auditMetadata(path) {
  try {
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) return { status: "BROKEN_SYMLINK", size: stat.size };
    if (!stat.isFile()) return { status: "READ_ERROR", size: stat.size };
    if (stat.size === 0) return { status: "ZERO_BYTE", size: 0 };
    return { status: "READY", size: stat.size };
  } catch {
    return { status: "READ_ERROR", size: 0 };
  }
}

if (!verifyOnly) {
  rmSync(recoveredRoot, { recursive: true, force: true });
  mkdirSync(recoveredRoot, { recursive: true });
}
appendFileSync(reportPath, "path\tsize\tstatus\n");

let recovered = 0;
const bad = [];
for (const sourcePath of walk(sourceRoot)) {
  const path = relative(sourceRoot, sourcePath);
  const metadata = auditMetadata(sourcePath);
  let status = metadata.status;

  if (status === "READY") {
    const read = await run("/bin/cat", [sourcePath]);
    status = read.status === "timeout" ? "READ_TIMEOUT" : read.status === "ok" ? "GOOD" : "READ_ERROR";
  }

  if (status === "GOOD" && !verifyOnly) {
    const destinationPath = join(recoveredRoot, path);
    mkdirSync(dirname(destinationPath), { recursive: true });
    const copy = await run("/bin/cp", [sourcePath, destinationPath]);
    if (copy.status === "ok") {
      recovered += 1;
    } else {
      status = copy.status === "timeout" ? "READ_TIMEOUT" : "READ_ERROR";
    }
  }

  if (status === "GOOD" && verifyOnly) recovered += 1;
  if (status !== "GOOD") bad.push(path);
  appendFileSync(reportPath, `${path}\t${metadata.size}\t${status}\n`);
}

console.log(`AUDIO_AUDIT_REPORT=${reportPath}`);
console.log(`RECOVERED_AUDIO_COUNT=${recovered}`);
console.log(`BAD_AUDIO_COUNT=${bad.length}`);
for (const path of bad) console.log(`BAD_AUDIO=${path}`);
