export type RemoteAudioOverride = {
  audioKey: string;
  remoteUrl: string;
  versionId?: string;
  updatedAt?: string;
};

let overrides = new Map<string, RemoteAudioOverride>();
const listeners = new Set<() => void>();

export function getPinyinAudioUrl(audioKey: string, fallbackUrl: string | undefined) {
  return overrides.get(audioKey)?.remoteUrl ?? fallbackUrl;
}

export function getPinyinAudioOverride(audioKey: string) {
  return overrides.get(audioKey);
}

export function subscribeToPinyinAudioOverrides(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function refreshPinyinAudioOverrides() {
  try {
    const response = await fetch("/api/audio/manifest", { cache: "no-store" });
    if (!response.ok) return;
    const payload = await response.json() as { overrides?: RemoteAudioOverride[] };
    overrides = new Map((payload.overrides ?? [])
      .filter((item) => item.audioKey && item.remoteUrl)
      .map((item) => [item.audioKey, item]));
    listeners.forEach((listener) => listener());
  } catch {
    // Static recordings remain available when the remote manifest is offline.
  }
}
