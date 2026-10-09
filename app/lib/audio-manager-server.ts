import { getChatGPTUser } from "../chatgpt-auth";

export type AudioCurrentRow = {
  audio_key: string;
  current_version_id: string | null;
  current_storage_path: string | null;
  updated_at: string | null;
};

type SupabaseConfig = { url: string; serviceKey: string; bucket: string };

function configuredAdminEmails() {
  return new Set((process.env.AUDIO_MANAGER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean));
}

export async function requireAudioAdmin() {
  const user = await getChatGPTUser();
  const admins = configuredAdminEmails();
  if (!user || !admins.has(user.email.toLowerCase())) return null;
  return user;
}

export function audioStorageConfig(): SupabaseConfig | null {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_AUDIO_BUCKET ?? "cwe-pinyin-audio";
  return url && serviceKey ? { url: url.replace(/\/$/u, ""), serviceKey, bucket } : null;
}

export async function supabaseAudioRequest(config: SupabaseConfig, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("apikey", config.serviceKey);
  headers.set("Authorization", `Bearer ${config.serviceKey}`);
  return fetch(`${config.url}${path}`, { ...init, headers });
}

export async function signedAudioUrl(config: SupabaseConfig, objectPath: string) {
  const response = await supabaseAudioRequest(config, `/storage/v1/object/sign/${config.bucket}/${objectPath}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 3600 }),
  });
  if (!response.ok) return null;
  const result = await response.json() as { signedURL?: string };
  return result.signedURL ? `${config.url}/storage/v1${result.signedURL}` : null;
}

export async function currentAudioRows(config: SupabaseConfig) {
  const response = await supabaseAudioRequest(config, "/rest/v1/audio_asset_current?select=audio_key,current_version_id,current_storage_path,updated_at&current_storage_path=not.is.null");
  if (!response.ok) return [] as AudioCurrentRow[];
  return response.json() as Promise<AudioCurrentRow[]>;
}

export function safeAudioKey(value: FormDataEntryValue | null) {
  const audioKey = typeof value === "string" ? value.trim() : "";
  return /^[a-z]+:[^/\\]{1,180}$/iu.test(audioKey) ? audioKey : null;
}

export function safeFileName(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/gu, "_").slice(-100) || "recording";
}
