import { addToneMark } from "./lib/pinyin-tone";
import { manualAudioByText } from "./manual-audio-manifest";
import { pinyinAudioManifest } from "./pinyin-audio-manifest";

export type AudioCategory = "all" | "initial" | "final" | "recognition" | "neutral" | "sandhi" | "word" | "sentence" | "syllable";

export type AudioCatalogItem = {
  audioKey: string;
  category: Exclude<AudioCategory, "all">;
  label: string;
  inputLabel: string;
  staticUrl: string;
};

const initials = new Set(["b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x", "zh", "ch", "sh", "r", "z", "c", "s", "y", "w"]);
const finals = new Set(["a", "o", "e", "i", "u", "v", "ai", "ei", "ui", "ao", "ou", "iu", "ie", "ve", "er", "an", "en", "in", "un", "vn", "ang", "eng", "ing", "ong"]);
const recognition = new Set(["zhi", "chi", "shi", "ri", "zi", "ci", "si", "yi", "wu", "yu", "ye", "yue", "yuan", "yin", "yun", "ying"]);

function pinyinLabel(key: string) {
  const match = key.match(/^(.*)-(\d)$/u);
  const plain = (match?.[1] ?? key).replace(/v/gu, "ü");
  return match ? addToneMark(plain, Number(match[2]) as 1 | 2 | 3 | 4) : plain;
}

function categoryForPinyin(key: string): Exclude<AudioCategory, "all"> {
  const plain = key.replace(/-\d$/u, "");
  if (finals.has(plain)) return "final";
  if (recognition.has(plain)) return "recognition";
  return "syllable";
}

function categoryForManual(text: string): Exclude<AudioCategory, "all"> {
  if (/[。！？!?]/u.test(text)) return "sentence";
  if (/[不一]/u.test(text) && text.length > 1) return "sandhi";
  if (/[儿了的吗呢吧]/u.test(text)) return "neutral";
  return "word";
}

export const pinyinAudioCatalog: AudioCatalogItem[] = [
  ...[...initials].map((initial) => ({
    audioKey: `initial:${initial}`,
    category: "initial" as const,
    label: initial,
    inputLabel: initial,
    staticUrl: `/audio/initials-v2/${initial}.m4a`,
  })),
  ...Object.entries(pinyinAudioManifest).map(([key, staticUrl]) => ({
    audioKey: `pinyin:${key}`,
    category: categoryForPinyin(key),
    label: pinyinLabel(key),
    inputLabel: key,
    staticUrl,
  })),
  ...Object.entries(manualAudioByText).map(([text, staticUrl]) => ({
    audioKey: `manual:${text}`,
    category: categoryForManual(text),
    label: text,
    inputLabel: text,
    staticUrl,
  })),
].sort((left, right) => left.label.localeCompare(right.label, "zh-Hans-CN"));
