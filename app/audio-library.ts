import { pinyinAudioManifest } from "./pinyin-audio-manifest";

export type AudioChunkType = "sentence" | "phrase" | "word" | "syllable" | "initial" | "final";

export type AudioChunk = {
  id: string;
  text: string;
  writtenPinyin: string;
  spokenPinyin: string;
  inputKey: string;
  audioSrc: string | null;
  type: AudioChunkType;
  tags: string[];
  duration: number | null;
  audioChunks?: string[];
};

export type ResolveAudioOptions = {
  writtenPinyin?: string;
  spokenPinyin?: string;
  audioChunks?: string[];
};

export type ResolvedAudio = {
  text: string;
  chunks: AudioChunk[];
  sources: string[];
  missing: string[];
};

const toneMarks: Record<string, string[]> = {
  a: ["ā", "á", "ǎ", "à"], e: ["ē", "é", "ě", "è"], i: ["ī", "í", "ǐ", "ì"],
  o: ["ō", "ó", "ǒ", "ò"], u: ["ū", "ú", "ǔ", "ù"], ü: ["ǖ", "ǘ", "ǚ", "ǜ"],
};

const initialText: Record<string, string> = {
  b: "玻", p: "坡", m: "摸", f: "佛", d: "得", t: "特", n: "讷", l: "勒",
  g: "哥", k: "科", h: "喝", j: "基", q: "欺", x: "希", zh: "知", ch: "吃",
  sh: "诗", r: "日", z: "资", c: "雌", s: "思", y: "衣", w: "乌",
};

function pinyinKey(value: string) {
  const normalized = value.trim().toLowerCase().normalize("NFC");
  const decomposed = normalized.normalize("NFD");
  const toneMark = decomposed.match(/[\u0304\u0301\u030c\u0300]/u)?.[0];
  const tone = toneMark ? ({ "\u0304": 1, "\u0301": 2, "\u030c": 3, "\u0300": 4 } as const)[toneMark as "\u0304" | "\u0301" | "\u030c" | "\u0300"] : undefined;
  const plain = decomposed.replace(/u\u0308/gu, "v").replace(/[\u0300-\u036f]/gu, "").replace(/[^a-zv]/gu, "");
  return { plain, tone };
}

function displayPinyin(plain: string, tone: number) {
  if (!tone || tone === 5) return plain.replace(/v/g, "ü");
  const vowelOrder = ["a", "e", "o"];
  const target = vowelOrder.map((vowel) => plain.indexOf(vowel)).find((index) => index >= 0)
    ?? (plain.includes("ou") ? plain.indexOf("o") : Math.max(plain.lastIndexOf("i"), plain.lastIndexOf("u"), plain.lastIndexOf("v")));
  if (target < 0) return plain;
  const vowel = plain[target] === "v" ? "ü" : plain[target];
  return `${plain.slice(0, target)}${toneMarks[vowel]?.[tone - 1] ?? vowel}${plain.slice(target + 1)}`.replace(/v/g, "ü");
}

function cleanText(value: string) {
  return value.replace(/[\s，。！？、,.!?;；:：'’“”"（）()]/gu, "").trim();
}

function pinyinTokens(value: string) {
  return value
    .normalize("NFC")
    .replace(/[，。！？、,.!?;；:：'’“”"（）()]/gu, " ")
    .split(/\s+/u)
    .map((token) => token.trim())
    .filter(Boolean);
}

function syllableChunkFromKey(key: string, source: string): AudioChunk {
  const match = key.match(/^(.*?)(?:-([1-4]))?$/u);
  const plain = match?.[1] ?? key;
  const tone = Number(match?.[2] ?? 5);
  return {
    id: `syllable:${key}`,
    text: displayPinyin(plain, tone),
    writtenPinyin: displayPinyin(plain, tone),
    spokenPinyin: displayPinyin(plain, tone),
    inputKey: tone === 5 ? `${plain}0` : `${plain}${tone}`,
    audioSrc: source,
    type: "syllable",
    tags: ["manual", "pinyin-v2"],
    duration: null,
  };
}

const syllableChunks = Object.entries(pinyinAudioManifest).map(([key, source]) => syllableChunkFromKey(key, source));
const initials = Object.keys(initialText).map((initial) => ({
  id: `initial:${initial}`,
  text: initial,
  writtenPinyin: initial,
  spokenPinyin: initialText[initial],
  inputKey: initial,
  audioSrc: `/audio/initials/${initial}.mp3`,
  type: "initial" as const,
  tags: ["manual", "initial"],
  duration: null,
}));

function lexicalChunk(text: string, writtenPinyin: string, spokenPinyin = writtenPinyin, type: AudioChunkType = "word", audioChunks?: string[]): AudioChunk {
  return {
    id: `${type}:${text}`,
    text,
    writtenPinyin,
    spokenPinyin,
    inputKey: pinyinTokens(spokenPinyin).map((token) => {
      const { plain, tone } = pinyinKey(token);
      return `${plain}${tone ?? 5}`;
    }).join(""),
    audioSrc: null,
    type,
    tags: ["manual", "lexical"],
    duration: null,
    audioChunks,
  };
}

// These entries keep written pinyin separate from the actual recorded pronunciation.
const lexicalChunks: AudioChunk[] = [
  lexicalChunk("我", "wǒ", "wǒ"),
  lexicalChunk("喜欢", "xǐhuan", "xǐ huan"),
  lexicalChunk("喝", "hē", "hē"),
  lexicalChunk("咖啡", "kāfēi", "kā fēi"),
  lexicalChunk("朋友", "péngyou", "péng you"),
  lexicalChunk("爸爸", "bàba", "bà ba"),
  lexicalChunk("妈妈", "māma", "mā ma"),
  lexicalChunk("苹果", "píngguǒ", "píng guǒ"),
  lexicalChunk("你好", "nǐ hǎo", "ní hǎo"),
  lexicalChunk("不对", "bù duì", "bú duì"),
  lexicalChunk("一天", "yī tiān", "yì tiān"),
  lexicalChunk("很忙", "hěn máng", "hén máng"),
  lexicalChunk("我喜欢喝咖啡。", "Wǒ xǐhuan hē kāfēi.", "wǒ xǐ huan hē kā fēi", "sentence", ["我", "喜欢", "喝", "咖啡"]),
  lexicalChunk("皮卡丘", "Píkǎqiū", "Píkǎqiū", "word"),
  lexicalChunk("马里奥", "Mǎlǐ'ào", "Mǎlǐ'ào", "word"),
  lexicalChunk("柯南", "Kē'nán", "Kē'nán", "word"),
  lexicalChunk("艾莎公主", "Àishā Gōngzhǔ", "Àishā Gōngzhǔ", "phrase"),
  lexicalChunk("迪士尼", "Díshìní", "Díshìní", "word"),
  lexicalChunk("哆啦A梦", "Duōlā A Mèng", "Duōlā A Mèng", "phrase"),
  lexicalChunk("哈利波特", "Hālì Bōtè", "Hālì Bōtè", "phrase"),
  lexicalChunk("朱迪尼克", "Zhūdí Níkè", "Zhūdí Níkè", "phrase"),
  lexicalChunk("米高梅", "Mǐgāoméi", "Mǐgāoméi", "word"),
  lexicalChunk("二十世纪福克斯", "Èrshí Shìjì Fúkèsī", "Èrshí Shìjì Fúkèsī", "phrase"),
  lexicalChunk("泰坦尼克号", "Tàitǎnníkèhào", "Tàitǎnníkèhào", "phrase"),
  lexicalChunk("侏罗纪公园", "Zhūluójì Gōngyuán", "Zhūluójì Gōngyuán", "phrase"),
];

const loanwordRecordings: Record<string, string> = {
  "皮卡丘": "/audio/loanwords/pikachu.mp3",
  "马里奥": "/audio/loanwords/mario.mp3",
  "柯南": "/audio/loanwords/conan-bgm.mp3",
  "艾莎公主": "/audio/loanwords/elsa-princess.mp3",
  "迪士尼": "/audio/loanwords/disney-intro.mp3",
  "哆啦A梦": "/audio/loanwords/doraemon.mp3",
  "哈利波特": "/audio/loanwords/harry-potter.mp3",
  "朱迪尼克": "/audio/loanwords/judy-nick.mp3",
  "米高梅": "/audio/loanwords/mgm-lion-intro.mp3",
  "二十世纪福克斯": "/audio/loanwords/fox-intro.mp3",
  "泰坦尼克号": "/audio/loanwords/titanic.mp3",
  "侏罗纪公园": "/audio/loanwords/jurassic-park.mp3",
};

const standaloneToneChunks: AudioChunk[] = [1, 2, 3, 4].map((tone) => ({
  id: `final:a-${tone}`,
  text: displayPinyin("a", tone),
  writtenPinyin: displayPinyin("a", tone),
  spokenPinyin: displayPinyin("a", tone),
  inputKey: `a${tone}`,
  audioSrc: `/audio/finals/a-${tone}.mp3`,
  type: "final" as const,
  tags: ["manual", "final"],
  duration: null,
}));

const recordedLexicalChunks = lexicalChunks.map((chunk) => ({
  ...chunk,
  audioSrc: loanwordRecordings[chunk.text] ?? chunk.audioSrc,
}));

export const audioChunkLibrary: AudioChunk[] = [...initials, ...syllableChunks, ...standaloneToneChunks, ...recordedLexicalChunks];
const chunksByText = new Map(recordedLexicalChunks.map((chunk) => [cleanText(chunk.text), chunk]));
const chunksByInput = new Map([...syllableChunks, ...standaloneToneChunks].map((chunk) => [chunk.inputKey, chunk]));
const initialsByText = new Map(initials.map((chunk) => [chunk.text, chunk]));

function chunkForPinyin(token: string) {
  const { plain, tone } = pinyinKey(token);
  if (!plain) return undefined;
  return chunksByInput.get(`${plain}${tone ?? 0}`) ?? chunksByInput.get(`${plain}0`);
}

export function resolveAudio(text: string, options: ResolveAudioOptions = {}): ResolvedAudio {
  const normalizedText = cleanText(text);
  const lexical = chunksByText.get(normalizedText);
  const requestedPinyin = options.spokenPinyin ?? lexical?.spokenPinyin ?? options.writtenPinyin;
  const namedChunks = options.audioChunks ?? lexical?.audioChunks;
  const chunks = namedChunks
    ? namedChunks.map((name) => chunksByText.get(cleanText(name))).filter((chunk): chunk is AudioChunk => Boolean(chunk))
    : lexical ? [lexical] : initialsByText.has(text.trim()) ? [initialsByText.get(text.trim())!] : pinyinTokens(requestedPinyin ?? text).map(chunkForPinyin).filter((chunk): chunk is AudioChunk => Boolean(chunk));

  const flattened = chunks.flatMap((chunk) => chunk.audioSrc ? [chunk] : pinyinTokens(chunk.spokenPinyin).map(chunkForPinyin).filter((item): item is AudioChunk => Boolean(item)));
  const missing = chunks.length
    ? chunks.filter((chunk) => !chunk.audioSrc && !pinyinTokens(chunk.spokenPinyin).every((token) => Boolean(chunkForPinyin(token)))).map((chunk) => chunk.text)
    : [text];
  return { text, chunks, sources: flattened.map((chunk) => chunk.audioSrc).filter((source): source is string => Boolean(source)), missing };
}

type AudioContextConstructor = typeof AudioContext;

class ChunkAudioManager {
  private context: AudioContext | null = null;
  private buffers = new Map<string, Promise<AudioBuffer>>();
  private active: AudioBufferSourceNode[] = [];

  private getContext() {
    if (typeof window === "undefined") return null;
    if (this.context) return this.context;
    const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
    this.context = AudioContextClass ? new AudioContextClass() : null;
    return this.context;
  }

  private load(source: string) {
    const existing = this.buffers.get(source);
    if (existing) return existing;
    const context = this.getContext();
    if (!context) return Promise.reject(new Error("AudioContext unavailable"));
    const request = fetch(source)
      .then((response) => {
        if (!response.ok) throw new Error(`Audio request failed: ${source}`);
        return response.arrayBuffer();
      })
      .then((buffer) => context.decodeAudioData(buffer));
    this.buffers.set(source, request);
    return request;
  }

  stop() {
    this.active.forEach((source) => source.stop());
    this.active = [];
  }

  async preloadSources(sources: string[]) {
    await Promise.allSettled(sources.map((source) => this.load(source)));
  }

  async preloadText(text: string, options?: ResolveAudioOptions) {
    const resolved = resolveAudio(text, options);
    await this.preloadSources(resolved.sources);
    return resolved;
  }

  async playSources(sources: string[]) {
    const context = this.getContext();
    if (!context || !sources.length) return false;
    this.stop();
    await context.resume().catch(() => undefined);
    try {
      const buffers = await Promise.all(sources.map((source) => this.load(source)));
      let cursor = context.currentTime + 0.025;
      this.active = buffers.map((buffer) => {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        source.start(cursor);
        cursor += buffer.duration + 0.035;
        source.addEventListener("ended", () => {
          this.active = this.active.filter((active) => active !== source);
        }, { once: true });
        return source;
      });
      return true;
    } catch {
      return false;
    }
  }

  async playText(text: string, options?: ResolveAudioOptions) {
    const resolved = resolveAudio(text, options);
    if (resolved.missing.length || !resolved.sources.length) {
      console.warn(`Missing audio chunk: ${resolved.missing.join(", ")}`);
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("chunk-audio-missing", { detail: resolved }));
      return { ...resolved, played: false };
    }
    const played = await this.playSources(resolved.sources);
    if (!played && typeof window !== "undefined") window.dispatchEvent(new CustomEvent("chunk-audio-missing", { detail: resolved }));
    return { ...resolved, played };
  }
}

export const chunkAudioManager = new ChunkAudioManager();

export const requiredAudioChecks = ["我", "喜欢", "喝", "咖啡", "朋友", "爸爸", "妈妈", "苹果", "你好", "不对", "一天"];

export function missingAudioReport() {
  return requiredAudioChecks.map((text) => {
    const resolved = resolveAudio(text);
    return { text, status: resolved.missing.length ? "missing" : "available", sources: resolved.sources, missing: resolved.missing };
  });
}
