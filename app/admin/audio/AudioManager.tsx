"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { pinyinAudioCatalog, type AudioCatalogItem, type AudioCategory } from "../../audio-catalog";

type Override = { audioKey: string; remoteUrl: string; versionId?: string; updatedAt?: string };
type Version = { id: string; version: number; kind: "raw" | "processed"; original_filename: string; created_at: string; remoteUrl: string | null };

const categories: Array<{ id: AudioCategory; label: string }> = [
  { id: "all", label: "全部" }, { id: "initial", label: "声母" }, { id: "final", label: "韵母" },
  { id: "recognition", label: "整体认读" }, { id: "neutral", label: "轻声" }, { id: "sandhi", label: "变调" },
  { id: "word", label: "词语" }, { id: "sentence", label: "句子" }, { id: "syllable", label: "音节" },
];

function play(url: string | null | undefined) {
  if (!url) return;
  const audio = new Audio(url);
  void audio.play().catch(() => undefined);
}

async function validateAudio(file: File) {
  if (file.size <= 0 || file.size > 20 * 1024 * 1024 || !/^audio\//u.test(file.type)) throw new Error("请选择小于 20 MB 的 MP3、WAV、M4A 或 WebM 音频。");
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData((await file.arrayBuffer()).slice(0));
    if (!decoded.duration || !Number.isFinite(decoded.duration)) throw new Error("录音没有有效时长。");
  } finally {
    await context.close();
  }
}

export default function AudioManager({ adminEmail }: { adminEmail: string }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<AudioCategory>("all");
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [selected, setSelected] = useState<AudioCatalogItem | null>(null);
  const [candidate, setCandidate] = useState<File | null>(null);
  const [candidateUrl, setCandidateUrl] = useState<string | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function refreshManifest() {
    const response = await fetch("/api/audio/manifest", { cache: "no-store" });
    const payload = await response.json() as { overrides?: Override[] };
    setOverrides(Object.fromEntries((payload.overrides ?? []).map((item) => [item.audioKey, item])));
  }

  useEffect(() => { void refreshManifest(); }, []);
  useEffect(() => () => { if (candidateUrl) URL.revokeObjectURL(candidateUrl); }, [candidateUrl]);

  const visibleItems = useMemo(() => pinyinAudioCatalog.filter((item) => {
    const text = `${item.label} ${item.inputLabel} ${item.audioKey}`.toLowerCase();
    return (category === "all" || item.category === category) && text.includes(query.trim().toLowerCase());
  }), [category, query]);
  const currentUrl = selected ? overrides[selected.audioKey]?.remoteUrl ?? selected.staticUrl : null;

  async function loadVersions(item: AudioCatalogItem) {
    setVersions([]);
    const response = await fetch(`/api/admin/audio?audioKey=${encodeURIComponent(item.audioKey)}`, { cache: "no-store" });
    if (!response.ok) return;
    const payload = await response.json() as { versions?: Version[] };
    setVersions(payload.versions ?? []);
  }

  function openItem(item: AudioCatalogItem) {
    setSelected(item); setCandidate(null); setCandidateUrl(null); setMessage(""); void loadVersions(item);
  }

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      await validateAudio(file);
      if (candidateUrl) URL.revokeObjectURL(candidateUrl);
      setCandidate(file); setCandidateUrl(URL.createObjectURL(file)); setMessage("新录音可试听，保存前不会影响学生端。");
    } catch (error) { setMessage(error instanceof Error ? error.message : "无法读取录音。"); }
    event.target.value = "";
  }

  async function saveCandidate(item = selected, file = candidate) {
    if (!item || !file) return;
    setBusy(true); setMessage("正在保存新版本…");
    const form = new FormData();
    form.set("audioKey", item.audioKey); form.set("category", item.category); form.set("pinyin", item.label); form.set("originalStaticUrl", item.staticUrl); form.set("kind", "raw"); form.set("file", file);
    const response = await fetch("/api/admin/audio", { method: "POST", body: form });
    const payload = await response.json().catch(() => ({})) as { error?: string };
    if (!response.ok) { setMessage(payload.error ?? "保存失败，学生端仍在使用当前版本。"); setBusy(false); return; }
    await refreshManifest();
    if (item.audioKey === selected?.audioKey) { await loadVersions(item); setCandidate(null); setCandidateUrl(null); }
    setMessage("✓ 已更新。学生刷新页面后会使用最新录音。"); setBusy(false);
  }

  async function restore(versionId?: string) {
    if (!selected) return;
    setBusy(true);
    const response = await fetch("/api/admin/audio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: versionId ? "restore" : "clear", audioKey: selected.audioKey, versionId }) });
    setMessage(response.ok ? "✓ 已恢复，当前页面将使用最新版本。" : "恢复失败，当前版本未改变。");
    if (response.ok) { await refreshManifest(); await loadVersions(selected); }
    setBusy(false);
  }

  return <main className="audio-manager-page">
    <header className="audio-manager-header"><div><p>CWE · 管理员</p><h1>音频管理 <span>Audio Manager</span></h1><small>{adminEmail}</small></div><a href="/">返回学习网站</a></header>
    <section className="audio-manager-controls"><label>搜索<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ma / mǎ / 声母 / 韵母" /></label><div className="audio-manager-categories">{categories.map((item) => <button key={item.id} className={category === item.id ? "active" : ""} onClick={() => setCategory(item.id)}>{item.label}</button>)}</div></section>
    <p className="audio-manager-note">上传内容只保存原始版本。静态拼音库统一由离线轻度降噪脚本处理，学生播放时不会运行降噪。</p>
    {message && <p className="audio-manager-message" role="status">{message}</p>}
    <section className="audio-manager-list">{visibleItems.map((item) => <article key={item.audioKey} className={selected?.audioKey === item.audioKey ? "selected" : ""}><button className="audio-manager-item" onClick={() => openItem(item)}><strong>{item.label}</strong><small>{item.inputLabel}</small><em>{overrides[item.audioKey] ? "线上版本" : "默认录音"}</em></button><button aria-label={`播放 ${item.label}`} onClick={() => play(overrides[item.audioKey]?.remoteUrl ?? item.staticUrl)}>▶</button></article>)}</section>
    {selected && <aside className="audio-manager-drawer"><button className="audio-manager-close" onClick={() => setSelected(null)}>×</button><p>{selected.category}</p><h2>{selected.label}</h2><small>{selected.inputLabel}</small><div className="audio-manager-ab"><button onClick={() => play(selected.staticUrl)}>▶ 查看原音</button><button onClick={() => play(currentUrl)}>▶ 当前录音</button>{candidateUrl && <button onClick={() => play(candidateUrl)}>▶ 新录音</button>}</div><input ref={fileInput} className="visually-hidden" type="file" accept="audio/mpeg,audio/wav,audio/x-m4a,audio/mp4,audio/webm" onChange={(event) => void chooseFile(event)} /><div className="audio-manager-actions"><button onClick={() => fileInput.current?.click()}>更换录音</button><button disabled={!candidate || busy} onClick={() => void saveCandidate()}>保存新录音</button></div><div className="audio-manager-restore"><button disabled={busy || !overrides[selected.audioKey]} onClick={() => void restore()}>恢复原音</button><button disabled={busy || versions.length < 2} onClick={() => void restore(versions.find((version) => version.id !== overrides[selected.audioKey]?.versionId)?.id)}>恢复上一版</button></div>{versions.length > 0 && <ol className="audio-manager-history">{versions.map((version) => <li key={version.id}><span>v{version.version} · {version.kind === "processed" ? "处理后" : "原始上传"}</span><button onClick={() => play(version.remoteUrl)}>▶</button><button disabled={busy || version.id === overrides[selected.audioKey]?.versionId} onClick={() => void restore(version.id)}>采用</button></li>)}</ol>}</aside>}
  </main>;
}
