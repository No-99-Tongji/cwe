export type InitialExampleWordAudio = {
  initial: string;
  hanzi: string;
  pinyin: string;
  /** Preferred key for a full-word recording in the Audio Manager. */
  wordAudioKey: string;
  /** Verified static human-recording fallbacks, in playback order. */
  fallbackAudioKeys: readonly string[];
};

// Example-word audio is intentionally separate from the isolated-initial clips.
// Each entry first accepts a remote full-word recording, then resolves an existing
// static human recording. No lesson code should fall back to browser TTS here.
export const initialExampleWordAudio: readonly InitialExampleWordAudio[] = [
  { initial: "b", hanzi: "爸爸", pinyin: "bà ba", wordAudioKey: "manual:爸爸", fallbackAudioKeys: ["manual:爸爸"] },
  { initial: "p", hanzi: "跑步", pinyin: "pǎo bù", wordAudioKey: "manual:跑步", fallbackAudioKeys: ["manual:跑步"] },
  { initial: "m", hanzi: "妈妈", pinyin: "mā ma", wordAudioKey: "manual:妈妈", fallbackAudioKeys: ["manual:妈妈"] },
  { initial: "f", hanzi: "米饭", pinyin: "mǐ fàn", wordAudioKey: "manual:米饭", fallbackAudioKeys: ["pinyin:mi-3", "pinyin:fan-4"] },
  { initial: "d", hanzi: "弟弟", pinyin: "dì di", wordAudioKey: "manual:弟弟", fallbackAudioKeys: ["manual:弟弟"] },
  { initial: "t", hanzi: "她 / 他", pinyin: "tā", wordAudioKey: "manual:他", fallbackAudioKeys: ["pinyin:ta-1"] },
  { initial: "n", hanzi: "你好", pinyin: "nǐ hǎo", wordAudioKey: "manual:你好！", fallbackAudioKeys: ["manual:你好！"] },
  { initial: "l", hanzi: "累", pinyin: "lèi", wordAudioKey: "manual:累", fallbackAudioKeys: ["pinyin:lei-4"] },
  { initial: "g", hanzi: "哥哥", pinyin: "gē ge", wordAudioKey: "manual:哥哥", fallbackAudioKeys: ["manual:哥哥"] },
  { initial: "k", hanzi: "渴", pinyin: "kě", wordAudioKey: "manual:渴", fallbackAudioKeys: ["pinyin:ke-3"] },
  { initial: "h", hanzi: "好", pinyin: "hǎo", wordAudioKey: "manual:好", fallbackAudioKeys: ["pinyin:hao-3"] },
  { initial: "j", hanzi: "鸡", pinyin: "jī", wordAudioKey: "manual:鸡", fallbackAudioKeys: ["pinyin:ji-1"] },
  { initial: "q", hanzi: "七", pinyin: "qī", wordAudioKey: "manual:七", fallbackAudioKeys: ["manual:七"] },
  { initial: "x", hanzi: "谢谢", pinyin: "xiè xie", wordAudioKey: "manual:谢谢！", fallbackAudioKeys: ["manual:谢谢！"] },
  { initial: "zh", hanzi: "中国", pinyin: "zhōng guó", wordAudioKey: "manual:中国", fallbackAudioKeys: ["manual:中国"] },
  { initial: "ch", hanzi: "吃", pinyin: "chī", wordAudioKey: "manual:吃", fallbackAudioKeys: ["manual:吃"] },
  { initial: "sh", hanzi: "十", pinyin: "shí", wordAudioKey: "manual:十", fallbackAudioKeys: ["manual:十"] },
  { initial: "r", hanzi: "热", pinyin: "rè", wordAudioKey: "manual:热", fallbackAudioKeys: ["pinyin:re-4"] },
  { initial: "z", hanzi: "字", pinyin: "zì", wordAudioKey: "manual:字", fallbackAudioKeys: ["pinyin:zi-4"] },
  { initial: "c", hanzi: "菜", pinyin: "cài", wordAudioKey: "manual:菜", fallbackAudioKeys: ["pinyin:cai-4"] },
  { initial: "s", hanzi: "四", pinyin: "sì", wordAudioKey: "manual:四", fallbackAudioKeys: ["manual:四"] },
  { initial: "y", hanzi: "一", pinyin: "yī", wordAudioKey: "manual:一", fallbackAudioKeys: ["manual:一"] },
  { initial: "w", hanzi: "五", pinyin: "wǔ", wordAudioKey: "manual:五", fallbackAudioKeys: ["manual:五"] },
];

if (initialExampleWordAudio.length !== 23 || new Set(initialExampleWordAudio.map((item) => item.initial)).size !== 23) {
  throw new Error("Initial example audio map must cover all 23 initials.");
}

export const initialExampleWordAudioByInitial = Object.fromEntries(
  initialExampleWordAudio.map((item) => [item.initial, item]),
) as Readonly<Record<string, InitialExampleWordAudio>>;
