import { NextResponse } from "next/server";
import { audioStorageConfig, currentAudioRows, signedAudioUrl } from "../../../lib/audio-manager-server";

export const runtime = "edge";

export async function GET() {
  const config = audioStorageConfig();
  if (!config) return NextResponse.json({ overrides: [] }, { headers: { "Cache-Control": "no-store" } });
  const rows = await currentAudioRows(config);
  const overrides = (await Promise.all(rows.map(async (row) => {
    const remoteUrl = row.current_storage_path ? await signedAudioUrl(config, row.current_storage_path) : null;
    return remoteUrl ? { audioKey: row.audio_key, remoteUrl, versionId: row.current_version_id ?? undefined, updatedAt: row.updated_at ?? undefined } : null;
  }))).filter(Boolean);
  return NextResponse.json({ overrides }, { headers: { "Cache-Control": "no-store" } });
}
