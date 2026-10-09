import { NextResponse } from "next/server";
import { audioStorageConfig, requireAudioAdmin, safeAudioKey, safeFileName, signedAudioUrl, supabaseAudioRequest } from "../../../lib/audio-manager-server";

export const runtime = "edge";

const allowedExtensions = new Set(["mp3", "wav", "m4a", "webm"]);
const maxBytes = 20 * 1024 * 1024;

function denied() {
  return NextResponse.json({ error: "Administrator access is required." }, { status: 403 });
}

export async function GET(request: Request) {
  const user = await requireAudioAdmin();
  const config = audioStorageConfig();
  if (!user) return denied();
  if (!config) return NextResponse.json({ error: "Audio storage is not configured." }, { status: 503 });
  const audioKey = safeAudioKey(new URL(request.url).searchParams.get("audioKey"));
  if (!audioKey) return NextResponse.json({ versions: [] });
  const query = new URLSearchParams({ select: "id,audio_key,version,kind,storage_path,original_filename,created_at,created_by", audio_key: `eq.${audioKey}`, order: "version.desc" });
  const response = await supabaseAudioRequest(config, `/rest/v1/audio_asset_versions?${query}`);
  if (!response.ok) return NextResponse.json({ error: "Unable to read audio versions." }, { status: 502 });
  const rows = await response.json() as Array<Record<string, string | number>>;
  const versions = (await Promise.all(rows.map(async (row) => ({ ...row, remoteUrl: await signedAudioUrl(config, String(row.storage_path)) }))));
  return NextResponse.json({ versions });
}

export async function POST(request: Request) {
  const user = await requireAudioAdmin();
  const config = audioStorageConfig();
  if (!user) return denied();
  if (!config) return NextResponse.json({ error: "Audio storage is not configured." }, { status: 503 });
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = await request.json() as { action?: string; audioKey?: string; versionId?: string };
    if (body.action !== "restore" && body.action !== "clear") return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
    const audioKey = safeAudioKey(body.audioKey ?? null);
    if (!audioKey) return NextResponse.json({ error: "Invalid audio key." }, { status: 400 });
    const response = await supabaseAudioRequest(config, "/rest/v1/rpc/cwe_restore_audio_version", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ p_audio_key: audioKey, p_version_id: body.action === "restore" ? body.versionId ?? null : null, p_updated_by: user.email }),
    });
    if (!response.ok) return NextResponse.json({ error: "Unable to restore this version." }, { status: 502 });
    return NextResponse.json({ ok: true });
  }

  const form = await request.formData();
  const audioKey = safeAudioKey(form.get("audioKey"));
  const file = form.get("file");
  const category = typeof form.get("category") === "string" ? String(form.get("category")) : "syllable";
  const pinyin = typeof form.get("pinyin") === "string" ? String(form.get("pinyin")) : "";
  const originalStaticUrl = typeof form.get("originalStaticUrl") === "string" ? String(form.get("originalStaticUrl")) : "";
  const kind = form.get("kind") === "processed" ? "processed" : "raw";
  if (!audioKey || !(file instanceof File) || !originalStaticUrl.startsWith("/audio/")) return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
  const extension = file.name.toLowerCase().split(".").pop() ?? "";
  if (!allowedExtensions.has(extension) || file.size <= 0 || file.size > maxBytes || !file.type.startsWith("audio/")) return NextResponse.json({ error: "Use an MP3, WAV, M4A, or WebM audio file smaller than 20 MB." }, { status: 400 });
  const objectPath = `pinyin/${encodeURIComponent(audioKey)}/${crypto.randomUUID()}/${safeFileName(file.name)}`;
  const upload = await supabaseAudioRequest(config, `/storage/v1/object/${config.bucket}/${objectPath}`, {
    method: "POST",
    headers: { "Content-Type": file.type, "x-upsert": "false" },
    body: file,
  });
  if (!upload.ok) return NextResponse.json({ error: "The recording could not be stored. The current version is unchanged." }, { status: 502 });
  const activate = await supabaseAudioRequest(config, "/rest/v1/rpc/cwe_activate_audio_version", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ p_audio_key: audioKey, p_category: category, p_pinyin: pinyin, p_original_static_url: originalStaticUrl, p_storage_path: objectPath, p_kind: kind, p_original_filename: safeFileName(file.name), p_size_bytes: file.size, p_mime_type: file.type, p_updated_by: user.email }),
  });
  if (!activate.ok) return NextResponse.json({ error: "The recording was stored but could not be activated. The current version is unchanged." }, { status: 502 });
  const remoteUrl = await signedAudioUrl(config, objectPath);
  return NextResponse.json({ ok: true, remoteUrl });
}
