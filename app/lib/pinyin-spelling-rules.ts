export type PinyinSpellingRuleId = "i-y" | "u-w" | "umlaut";

type PinyinSpellingExample = {
  input: string;
  output: string;
};

type PinyinSpellingQuiz = {
  id: string;
  input: string;
  options: readonly string[];
  correct: string;
};

type PinyinSpellingRule = {
  examples: readonly PinyinSpellingExample[];
  quizItems: readonly PinyinSpellingQuiz[];
};

// The lesson cards and their quick checks deliberately share this spelling
// source so a written form cannot be taught one way and assessed another way.
export const pinyinSpellingRules: Record<PinyinSpellingRuleId, PinyinSpellingRule> = {
  "i-y": {
    examples: [
      { input: "i", output: "yi" },
      { input: "ia", output: "ya" },
      { input: "ie", output: "ye" },
      { input: "iao", output: "yao" },
      { input: "iou", output: "you" },
      { input: "ian", output: "yan" },
      { input: "iang", output: "yang" },
      { input: "iong", output: "yong" },
    ],
    quizItems: [
      { id: "i-y-iao", input: "iao", options: ["yao", "yiao", "iao"], correct: "yao" },
      { id: "i-y-ie", input: "ie", options: ["ye", "yie", "ie"], correct: "ye" },
      { id: "i-y-iong", input: "iong", options: ["yong", "yiong", "iong"], correct: "yong" },
    ],
  },
  "u-w": {
    examples: [
      { input: "u", output: "wu" },
      { input: "ua", output: "wa" },
      { input: "uo", output: "wo" },
      { input: "uai", output: "wai" },
      { input: "uei", output: "wei" },
      { input: "uan", output: "wan" },
      { input: "uen", output: "wen" },
      { input: "uang", output: "wang" },
      { input: "ueng", output: "weng" },
    ],
    quizItems: [
      { id: "u-w-uei", input: "uei", options: ["wei", "wuei", "uei"], correct: "wei" },
      { id: "u-w-uo", input: "uo", options: ["wo", "wuo", "uo"], correct: "wo" },
      { id: "u-w-uan", input: "uan", options: ["wan", "wuan", "uan"], correct: "wan" },
    ],
  },
  umlaut: {
    examples: [
      { input: "ü", output: "yu" },
      { input: "jü", output: "ju" },
      { input: "qü", output: "qu" },
      { input: "xü", output: "xu" },
    ],
    quizItems: [
      { id: "umlaut-q", input: "q + ü", options: ["qu", "qü", "qyu"], correct: "qu" },
      { id: "umlaut-x", input: "x + ü", options: ["xu", "xü", "xyu"], correct: "xu" },
      { id: "umlaut-alone", input: "ü", options: ["yu", "yü", "ü"], correct: "yu" },
    ],
  },
};

export function isPinyinSpellingRuleId(value: string): value is PinyinSpellingRuleId {
  return value in pinyinSpellingRules;
}

export function formatPinyinSpellingExample({ input, output }: PinyinSpellingExample) {
  return `${input} → ${output}`;
}
