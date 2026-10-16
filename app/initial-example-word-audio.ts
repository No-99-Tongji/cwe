export type InitialExampleWordAudio = {
  initial: string;
  hanzi: string;
  pinyin: string;
};

// These are whole-word recordings for the example cards, not isolated initial sounds.
export const initialExampleWordAudio: readonly InitialExampleWordAudio[] = [
  { initial: "b", hanzi: "爸爸", pinyin: "bà ba" },
  { initial: "p", hanzi: "跑步", pinyin: "pǎo bù" },
  { initial: "m", hanzi: "妈妈", pinyin: "mā ma" },
  { initial: "f", hanzi: "米饭", pinyin: "mǐ fàn" },
  { initial: "d", hanzi: "弟弟", pinyin: "dì di" },
  { initial: "t", hanzi: "她 / 他", pinyin: "tā" },
  { initial: "n", hanzi: "你好", pinyin: "nǐ hǎo" },
  { initial: "l", hanzi: "累", pinyin: "lèi" },
  { initial: "g", hanzi: "哥哥", pinyin: "gē ge" },
  { initial: "k", hanzi: "渴", pinyin: "kě" },
  { initial: "h", hanzi: "好", pinyin: "hǎo" },
  { initial: "j", hanzi: "鸡", pinyin: "jī" },
  { initial: "q", hanzi: "七", pinyin: "qī" },
  { initial: "x", hanzi: "谢谢", pinyin: "xiè xie" },
  { initial: "zh", hanzi: "中国", pinyin: "zhōng guó" },
  { initial: "ch", hanzi: "吃", pinyin: "chī" },
  { initial: "sh", hanzi: "十", pinyin: "shí" },
  { initial: "r", hanzi: "热", pinyin: "rè" },
  { initial: "z", hanzi: "字", pinyin: "zì" },
  { initial: "c", hanzi: "菜", pinyin: "cài" },
  { initial: "s", hanzi: "四", pinyin: "sì" },
  { initial: "y", hanzi: "一", pinyin: "yī" },
  { initial: "w", hanzi: "五", pinyin: "wǔ" },
];

export const initialExampleWordAudioByInitial = Object.fromEntries(
  initialExampleWordAudio.map((item) => [item.initial, item]),
) as Readonly<Record<string, InitialExampleWordAudio>>;
