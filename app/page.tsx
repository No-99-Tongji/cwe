"use client";

import { useEffect, useMemo, useState } from "react";

type Language = "zh" | "ko" | "en";
type Section = "learn" | "practice" | "progress";
type LessonKind =
  | "knowIntro"
  | "toneIntro"
  | "initials"
  | "finals"
  | "overall"
  | "spellingSingle"
  | "spellingCompound"
  | "spellLab"
  | "syllableChart"
  | "rules";
type GridMode = "pinyin" | "number" | "mixed";
type GroupKey =
  | "know"
  | "read"
  | "readSound"
  | "spell"
  | "speak"
  | "rules"
  | "syllableTable"
  | "practiceWords"
  | "practiceSentence"
  | "dialogue";
type PronunciationMode = "ko" | "en" | null;
type FinalCategoryKey = "simple" | "compound" | "special" | "nasal";
type KnowPart = "initial" | "final" | "tone";
type InitialExample = {
  pinyin: string;
  word: string;
  meaning: Record<Language, string>;
  image?: string;
};

const SUPABASE_URL = "https://afqefjnmkhscmenuqvqb.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_ZGSigYCZdMwpD0wqTm70kQ_5U7hP9sW";

const copy = {
  zh: {
    appName: "汉语拼音在线学习",
    brand: "Chinese PINYIN with ease",
    learn: "拼音学习",
    practice: "拼音练习",
    progress: "总体学习进度",
    signIn: "登录",
    signOut: "退出",
    learnedLabel: "已学习 / 总数量",
    speak: "播放发音",
    learned: "标记已学",
    completed: "已学",
    initials: "声母",
    finals: "韵母",
    overall: "整体认读",
    spellingSingle: "单韵母",
    spellingCompound: "复韵母",
    rules: "拼音规则",
    knowIntro: "拼音构成",
    toneIntro: "声调!!!",
    chineseSyllables: "汉语音节",
    toneMatter: "Tones matter!",
    helloMeaning: "打招呼用语",
    tapHao: "点击“好”看看拼音怎么组成",
    pinyinParts: "拼音由三个部分组成",
    initialPart: "声母",
    finalPart: "韵母",
    tonePart: "声调",
    combineParts: "合起来",
    back: "返回",
    replay: "再看一次",
    pinyinWhole: "拼音",
    completePinyin: "声母 + 韵母 + 声调，合在一起才是完整的拼音。",
    spellLab: "拼读实验台",
    spellHint: "选择一个声母和一个韵母，合成音节，再练习四个声调。",
    chooseInitial: "选声母",
    chooseFinal: "选韵母",
    validSyllable: "可以拼读",
    invalidSyllable: "这个组合不成普通话音节",
    syllableTable: "拼音音节表",
    syllableAxis: "韵母 / 声母",
    finalCategories: "韵母",
    specialFinals: "特殊韵母",
    nasalFinals: "鼻韵母",
    spellingHint: "点击一个韵母，出现四个声调的拼音图卡和对应音频。",
    chooseFinalCategory: "请选择一个类别",
    account: "学习账号",
    email: "邮箱",
    password: "密码",
    createAccount: "注册",
    loginAction: "登录",
    localBoard: "本机榜",
    databaseReady: "Supabase 已配置，建表后可同步账号、进度和排行榜。",
    toneChallenge: "音译名声调挑战",
    numberChallenge: "数字挑战",
    typingGame: "拼音打字",
    listeningGame: "辨音练习",
    tongueTwister: "绕口令",
    conversation: "对话",
    checkAnswer: "检查答案",
    correct: "答对了",
    wrong: "再试一次",
    time: "用时",
    errors: "错误",
    accuracy: "正确率",
    gridSize: "方格",
    mode: "模式",
    guest: "游客模式",
  },
  ko: {
    appName: "중국어 병음 온라인 학습",
    brand: "Chinese PINYIN with ease",
    learn: "병음 학습",
    practice: "병음 연습",
    progress: "전체 학습 진도",
    signIn: "로그인",
    signOut: "로그아웃",
    learnedLabel: "학습 완료 / 전체",
    speak: "발음 듣기",
    learned: "학습 완료 표시",
    completed: "완료",
    initials: "성모",
    finals: "운모",
    overall: "전체 인식 음절",
    spellingSingle: "단운모",
    spellingCompound: "복운모",
    rules: "병음 규칙",
    knowIntro: "병음의 구성",
    toneIntro: "성조!!!",
    chineseSyllables: "중국어 음절",
    toneMatter: "Tones matter!",
    helloMeaning: "안녕하세요",
    tapHao: "“好”를 눌러 병음 구성을 살펴보세요",
    pinyinParts: "병음은 세 부분으로 이루어져요",
    initialPart: "성모",
    finalPart: "운모",
    tonePart: "성조",
    combineParts: "합치기",
    back: "돌아가기",
    replay: "다시 보기",
    pinyinWhole: "병음",
    completePinyin: "성모 + 운모 + 성조가 합쳐져야 완전한 병음이 됩니다.",
    spellLab: "병음 조합 연습",
    spellHint: "성모와 운모를 선택해 음절을 만들고 네 성조를 연습합니다.",
    chooseInitial: "성모 선택",
    chooseFinal: "운모 선택",
    validSyllable: "읽을 수 있는 음절",
    invalidSyllable: "표준 중국어 음절 조합이 아닙니다",
    syllableTable: "병음 음절표",
    syllableAxis: "운모 / 성모",
    finalCategories: "운모",
    specialFinals: "특수 운모",
    nasalFinals: "비운모",
    spellingHint: "운모를 클릭하면 네 성조의 병음 카드와 해당 음성이 표시됩니다.",
    chooseFinalCategory: "분류를 선택하세요",
    account: "학습 계정",
    email: "이메일",
    password: "비밀번호",
    createAccount: "가입",
    loginAction: "로그인",
    localBoard: "기기 내 순위",
    databaseReady: "Supabase가 연결되었습니다. 테이블 생성 후 계정, 진도, 순위를 동기화할 수 있습니다.",
    toneChallenge: "음역어 성조 챌린지",
    numberChallenge: "숫자 챌린지",
    typingGame: "병음 타이핑",
    listeningGame: "발음 구별",
    tongueTwister: "잰말놀이",
    conversation: "대화",
    checkAnswer: "정답 확인",
    correct: "정답",
    wrong: "다시 시도",
    time: "시간",
    errors: "오답",
    accuracy: "정확도",
    gridSize: "격자",
    mode: "모드",
    guest: "게스트 모드",
  },
  en: {
    appName: "Chinese Pinyin Online",
    brand: "Chinese PINYIN with ease",
    learn: "Pinyin Learning",
    practice: "Pinyin Practice",
    progress: "Overall Progress",
    signIn: "Sign in",
    signOut: "Sign out",
    learnedLabel: "Learned / total",
    speak: "Play sound",
    learned: "Mark learned",
    completed: "Learned",
    initials: "Initials",
    finals: "Finals",
    overall: "Overall Recognition Syllables",
    spellingSingle: "Simple Finals",
    spellingCompound: "Compound Finals",
    rules: "Pinyin Rules",
    knowIntro: "Pinyin Structure",
    toneIntro: "Tones!!!",
    chineseSyllables: "Chinese Syllables",
    toneMatter: "Tones matter!",
    helloMeaning: "Hello",
    tapHao: "Tap “好” to see how pinyin is built",
    pinyinParts: "Pinyin has three parts",
    initialPart: "Initial",
    finalPart: "Final",
    tonePart: "Tone",
    combineParts: "Combine",
    back: "Back",
    replay: "Replay",
    pinyinWhole: "Pinyin",
    completePinyin: "Initial + final + tone work together to make a complete pinyin syllable.",
    spellLab: "Pinyin Builder",
    spellHint: "Choose an initial and a final, build a syllable, then practice the four tones.",
    chooseInitial: "Choose Initial",
    chooseFinal: "Choose Final",
    validSyllable: "Valid syllable",
    invalidSyllable: "Not a Mandarin syllable",
    syllableTable: "Pinyin Syllable Table",
    syllableAxis: "Final / Initial",
    finalCategories: "Finals",
    specialFinals: "Special Finals",
    nasalFinals: "Nasal Finals",
    spellingHint: "Click a final to show four tone cards with matching audio.",
    chooseFinalCategory: "Choose a category",
    account: "Learning Account",
    email: "Email",
    password: "Password",
    createAccount: "Create account",
    loginAction: "Sign in",
    localBoard: "Local board",
    databaseReady: "Supabase is configured. Accounts, progress, and leaderboards can sync after tables are created.",
    toneChallenge: "Loanword tone challenge",
    numberChallenge: "Number challenge",
    typingGame: "Pinyin typing",
    listeningGame: "Listening pairs",
    tongueTwister: "Tongue twisters",
    conversation: "Dialogues",
    checkAnswer: "Check",
    correct: "Correct",
    wrong: "Try again",
    time: "Time",
    errors: "Errors",
    accuracy: "Accuracy",
    gridSize: "Grid",
    mode: "Mode",
    guest: "Guest mode",
  },
};

const initialRows = [
  ["b", "p", "m", "f", "d", "t", "n", "l"],
  ["g", "k", "h", "j", "q", "x"],
  ["zh", "ch", "sh", "r", "z", "c", "s"],
];
const initialSideRows = [["y"], ["w"]];
const initials = [...initialRows.flat(), ...initialSideRows.flat()];

const initialPronunciation: Record<string, { en?: string; ko?: string; note?: string }> = {
  b: { en: 'as in "buddy"', ko: "뽀어" },
  p: { en: 'as in "pun" or "pop"', ko: "포어", note: "use a strong puff of breath" },
  m: { en: 'as in "man"', ko: "모어" },
  f: { en: 'as in "from"' },
  d: { en: 'as in "dung"', ko: "뜨어", note: "no puff of breath" },
  t: { en: 'as in "top"', ko: "트어", note: "use a strong puff of breath" },
  n: { en: 'as in "no"', ko: "느어" },
  l: { en: 'as in "letter"', ko: "르어" },
  g: { en: 'as in "good"', ko: "끄어", note: "no puff of breath" },
  k: { en: 'as in "cop"', ko: "크어", note: "use a strong puff of breath" },
  h: { en: 'as in "hot"', ko: "흐어", note: "slightly more aspirated than in English" },
  j: { ko: "지", note: "no puff of breath" },
  q: { ko: "치" },
  x: { ko: "시", note: "slightly more aspirated than in English" },
  zh: { en: 'as in "judge"' },
  ch: { en: 'as in "church"', note: "use a strong puff of breath" },
  sh: { en: 'as in "shirt"' },
  r: { en: 'as in "run"' },
  z: { en: 'as in "friends"', ko: "쯔" },
  c: { en: 'as in "bits"', ko: "츠" },
  s: { en: 'almost the same as English "s"', ko: "쓰" },
  y: { en: 'as in "yes"', ko: "이" },
  w: { en: 'as in "we"', ko: "우" },
};

const initialExamples: Record<string, InitialExample> = {
  b: { pinyin: "bà ba", word: "爸爸", meaning: { zh: "爸爸", ko: "아빠", en: "dad" } },
  p: { pinyin: "pǎo bù", word: "跑步", meaning: { zh: "跑步", ko: "달리기", en: "run" } },
  m: { pinyin: "mā ma", word: "妈妈", meaning: { zh: "妈妈", ko: "엄마", en: "mom" } },
  f: { pinyin: "mǐ fàn", word: "米饭", meaning: { zh: "米饭", ko: "밥", en: "rice" } },
  d: { pinyin: "dì di", word: "弟弟", meaning: { zh: "弟弟", ko: "남동생", en: "younger brother" } },
  t: { pinyin: "tā", word: "她 / 他", meaning: { zh: "她 / 他", ko: "그녀 / 그", en: "she / he" }, image: "/examples/ta.png" },
  n: { pinyin: "nǐ hǎo", word: "你好", meaning: { zh: "你好", ko: "안녕하세요", en: "hello" }, image: "/examples/nihao.png" },
  l: { pinyin: "lèi", word: "累", meaning: { zh: "累", ko: "피곤하다", en: "tired" } },
  g: { pinyin: "gē ge", word: "哥哥", meaning: { zh: "哥哥", ko: "오빠 / 형", en: "older brother" } },
  k: { pinyin: "kě", word: "渴", meaning: { zh: "渴", ko: "목마르다", en: "thirsty" } },
  h: { pinyin: "hǎo", word: "好", meaning: { zh: "好", ko: "좋다", en: "good" }, image: "/examples/hao.png" },
  j: { pinyin: "jī", word: "鸡", meaning: { zh: "鸡", ko: "닭", en: "chicken" } },
  q: { pinyin: "qī", word: "七", meaning: { zh: "七", ko: "칠", en: "seven" } },
  x: { pinyin: "xiè xie", word: "谢谢", meaning: { zh: "谢谢", ko: "고마워요", en: "thanks" } },
  zh: { pinyin: "zhōng guó", word: "中国", meaning: { zh: "中国", ko: "중국", en: "China" } },
  ch: { pinyin: "chī", word: "吃", meaning: { zh: "吃", ko: "먹다", en: "eat" } },
  sh: { pinyin: "shí", word: "十", meaning: { zh: "十", ko: "십", en: "ten" } },
  r: { pinyin: "rè", word: "热", meaning: { zh: "热", ko: "덥다", en: "hot" } },
  z: { pinyin: "zì", word: "字", meaning: { zh: "字", ko: "글자", en: "character" } },
  c: { pinyin: "cài", word: "菜", meaning: { zh: "菜", ko: "요리 / 채소", en: "dish / vegetable" } },
  s: { pinyin: "sì", word: "四", meaning: { zh: "四", ko: "사", en: "four" } },
  y: { pinyin: "yī", word: "一", meaning: { zh: "一", ko: "일", en: "one" } },
  w: { pinyin: "wǔ", word: "五", meaning: { zh: "五", ko: "오", en: "five" } },
};
const simpleFinals = "a o e i u ü".split(" ");
const compoundFinals = "ai ei ui ao ou iu ie üe".split(" ");
const specialFinals = ["er"];
const nasalFinals = "an en in un ün ang eng ing ong".split(" ");
const overallSyllables = "zhi chi shi ri zi ci si yi wu yu ye yue yuan yin yun ying".split(" ");
const overallGroups = [
  {
    key: "tongue",
    rows: ["zhi chi shi ri".split(" "), "zi ci si".split(" ")],
  },
  {
    key: "yiwu",
    rows: ["yi wu yu".split(" "), "ye yue yuan".split(" "), "yin yun ying".split(" ")],
  },
];

const finalCategoryData: Record<FinalCategoryKey, string[]> = {
  simple: simpleFinals,
  compound: compoundFinals,
  special: specialFinals,
  nasal: nasalFinals,
};

const toneForms: Record<string, string[]> = {
  a: ["ā", "á", "ǎ", "à"],
  o: ["ō", "ó", "ǒ", "ò"],
  e: ["ē", "é", "ě", "è"],
  i: ["ī", "í", "ǐ", "ì"],
  u: ["ū", "ú", "ǔ", "ù"],
  ü: ["ǖ", "ǘ", "ǚ", "ǜ"],
  ai: ["āi", "ái", "ǎi", "ài"],
  ei: ["ēi", "éi", "ěi", "èi"],
  ui: ["uī", "uí", "uǐ", "uì"],
  ao: ["āo", "áo", "ǎo", "ào"],
  ou: ["ōu", "óu", "ǒu", "òu"],
  iu: ["iū", "iú", "iǔ", "iù"],
  ie: ["iē", "ié", "iě", "iè"],
  üe: ["üē", "üé", "üě", "üè"],
  er: ["ēr", "ér", "ěr", "èr"],
  an: ["ān", "án", "ǎn", "àn"],
  en: ["ēn", "én", "ěn", "èn"],
  in: ["īn", "ín", "ǐn", "ìn"],
  un: ["ūn", "ún", "ǔn", "ùn"],
  ün: ["ǖn", "ǘn", "ǚn", "ǜn"],
  ang: ["āng", "áng", "ǎng", "àng"],
  eng: ["ēng", "éng", "ěng", "èng"],
  ing: ["īng", "íng", "ǐng", "ìng"],
  ong: ["ōng", "óng", "ǒng", "òng"],
  zhi: ["zhī", "zhí", "zhǐ", "zhì"],
  chi: ["chī", "chí", "chǐ", "chì"],
  shi: ["shī", "shí", "shǐ", "shì"],
  ri: ["rī", "rí", "rǐ", "rì"],
  zi: ["zī", "zí", "zǐ", "zì"],
  ci: ["cī", "cí", "cǐ", "cì"],
  si: ["sī", "sí", "sǐ", "sì"],
  yi: ["yī", "yí", "yǐ", "yì"],
  wu: ["wū", "wú", "wǔ", "wù"],
  yu: ["yū", "yú", "yǔ", "yù"],
  ye: ["yē", "yé", "yě", "yè"],
  yue: ["yuē", "yué", "yuě", "yuè"],
  yuan: ["yuān", "yuán", "yuǎn", "yuàn"],
  yin: ["yīn", "yín", "yǐn", "yìn"],
  yun: ["yūn", "yún", "yǔn", "yùn"],
  ying: ["yīng", "yíng", "yǐng", "yìng"],
};

const syllableInitials = "b p m f d t n l g k h j q x zh ch sh r z c s y w".split(" ");
type SyllableGroupKey = "single" | "compound" | "frontNasal" | "backNasal" | "triple";
type SyllableRow = {
  final: string;
  group: SyllableGroupKey;
  cells: Record<string, string>;
};

function syllableRow(group: SyllableGroupKey, final: string, items: string[]): SyllableRow {
  return {
    group,
    final,
    cells: Object.fromEntries(items.map((item) => {
      const [initial, syllable] = item.split(":");
      return [initial, syllable];
    })),
  };
}

const syllableRows: SyllableRow[] = [
  syllableRow("single", "a", ["b:ba", "p:pa", "m:ma", "f:fa", "d:da", "t:ta", "n:na", "l:la", "g:ga", "k:ka", "h:ha", "zh:zha", "ch:cha", "sh:sha", "z:za", "c:ca", "s:sa", "y:ya", "w:wa"]),
  syllableRow("single", "o", ["b:bo", "p:po", "m:mo", "f:fo", "l:lo", "y:yo", "w:wo"]),
  syllableRow("single", "e", ["m:me", "d:de", "t:te", "n:ne", "l:le", "g:ge", "k:ke", "h:he", "zh:zhe", "ch:che", "sh:she", "r:re", "z:ze", "c:ce", "s:se", "y:ye"]),
  syllableRow("single", "i", ["b:bi", "p:pi", "m:mi", "d:di", "t:ti", "n:ni", "l:li", "j:ji", "q:qi", "x:xi", "zh:zhi", "ch:chi", "sh:shi", "r:ri", "z:zi", "c:ci", "s:si", "y:yi"]),
  syllableRow("single", "u", ["b:bu", "p:pu", "m:mu", "f:fu", "d:du", "t:tu", "n:nu", "l:lu", "g:gu", "k:ku", "h:hu", "zh:zhu", "ch:chu", "sh:shu", "r:ru", "z:zu", "c:cu", "s:su", "w:wu"]),
  syllableRow("single", "ü", ["n:nü", "l:lü", "j:ju", "q:qu", "x:xu", "y:yu"]),
  syllableRow("compound", "ai", ["b:bai", "p:pai", "m:mai", "d:dai", "t:tai", "n:nai", "l:lai", "zh:zhai", "ch:chai", "sh:shai", "z:zai", "c:cai", "s:sai", "w:wai"]),
  syllableRow("compound", "ei", ["b:bei", "p:pei", "m:mei", "f:fei", "d:dei", "n:nei", "l:lei", "g:gei", "k:kei", "h:hei", "zh:zhei", "sh:shei", "z:zei", "w:wei"]),
  syllableRow("compound", "ui", ["d:dui", "t:tui", "g:gui", "k:kui", "h:hui", "zh:zhui", "ch:chui", "sh:shui", "r:rui", "z:zui", "c:cui", "s:sui"]),
  syllableRow("compound", "ao", ["b:bao", "p:pao", "m:mao", "d:dao", "t:tao", "n:nao", "l:lao", "g:gao", "k:kao", "h:hao", "zh:zhao", "ch:chao", "sh:shao", "r:rao", "z:zao", "c:cao", "s:sao", "y:yao"]),
  syllableRow("compound", "ou", ["p:pou", "m:mou", "f:fou", "d:dou", "t:tou", "n:nou", "l:lou", "g:gou", "k:kou", "h:hou", "zh:zhou", "ch:chou", "sh:shou", "r:rou", "z:zou", "c:cou", "s:sou", "y:you"]),
  syllableRow("compound", "iu", ["m:miu", "d:diu", "n:niu", "l:liu", "j:jiu", "q:qiu", "x:xiu"]),
  syllableRow("compound", "ie", ["b:bie", "p:pie", "m:mie", "d:die", "t:tie", "n:nie", "l:lie", "j:jie", "q:qie", "x:xie", "y:ye"]),
  syllableRow("compound", "üe", ["n:nüe", "l:lüe", "j:jue", "q:que", "x:xue", "y:yue"]),
  syllableRow("compound", "er", []),
  syllableRow("frontNasal", "an", ["b:ban", "p:pan", "m:man", "f:fan", "d:dan", "t:tan", "n:nan", "l:lan", "g:gan", "k:kan", "h:han", "zh:zhan", "ch:chan", "sh:shan", "r:ran", "z:zan", "c:can", "s:san", "y:yan", "w:wan"]),
  syllableRow("frontNasal", "en", ["b:ben", "p:pen", "m:men", "f:fen", "d:den", "n:nen", "g:gen", "k:ken", "h:hen", "zh:zhen", "ch:chen", "sh:shen", "r:ren", "z:zen", "c:cen", "s:sen", "w:wen"]),
  syllableRow("frontNasal", "in", ["b:bin", "p:pin", "m:min", "n:nin", "l:lin", "j:jin", "q:qin", "x:xin", "y:yin"]),
  syllableRow("frontNasal", "un", ["d:dun", "t:tun", "l:lun", "g:gun", "k:kun", "h:hun", "zh:zhun", "ch:chun", "sh:shun", "r:run", "z:zun", "c:cun", "s:sun"]),
  syllableRow("frontNasal", "ün", ["j:jun", "q:qun", "x:xun", "y:yun"]),
  syllableRow("backNasal", "ang", ["b:bang", "p:pang", "m:mang", "f:fang", "d:dang", "t:tang", "n:nang", "l:lang", "g:gang", "k:kang", "h:hang", "zh:zhang", "ch:chang", "sh:shang", "r:rang", "z:zang", "c:cang", "s:sang", "y:yang", "w:wang"]),
  syllableRow("backNasal", "eng", ["b:beng", "p:peng", "m:meng", "f:feng", "d:deng", "t:teng", "n:neng", "l:leng", "g:geng", "k:keng", "h:heng", "zh:zheng", "ch:cheng", "sh:sheng", "r:reng", "z:zeng", "c:ceng", "s:seng", "w:weng"]),
  syllableRow("backNasal", "ing", ["b:bing", "p:ping", "m:ming", "d:ding", "t:ting", "n:ning", "l:ling", "j:jing", "q:qing", "x:xing", "y:ying"]),
  syllableRow("backNasal", "ong", ["d:dong", "t:tong", "n:nong", "l:long", "g:gong", "k:kong", "h:hong", "j:jiong", "q:qiong", "x:xiong", "zh:zhong", "ch:chong", "r:rong", "z:zong", "c:cong", "s:song", "y:yong"]),
  syllableRow("triple", "i-a", ["d:dia", "l:lia", "j:jia", "q:qia", "x:xia"]),
  syllableRow("triple", "i-an", ["b:bian", "p:pian", "m:mian", "d:dian", "t:tian", "n:nian", "l:lian", "j:jian", "q:qian", "x:xian"]),
  syllableRow("triple", "i-ang", ["n:niang", "l:liang", "j:jiang", "q:qiang", "x:xiang"]),
  syllableRow("triple", "i-ao", ["b:biao", "p:piao", "m:miao", "d:diao", "t:tiao", "n:niao", "l:liao", "j:jiao", "q:qiao", "x:xiao"]),
  syllableRow("triple", "i-ong", ["j:jiong", "q:qiong", "x:xiong"]),
  syllableRow("triple", "u-a", ["g:gua", "k:kua", "h:hua", "zh:zhua", "ch:chua", "sh:shua", "r:rua"]),
  syllableRow("triple", "u-ai", ["g:guai", "k:kuai", "h:huai", "zh:zhuai", "ch:chuai", "sh:shuai"]),
  syllableRow("triple", "u-an", ["d:duan", "t:tuan", "n:nuan", "l:luan", "g:guan", "k:kuan", "h:huan", "zh:zhuan", "ch:chuan", "sh:shuan", "r:ruan", "z:zuan", "c:cuan", "s:suan"]),
  syllableRow("triple", "u-ang", ["g:guang", "k:kuang", "h:huang", "zh:zhuang", "ch:chuang", "sh:shuang"]),
  syllableRow("triple", "u-o", ["d:duo", "t:tuo", "n:nuo", "l:luo", "g:guo", "k:kuo", "h:huo", "zh:zhuo", "ch:chuo", "sh:shuo", "r:ruo", "z:zuo", "c:cuo", "s:suo"]),
  syllableRow("triple", "ü-an", ["j:juan", "q:quan", "x:xuan", "y:yuan"]),
];

const spellFinals = syllableRows.map((row) => ({ final: row.final, group: row.group }));

const syllableGroupLabels: Record<Language, Record<SyllableGroupKey, string>> = {
  zh: {
    single: "单韵母",
    compound: "复韵母",
    frontNasal: "前鼻韵母",
    backNasal: "后鼻韵母",
    triple: "三拼音节韵母",
  },
  ko: {
    single: "단운모",
    compound: "복운모",
    frontNasal: "전비음 운모",
    backNasal: "후비음 운모",
    triple: "삼중 결합 운모",
  },
  en: {
    single: "Simple Finals",
    compound: "Compound Finals",
    frontNasal: "Front Nasal Finals",
    backNasal: "Back Nasal Finals",
    triple: "Three-Part Finals",
  },
};

const ruleCopy = {
  zh: [
    { title: "i → y", body: "i、ia、ie、iao、iou、ian、iang、iong 前面没有声母时，i 改写为 y 或在前面加 y，例如 yi、ya、ye、yao、you、yan、yang、yong。" },
    { title: "u → w", body: "u、ua、uo、uai、uei、uan、uen、uang、ueng 前面没有声母时，u 改写为 w 或在前面加 w，例如 wu、wa、wo、wai、wei、wan、wen、wang、weng。" },
    { title: "ü", body: "ü 行韵母前面没有声母时写作 yu、yue、yuan、yun；跟 j、q、x 相拼时，ü 上两点省略，例如 ju、qu、xu。" },
    { title: "声调标记规则", body: "声调符号标在主要元音上：有 a 标 a，没有 a 找 o、e；i、u 并列时标在后一个元音上；轻声不标调。" },
    { title: "三声连读", body: "两个三声相连时，前一个三声通常读作接近二声，例如 nǐ hǎo 实际读作 ní hǎo。" },
    { title: "“一”的变调", body: "“一”在四声前读二声，在一、二、三声前读四声；单念、序数或词尾时一般读一声。" },
    { title: "“不”的变调", body: "“不”在四声前读二声，例如 bú shì；在其他声调前一般读四声。" },
  ],
  ko: [
    { title: "i → y", body: "성모가 없을 때 i, ia, ie, iao, iou, ian, iang, iong은 y로 바꾸거나 앞에 y를 붙입니다. 예: yi, ya, ye, yao, you, yan, yang, yong." },
    { title: "u → w", body: "성모가 없을 때 u, ua, uo, uai, uei, uan, uen, uang, ueng은 w로 바꾸거나 앞에 w를 붙입니다. 예: wu, wa, wo, wai, wei, wan, wen, wang, weng." },
    { title: "ü", body: "ü 계열 운모가 성모 없이 쓰이면 yu, yue, yuan, yun으로 씁니다. j, q, x 뒤에서는 ü의 두 점을 생략합니다. 예: ju, qu, xu." },
    { title: "성조 표기 규칙", body: "성조 부호는 주요 모음 위에 씁니다. a가 있으면 a에, a가 없으면 o 또는 e에 씁니다. i와 u가 함께 있으면 뒤의 모음에 씁니다. 경성은 표시하지 않습니다." },
    { title: "3성 연속", body: "3성이 두 개 이어지면 앞의 3성은 보통 2성에 가깝게 발음됩니다. 예: nǐ hǎo는 실제로 ní hǎo처럼 발음됩니다." },
    { title: "“一”의 성조 변화", body: "“一”는 4성 앞에서 2성으로, 1·2·3성 앞에서 4성으로 읽습니다. 단독으로 읽거나 순서를 나타낼 때는 보통 1성입니다." },
    { title: "“不”의 성조 변화", body: "“不”는 4성 앞에서 2성으로 읽습니다. 예: bú shì. 다른 성조 앞에서는 보통 4성으로 읽습니다." },
  ],
  en: [
    { title: "i → y", body: "When there is no initial before i, ia, ie, iao, iou, ian, iang, or iong, write y or add y: yi, ya, ye, yao, you, yan, yang, yong." },
    { title: "u → w", body: "When there is no initial before u, ua, uo, uai, uei, uan, uen, uang, or ueng, write w or add w: wu, wa, wo, wai, wei, wan, wen, wang, weng." },
    { title: "ü", body: "When ü finals have no initial, write yu, yue, yuan, and yun. After j, q, and x, the two dots over ü are omitted: ju, qu, xu." },
    { title: "Tone mark placement", body: "Place the tone mark on the main vowel. Mark a first; if there is no a, mark o or e. When i and u appear together, mark the later vowel. The neutral tone has no mark." },
    { title: "Two third tones", body: "When two third tones occur together, the first one is usually pronounced close to a second tone. For example, nǐ hǎo is pronounced like ní hǎo." },
    { title: "Tone change of “一”", body: "“一” is pronounced second tone before a fourth tone and fourth tone before first, second, or third tones. Alone, in ordinal use, or at the end of a word, it is usually first tone." },
    { title: "Tone change of “不”", body: "“不” is pronounced second tone before a fourth tone, as in bú shì. Before other tones, it is usually fourth tone." },
  ],
};

const loanQuestions = [
  { plain: "Maidanglao", answer: "Màidāngláo", zh: "麦当劳", en: "McDonald's", ko: "맥도날드" },
  { plain: "Hanbaobao", answer: "Hànbǎobāo", zh: "汉堡包", en: "hamburger", ko: "햄버거" },
];

const numberWords = [
  ["1", "一", "yī"], ["2", "二", "èr"], ["3", "三", "sān"], ["4", "四", "sì"], ["5", "五", "wǔ"],
  ["6", "六", "liù"], ["7", "七", "qī"], ["8", "八", "bā"], ["9", "九", "jiǔ"], ["10", "十", "shí"],
  ["11", "十一", "shíyī"], ["12", "十二", "shíèr"], ["13", "十三", "shísān"], ["14", "十四", "shísì"],
  ["15", "十五", "shíwǔ"], ["16", "十六", "shíliù"], ["17", "十七", "shíqī"], ["18", "十八", "shíbā"],
  ["19", "十九", "shíjiǔ"], ["20", "二十", "èrshí"], ["21", "二十一", "èrshíyī"], ["22", "二十二", "èrshíèr"],
  ["23", "二十三", "èrshísān"], ["24", "二十四", "èrshísì"], ["25", "二十五", "èrshíwǔ"],
];

const twisters = [
  ["1", "吃葡萄不吐葡萄皮。", "p / t"],
  ["3", "八百标兵奔北坡。", "b / p"],
  ["5", "四是四，十是十。十四是十四，四十是四十。", "s / sh"],
  ["8", "牛郎恋刘娘，刘娘念牛郎。", "l / n"],
];

const learnMenu = [
  {
    key: "know",
    label: "识",
    items: [
      { label: "音节", lesson: "knowIntro" },
      { label: "声调!!!", lesson: "toneIntro" },
    ],
  },
  {
    key: "read",
    label: "读",
    items: [
      { label: "声母", lesson: "initials" },
      { label: "韵母", lesson: "finals" },
      { label: "整体认读", lesson: "overall" },
    ],
  },
  {
    key: "spell",
    label: "拼",
    lesson: "spellLab",
    items: [],
  },
  {
    key: "speak",
    label: "说",
    items: [],
  },
  {
    key: "rules",
    label: "规则",
    items: [
      { label: "拼音规则", lesson: "rules" },
    ],
  },
  {
    key: "syllableTable",
    label: "音节表",
    lesson: "syllableChart",
    items: [],
  },
] as const;

const practiceMenu = [
  { key: "practiceWords", label: "词", items: ["音译名挑战", "数字挑战"] },
  { key: "practiceSentence", label: "句 - 绕口令", items: [] },
  { key: "dialogue", label: "对话", items: ["日常用语", "自我介绍"] },
] as const;

const navText = {
  zh: {
    learn: "学习",
    practice: "练习",
    know: "识",
    knowIntro: "音节",
    toneIntro: "声调!!!",
    read: "读",
    readSound: "声母和韵母",
    spell: "拼",
    speak: "说",
    rules: "规则",
    syllableTable: "音节表",
    initials: "声母",
    finals: "韵母",
    overall: "整体认读",
    spellingSingle: "单韵母",
    spellingCompound: "复韵母",
    practiceWords: "词",
    practiceSentence: "句 - 绕口令",
    dialogue: "对话",
    loanword: "音译名挑战",
    number: "数字挑战",
    daily: "日常用语",
    intro: "自我介绍",
    league: "学习联盟",
    quests: "每日任务",
    viewAll: "查看全部",
    rank: "你现在排名 #9",
    moved: "你上升了 2 名",
    studyTime: "学习时间",
    minutes: "15 分钟",
  },
  ko: {
    learn: "학습",
    practice: "연습",
    know: "알기",
    knowIntro: "음절",
    toneIntro: "성조!!!",
    read: "읽기",
    readSound: "성모와 운모",
    spell: "조합",
    speak: "말하기",
    rules: "규칙",
    syllableTable: "음절표",
    initials: "성모",
    finals: "운모",
    overall: "전체 인식",
    spellingSingle: "단운모",
    spellingCompound: "복운모",
    practiceWords: "단어",
    practiceSentence: "문장 - 잰말놀이",
    dialogue: "대화",
    loanword: "음역어 챌린지",
    number: "숫자 챌린지",
    daily: "일상 표현",
    intro: "자기소개",
    league: "학습 리그",
    quests: "오늘의 미션",
    viewAll: "전체 보기",
    rank: "현재 순위 #9",
    moved: "2단계 상승",
    studyTime: "학습 시간",
    minutes: "15분",
  },
  en: {
    learn: "Learn",
    practice: "Practice",
    know: "To Know",
    knowIntro: "Syllables",
    toneIntro: "Tones!!!",
    read: "Read",
    readSound: "Initials & Finals",
    spell: "Spell",
    speak: "Speak",
    rules: "Rules",
    syllableTable: "Syllable Table",
    initials: "Initials",
    finals: "Finals",
    overall: "Recognition Syllables",
    spellingSingle: "Simple Finals",
    spellingCompound: "Compound Finals",
    practiceWords: "Words",
    practiceSentence: "Sentences - Twisters",
    dialogue: "Dialogues",
    loanword: "Loanword Challenge",
    number: "Number Challenge",
    daily: "Daily Phrases",
    intro: "Self Introduction",
    league: "Learning League",
    quests: "Daily Quests",
    viewAll: "View all",
    rank: "You're ranked #9",
    moved: "You moved up 2 ranks",
    studyTime: "Study time",
    minutes: "15 minutes",
  },
};

function shuffle<T>(items: T[]) {
  return [...items].sort(() => Math.random() - 0.5);
}

function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text.replace(/ü/g, "yu"));
  utterance.lang = "zh-CN";
  utterance.rate = 0.78;
  window.speechSynthesis.speak(utterance);
}

function playCoinSound() {
  if (typeof window === "undefined") return;
  const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return;
  const context = new AudioContextClass();
  const gain = context.createGain();
  gain.connect(context.destination);
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.18, context.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.32);
  [880, 1320].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, context.currentTime + index * 0.08);
    oscillator.connect(gain);
    oscillator.start(context.currentTime + index * 0.08);
    oscillator.stop(context.currentTime + 0.28 + index * 0.08);
  });
}

function toneCards(finalName: string) {
  return toneForms[finalName] ?? [`${finalName}1`, `${finalName}2`, `${finalName}3`, `${finalName}4`];
}

const toneMarks: Record<string, string[]> = {
  a: ["ā", "á", "ǎ", "à"],
  e: ["ē", "é", "ě", "è"],
  i: ["ī", "í", "ǐ", "ì"],
  o: ["ō", "ó", "ǒ", "ò"],
  u: ["ū", "ú", "ǔ", "ù"],
  ü: ["ǖ", "ǘ", "ǚ", "ǜ"],
};

function syllableToneCards(syllable: string) {
  if (!syllable) return [];
  return [1, 2, 3, 4].map((tone) => applyToneMark(syllable, tone));
}

function applyToneMark(syllable: string, tone: number) {
  const target = chooseToneTarget(syllable);
  if (target === -1) return `${syllable}${tone}`;
  const vowel = syllable[target];
  return `${syllable.slice(0, target)}${toneMarks[vowel]?.[tone - 1] ?? vowel}${syllable.slice(target + 1)}`;
}

function chooseToneTarget(syllable: string) {
  const normalized = syllable.replace(/v/g, "ü");
  const priority = ["a", "e"];
  for (const vowel of priority) {
    const index = normalized.indexOf(vowel);
    if (index !== -1) return index;
  }
  const ouIndex = normalized.indexOf("ou");
  if (ouIndex !== -1) return ouIndex;
  for (let index = normalized.length - 1; index >= 0; index -= 1) {
    if ("io uü".replace(/\s/g, "").includes(normalized[index])) return index;
  }
  return -1;
}

function spellFinalLabel(finalName: string) {
  return finalName.replace(/-/g, "");
}

function splitPinyinForInitial(pinyin: string, initial: string) {
  const start = pinyin.toLowerCase().indexOf(initial.toLowerCase());
  if (start === -1) return { before: "", focus: "", after: pinyin };
  return {
    before: pinyin.slice(0, start),
    focus: pinyin.slice(start, start + initial.length),
    after: pinyin.slice(start + initial.length),
  };
}

export default function Home() {
  const [language, setLanguage] = useState<Language>("zh");
  const [section, setSection] = useState<Section>("learn");
  const [lesson, setLesson] = useState<LessonKind>("initials");
  const [selectedCard, setSelectedCard] = useState("b");
  const [pronunciationMode, setPronunciationMode] = useState<PronunciationMode>(null);
  const [showImageCue, setShowImageCue] = useState(false);
  const [initialImages, setInitialImages] = useState<Record<string, string>>({});
  const [selectedFinal, setSelectedFinal] = useState("a");
  const [selectedFinalCategory, setSelectedFinalCategory] = useState<FinalCategoryKey | null>(null);
  const [selectedOverall, setSelectedOverall] = useState("zhi");
  const [knowStep, setKnowStep] = useState<"hello" | "parts" | "combine">("hello");
  const [revealedKnowParts, setRevealedKnowParts] = useState<KnowPart[]>([]);
  const [selectedSpellInitial, setSelectedSpellInitial] = useState("b");
  const [selectedSpellFinal, setSelectedSpellFinal] = useState("a");
  const [learned, setLearned] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<Record<GroupKey, boolean>>({
    know: true,
    read: true,
    readSound: true,
    spell: true,
    speak: true,
    rules: true,
    syllableTable: true,
    practiceWords: true,
    practiceSentence: true,
    dialogue: true,
  });
  const [tonePick, setTonePick] = useState("Màidāngláo");
  const [toneResult, setToneResult] = useState("");
  const [gridSize, setGridSize] = useState(3);
  const [gridMode, setGridMode] = useState<GridMode>("mixed");
  const [cells, setCells] = useState<number[]>([]);
  const [nextNumber, setNextNumber] = useState(1);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [errors, setErrors] = useState(0);
  const [history, setHistory] = useState<Array<{ size: number; seconds: number; errors: number; accuracy: number; date: string }>>([]);
  const [account, setAccount] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMessage, setAuthMessage] = useState("");

  const t = copy[language];
  const n = navText[language];
  const totalCards = initials.length + simpleFinals.length + compoundFinals.length + specialFinals.length + nasalFinals.length + overallSyllables.length;
  const progressPct = Math.round((learned.length / totalCards) * 100);
  const bestScores = useMemo(
    () => [...history].sort((a, b) => a.seconds - b.seconds || a.errors - b.errors).slice(0, 5),
    [history],
  );

  useEffect(() => {
    const savedLang = window.localStorage.getItem("pinyin-lang") as Language | null;
    const savedLearned = window.localStorage.getItem("pinyin-learned");
    const savedHistory = window.localStorage.getItem("pinyin-history");
    const savedAccount = window.localStorage.getItem("pinyin-account");
    const savedImages = window.localStorage.getItem("pinyin-initial-images");
    if (savedLang) setLanguage(savedLang);
    if (savedLearned) setLearned(JSON.parse(savedLearned));
    if (savedHistory) setHistory(JSON.parse(savedHistory));
    if (savedAccount) setAccount(savedAccount);
    if (savedImages) setInitialImages(JSON.parse(savedImages));
    resetGrid(3);
  }, []);

  useEffect(() => window.localStorage.setItem("pinyin-lang", language), [language]);
  useEffect(() => window.localStorage.setItem("pinyin-learned", JSON.stringify(learned)), [learned]);
  useEffect(() => window.localStorage.setItem("pinyin-history", JSON.stringify(history)), [history]);
  useEffect(() => window.localStorage.setItem("pinyin-initial-images", JSON.stringify(initialImages)), [initialImages]);

  useEffect(() => {
    if (!startedAt) return;
    const timer = window.setInterval(() => setElapsed((Date.now() - startedAt) / 1000), 120);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  useEffect(() => {
    if (lesson !== "knowIntro" || knowStep !== "parts") return;
    setRevealedKnowParts([]);
    const sequence: Array<[number, KnowPart[]]> = [
      [320, ["initial"]],
      [1040, ["initial", "final"]],
      [1760, ["initial", "final", "tone"]],
    ];
    const timers = sequence.map(([delay, parts]) => (
      window.setTimeout(() => {
        setRevealedKnowParts(parts);
        playCoinSound();
      }, delay)
    ));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [lesson, knowStep]);

  function toggleGroup(key: GroupKey) {
    setExpanded((value) => ({ ...value, [key]: !value[key] }));
  }

  function markLearned(id: string) {
    setLearned((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  function uploadInitialImage(file: File | undefined) {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setInitialImages((prev) => ({ ...prev, [selectedCard]: reader.result as string }));
        setShowImageCue(true);
      }
    };
    reader.readAsDataURL(file);
  }

  function resetGrid(size = gridSize) {
    setGridSize(size);
    setCells(shuffle(Array.from({ length: size * size }, (_, i) => i + 1)));
    setNextNumber(1);
    setStartedAt(null);
    setElapsed(0);
    setErrors(0);
  }

  function cellLabel(num: number) {
    const data = numberWords[num - 1];
    if (!data) return String(num);
    if (gridMode === "pinyin") return data[2];
    if (gridMode === "number") return `${data[0]} ${data[1]}`;
    return shuffle([data[0], data[1], data[2]])[0];
  }

  function clickCell(num: number) {
    if (!startedAt) {
      setStartedAt(Date.now());
      speak(numberWords[0][1]);
    }
    if (num !== nextNumber) {
      setErrors((value) => value + 1);
      if (navigator.vibrate) navigator.vibrate(80);
      speak(numberWords[nextNumber - 1]?.[1] ?? String(nextNumber));
      return;
    }
    const next = nextNumber + 1;
    setNextNumber(next);
    if (next > gridSize * gridSize) {
      const seconds = startedAt ? (Date.now() - startedAt) / 1000 : elapsed;
      const accuracy = Math.round(((gridSize * gridSize) / (gridSize * gridSize + errors)) * 100);
      setHistory((prev) => [{ size: gridSize, seconds: Number(seconds.toFixed(2)), errors, accuracy, date: new Date().toLocaleString() }, ...prev].slice(0, 12));
      setStartedAt(null);
      setElapsed(seconds);
      return;
    }
    speak(numberWords[next - 1]?.[1] ?? String(next));
  }

  async function auth(action: "signup" | "signin") {
    setAuthMessage("");
    if (!email || !password) {
      setAuthMessage("Please enter email and password.");
      return;
    }
    const endpoint = action === "signup" ? `${SUPABASE_URL}/auth/v1/signup` : `${SUPABASE_URL}/auth/v1/token?grant_type=password`;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || data.error_description || "Auth failed");
      const label = data.user?.email || email;
      setAccount(label);
      window.localStorage.setItem("pinyin-account", label);
      setAuthMessage(action === "signup" ? "Account created. Check email if confirmation is required." : "Signed in.");
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Auth failed");
    }
  }

  function lessonMenuText(lessonName: string, fallback: string) {
    const labels: Record<string, string> = {
      initials: n.initials,
      finals: n.finals,
      overall: n.overall,
      spellingSingle: n.spellingSingle,
      spellingCompound: n.spellingCompound,
      syllableChart: t.syllableTable,
      knowIntro: n.knowIntro,
      toneIntro: n.toneIntro,
      rules: fallback,
    };
    return labels[lessonName] ?? fallback;
  }

  function practiceItemText(item: string) {
    const labels: Record<string, string> = {
      音译名挑战: n.loanword,
      数字挑战: n.number,
      日常用语: n.daily,
      自我介绍: n.intro,
    };
    return labels[item] ?? item;
  }

  function finalCategoryTitle(key: FinalCategoryKey) {
    const labels: Record<FinalCategoryKey, string> = {
      simple: t.spellingSingle,
      compound: t.spellingCompound,
      special: t.specialFinals,
      nasal: t.nasalFinals,
    };
    return labels[key];
  }

  function openFinalCategory(key: FinalCategoryKey) {
    setSelectedFinalCategory(key);
    setSelectedFinal(finalCategoryData[key][0]);
  }

  function revealKnowPart(part: KnowPart) {
    setRevealedKnowParts((parts) => parts.includes(part) ? parts : [...parts, part]);
    playCoinSound();
  }

  function speakKnowPart(part: KnowPart) {
    const text = part === "initial" ? "h" : part === "final" ? "ao" : "好";
    speak(text);
  }

  function handleKnowPartClick(part: KnowPart) {
    revealKnowPart(part);
    speakKnowPart(part);
  }

  function chooseLesson(nextLesson: LessonKind) {
    setLesson(nextLesson);
    if (nextLesson === "knowIntro") {
      setKnowStep("hello");
      setRevealedKnowParts([]);
    }
    if (nextLesson === "finals") setSelectedFinalCategory(null);
    if (nextLesson === "spellingSingle") setSelectedFinal(simpleFinals[0]);
    if (nextLesson === "spellingCompound") setSelectedFinal(compoundFinals[0]);
    if (nextLesson === "overall") setSelectedOverall(overallSyllables[0]);
    if (nextLesson === "spellLab") {
      setSelectedSpellInitial("b");
      setSelectedSpellFinal("a");
    }
  }

  function renderFinalStudy(category: FinalCategoryKey) {
    const finals = finalCategoryData[category];
    const activeFinal = finals.includes(selectedFinal) ? selectedFinal : finals[0];
    return (
      <>
        <div className="section-heading final-detail-heading">
          <button className="back-chip" onClick={() => setSelectedFinalCategory(null)}>‹</button>
          <h2>{finalCategoryTitle(category)}</h2>
          <span>{finals.length}</span>
        </div>
        <div className={`final-selector final-study-selector final-study-selector-${category}`}>
          {finals.map((item) => (
            <button key={item} className={activeFinal === item ? "active" : ""} onClick={() => { setSelectedFinal(item); speak(item); }}>
              {item}
            </button>
          ))}
        </div>
        <article className={`final-study-card final-study-${category}`}>
          <div className={`final-letter-panel final-letter-panel-${category}`}>
            <h3 className={activeFinal.length >= 3 ? "final-letter long" : activeFinal.length === 2 ? "final-letter medium" : "final-letter"}>{activeFinal}</h3>
            <div className="detail-actions">
              <button className="icon-action listen-action" onClick={() => speak(activeFinal)} aria-label={t.speak}>
                <img src="/icons/listen.png" alt="" />
              </button>
              <button className="icon-action learned-action" onClick={() => markLearned(`final-${activeFinal}`)} aria-label={learned.includes(`final-${activeFinal}`) ? t.completed : t.learned}>
                <img src="/icons/check.png" alt="" />
              </button>
            </div>
          </div>
          <div className="tone-layout tone-drill final-tone-grid">
            {toneCards(activeFinal).map((tone, index) => (
              <button key={tone} className="tone-card final-tone-card" onClick={() => speak(tone)}>
                <strong>{tone}</strong>
                <span>{["1", "2", "3", "4"][index]}</span>
              </button>
            ))}
          </div>
        </article>
      </>
    );
  }

  function renderLearningPanel() {
    if (lesson === "toneIntro") {
      return (
        <>
          <div className="section-heading">
            <h2>{t.toneIntro}</h2>
            <span>{t.toneMatter}</span>
          </div>
          <article className="know-stage know-tone-stage">
            <img className="know-tone-shell-large" src="/know/tone-shell.png" alt="" />
            <div className="know-tone-message">
              <p>{t.toneMatter}</p>
              <div className="know-tone-row" aria-label={t.toneIntro}>
                <span>ā</span><span>á</span><span>ǎ</span><span>à</span>
              </div>
            </div>
          </article>
        </>
      );
    }

    if (lesson === "knowIntro") {
      const allPartsRevealed = ["initial", "final", "tone"].every((part) => revealedKnowParts.includes(part as KnowPart));
      return (
        <>
          <div className="section-heading">
            <h2>{t.knowIntro}</h2>
            <span>{knowStep === "hello" ? t.chineseSyllables : t.pinyinParts}</span>
          </div>
          <article className={`know-stage know-stage-${knowStep}`}>
            {knowStep === "hello" && (
              <div className="know-hello">
                <div className="know-hello-art">
                  <img className="know-giraffe" src="/examples/nihao.png" alt="" />
                </div>
                <div className="know-speech">
                  <button className="know-hanzi-button" onClick={(event) => { event.stopPropagation(); setKnowStep("parts"); }} aria-label={t.tapHao}>
                    <span className="know-syllable-pair">
                      <span className="know-pinyin-syllable">nǐ</span>
                      <span className="know-hanzi-char">你</span>
                    </span>
                    <span className="know-syllable-pair hao">
                      <span className="know-pinyin-syllable">hǎo</span>
                      <strong className="know-hanzi-char">好</strong>
                    </span>
                  </button>
                  {language !== "zh" && <small>{t.helloMeaning}</small>}
                  <em>{t.tapHao}</em>
                  <button className="know-listen-button" onClick={() => speak("你好")} aria-label={t.speak}>
                    <img src="/icons/listen.png" alt="" />
                  </button>
                </div>
              </div>
            )}

            {knowStep === "parts" && (
              <div className="know-parts">
                <div className="know-core">
                  <button className={`know-part mascot initial ${revealedKnowParts.includes("initial") ? "bumped" : ""}`} onClick={() => handleKnowPartClick("initial")} aria-label={t.initialPart}>
                    <img src="/know/initial-baby.png" alt="" />
                    {revealedKnowParts.includes("initial") && <span>{t.initialPart}<small>Initial</small></span>}
                  </button>
                  <button className={`know-part mascot final ${revealedKnowParts.includes("final") ? "bumped" : ""}`} onClick={() => handleKnowPartClick("final")} aria-label={t.finalPart}>
                    <img src="/know/final-baby.png" alt="" />
                    {revealedKnowParts.includes("final") && <span>{t.finalPart}<small>Final</small></span>}
                  </button>
                  <button className={`know-part shell tone ${revealedKnowParts.includes("tone") ? "bumped" : ""}`} onClick={() => handleKnowPartClick("tone")} aria-label={t.tonePart}>
                    <img src="/know/tone-shell.png" alt="" />
                    {revealedKnowParts.includes("tone") && <span>{t.tonePart}<small>Tone</small></span>}
                  </button>
                  <div className="know-hao">
                    <span className={revealedKnowParts.includes("initial") ? "active initial" : "initial"}>h</span>
                    <span className={revealedKnowParts.includes("final") ? "active final vowel-anchor" : "final vowel-anchor"}>
                      <span>a</span>
                      <span className={revealedKnowParts.includes("tone") ? "active tone-mark" : "tone-mark"} aria-label={t.tonePart}>
                        <svg viewBox="0 0 92 52" aria-hidden="true">
                          <path d="M12 15 C31 34 40 38 46 38 C52 38 61 34 80 15" />
                        </svg>
                      </span>
                    </span>
                    <span className={revealedKnowParts.includes("final") ? "active final" : "final"}>o</span>
                  </div>
                </div>
                <div className="know-parts-actions">
                  <button className="know-back-button" onClick={() => { setKnowStep("hello"); setRevealedKnowParts([]); }}>
                    {t.back}
                  </button>
                  <button className="know-combine-button" disabled={!allPartsRevealed} onClick={() => { playCoinSound(); setKnowStep("combine"); }}>
                    {t.combineParts}
                  </button>
                </div>
              </div>
            )}

            {knowStep === "combine" && (
              <div className="know-combine">
                <div className="know-complete-scene">
                  <div className="know-complete-syllable">
                    <span className="complete-initial">h</span>
                    <span className="complete-final complete-vowel-anchor">
                      <span>a</span>
                      <span className="complete-tone-shape" aria-label={t.tonePart}>
                        <svg viewBox="0 0 92 52" aria-hidden="true">
                          <path d="M12 15 C31 34 40 38 46 38 C52 38 61 34 80 15" />
                        </svg>
                      </span>
                    </span>
                    <span className="complete-final">o</span>
                  </div>
                  <img className="complete-otters" src="/know/initial-final.png" alt="" />
                  <img className="complete-shell" src="/know/tone-shell.png" alt="" />
                </div>
                <div className="know-summary-formula">
                  <span className="formula-initial">{t.initialPart}</span>
                  <b>+</b>
                  <span className="formula-final-tone">
                    <span className="formula-final">{t.finalPart}</span>
                    <b>+</b>
                    <span className="formula-tone">{t.tonePart}</span>
                  </span>
                  <b>=</b>
                  <strong>{t.pinyinWhole}</strong>
                </div>
                <p className="know-complete-caption">{t.completePinyin}</p>
                <button className="know-replay" onClick={() => { setKnowStep("hello"); setRevealedKnowParts([]); }}>{t.replay}</button>
              </div>
            )}
          </article>
        </>
      );
    }

    if (lesson === "initials") {
      const pronunciation = initialPronunciation[selectedCard] ?? {};
      const example = initialExamples[selectedCard] ?? initialExamples.b;
      const pinyinParts = splitPinyinForInitial(example.pinyin, selectedCard);
      const referenceText = pronunciationMode ? pronunciation[pronunciationMode] ?? (pronunciationMode === "en" ? "No exact sound" : "같은 발음 없음") : "";
      const selectedImage = initialImages[selectedCard] ?? example.image;
      const pinyinClassName = example.pinyin.length > 7 ? "example-pinyin long" : "example-pinyin";
      const wordClassName = example.word.length > 3 ? "example-word long" : "example-word";
      return (
        <>
          <div className="section-heading"><h2>{t.initials}</h2><span>23</span></div>
          <div className="initial-picker">
            <div className="initial-row-grid">
              {initialRows.map((row, rowIndex) => (
                <div key={row.join("-")} className={`initial-row initial-row-${rowIndex + 1}`}>
                  {row.map((item) => (
                    <button key={item} className={selectedCard === item ? "pinyin-card selected" : "pinyin-card"} onClick={() => { setSelectedCard(item); setPronunciationMode(null); setShowImageCue(false); speak(item); }}>
                      <strong>{item}</strong>
                    </button>
                  ))}
                </div>
              ))}
            </div>
            <div className="initial-side-grid">
              {initialSideRows.map((row, rowIndex) => (
                <div key={row.join("-")} className={`initial-side-row initial-side-row-${rowIndex + 1}`}>
                  {row.map((item) => (
                    <button key={item} className={selectedCard === item ? "pinyin-card selected" : "pinyin-card"} onClick={() => { setSelectedCard(item); setPronunciationMode(null); setShowImageCue(false); speak(item); }}>
                      <strong>{item}</strong>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <article className="detail-card initial-detail-card">
            <div className="initial-letter-panel">
              <h3 className={`initial-letter initial-letter-${selectedCard}`}>{selectedCard}</h3>
              <div className="detail-actions">
                <button className="icon-action listen-action" onClick={() => speak(example.word)} aria-label={t.speak}>
                  <img src="/icons/listen.png" alt="" />
                </button>
                <button className="icon-action learned-action" onClick={() => markLearned(`initial-${selectedCard}`)} aria-label={learned.includes(`initial-${selectedCard}`) ? t.completed : t.learned}>
                  <img src="/icons/check.png" alt="" />
                </button>
              </div>
            </div>
            <div className="pronunciation-panel">
              <div className="reference-switcher reference-row">
                <button className={pronunciationMode === "ko" ? "active" : ""} onClick={() => setPronunciationMode(pronunciationMode === "ko" ? null : "ko")}>한</button>
                <div className={`reference-result ${pronunciationMode ? `reference-result-${pronunciationMode}` : "empty"}`}>
                  {referenceText}
                </div>
                <button className={pronunciationMode === "en" ? "active" : ""} onClick={() => setPronunciationMode(pronunciationMode === "en" ? null : "en")}>ENG</button>
              </div>
              <div className="initial-card-bottom">
                <label className={showImageCue ? "example-image-card show-cue" : "example-image-card"} aria-label="上传补充图片">
                  <input type="file" accept="image/*" onChange={(event) => uploadInitialImage(event.target.files?.[0])} />
                  {selectedImage ? (
                    <img className="uploaded-initial-image" src={selectedImage} alt={`${selectedCard} 补充图片`} />
                  ) : (
                    <div className="picture-placeholder">
                      <div className="art-bubble">{example.word.slice(0, 1)}</div>
                      <span>{example.word}</span>
                    </div>
                  )}
                  <span className="sound-cue">{selectedImage ? "更换图片" : "点击上传"}</span>
                </label>
                <div className="hanzi-word-card">
                  <p className={pinyinClassName}>{pinyinParts.before}<span>{pinyinParts.focus}</span>{pinyinParts.after}</p>
                  <p className={wordClassName}>{example.word}</p>
                  <small>{example.meaning[language]}</small>
                </div>
              </div>
            </div>
          </article>
        </>
      );
    }

    if (lesson === "overall") {
      return (
        <>
          <div className="section-heading"><h2>{t.overall}</h2><span>16</span></div>
          <div className="overall-picker">
            {overallGroups.map((group) => (
              <div key={group.key} className={`overall-group overall-group-${group.key}`}>
                {group.rows.map((row) => (
                  <div key={row.join("-")} className="overall-row">
                    {row.map((item) => (
                      <button
                        key={item}
                        className={selectedOverall === item ? "overall-chip selected" : "overall-chip"}
                        onClick={() => { setSelectedOverall(item); speak(item); }}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <article className="overall-study-card">
            <div className="overall-letter-panel">
              <h3 className={selectedOverall.length >= 4 ? "overall-letter long" : selectedOverall.length === 3 ? "overall-letter medium" : "overall-letter"}>{selectedOverall}</h3>
              <div className="detail-actions">
                <button className="icon-action listen-action" onClick={() => speak(selectedOverall)} aria-label={t.speak}>
                  <img src="/icons/listen.png" alt="" />
                </button>
                <button className="icon-action learned-action" onClick={() => markLearned(`overall-${selectedOverall}`)} aria-label={learned.includes(`overall-${selectedOverall}`) ? t.completed : t.learned}>
                  <img src="/icons/check.png" alt="" />
                </button>
              </div>
            </div>
            <div className="tone-layout tone-drill overall-tone-grid">
              {toneCards(selectedOverall).map((tone, index) => (
                <button key={tone} className="tone-card overall-tone-card" onClick={() => speak(tone)}>
                  <strong>{tone}</strong>
                  <span>{["1", "2", "3", "4"][index]}</span>
                </button>
              ))}
            </div>
          </article>
        </>
      );
    }

    if (lesson === "spellingSingle" || lesson === "spellingCompound") {
      const category = lesson === "spellingSingle" ? "simple" : "compound";
      const finals = finalCategoryData[category];
      const activeFinal = finals.includes(selectedFinal) ? selectedFinal : finals[0];
      return (
        <>
          <div className="section-heading"><h2>{lesson === "spellingSingle" ? t.spellingSingle : t.spellingCompound}</h2><span>{t.spellingHint}</span></div>
          <div className="final-selector">
            {finals.map((item) => (
              <button key={item} className={activeFinal === item ? "active" : ""} onClick={() => setSelectedFinal(item)}>{item}</button>
            ))}
          </div>
          <div className="tone-layout tone-drill">
            {toneCards(activeFinal).map((tone, index) => (
              <button key={tone} className="tone-card" onClick={() => speak(tone)}>
                <strong>{tone}</strong>
                <span>{["一声", "二声", "三声", "四声"][index]}</span>
              </button>
            ))}
          </div>
        </>
      );
    }

    if (lesson === "spellLab") {
      const activeRow = syllableRows.find((row) => row.final === selectedSpellFinal);
      const combinedSyllable = activeRow?.cells[selectedSpellInitial] ?? "";
      const tones = syllableToneCards(combinedSyllable);
      return (
        <>
          <div className="section-heading">
            <h2>{t.spellLab}</h2>
            <span>{t.spellHint}</span>
          </div>
          <article className="spell-lab">
            <section className="spell-bank spell-initial-bank">
              <h3>{t.chooseInitial}</h3>
              <div className="spell-chip-grid spell-initial-grid">
                {initials.map((item) => (
                  <button
                    key={item}
                    className={selectedSpellInitial === item ? "active" : ""}
                    onClick={() => setSelectedSpellInitial(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </section>
            <section className={combinedSyllable ? "spell-result valid" : "spell-result invalid"}>
              <div className="spell-formula">
                <span>{selectedSpellInitial}</span>
                <b>+</b>
                <span>{spellFinalLabel(selectedSpellFinal)}</span>
              </div>
              <div className="spell-syllable">{combinedSyllable || "—"}</div>
              <p>{combinedSyllable ? t.validSyllable : t.invalidSyllable}</p>
              {combinedSyllable && (
                <button className="spell-main-listen" onClick={() => speak(combinedSyllable)}>
                  <img src="/icons/listen.png" alt="" />
                </button>
              )}
            </section>
            <section className="spell-bank spell-final-bank">
              <h3>{t.chooseFinal}</h3>
              <div className="spell-final-groups">
                {(Object.keys(syllableGroupLabels[language]) as SyllableGroupKey[]).map((groupKey) => (
                  <div key={groupKey} className={`spell-final-group spell-final-group-${groupKey}`}>
                    <span>{syllableGroupLabels[language][groupKey]}</span>
                    <div className="spell-chip-grid">
                      {spellFinals.filter((item) => item.group === groupKey).map((item) => (
                        <button
                          key={item.final}
                          className={selectedSpellFinal === item.final ? "active" : ""}
                          onClick={() => setSelectedSpellFinal(item.final)}
                        >
                          {spellFinalLabel(item.final)}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </article>
          <div className="spell-tone-grid">
            {combinedSyllable ? tones.map((tone, index) => (
              <button key={tone} className="spell-tone-card" onClick={() => speak(tone)}>
                <strong>{tone}</strong>
                <span>{["1", "2", "3", "4"][index]}</span>
              </button>
            )) : [1, 2, 3, 4].map((tone) => (
              <button key={tone} className="spell-tone-card disabled" disabled>
                <strong>—</strong>
                <span>{tone}</span>
              </button>
            ))}
          </div>
        </>
      );
    }

    if (lesson === "syllableChart") {
      const groupLabels = syllableGroupLabels[language];
      const syllableCount = syllableRows.reduce((sum, row) => sum + Object.keys(row.cells).length, 0);
      return (
        <>
          <div className="section-heading">
            <h2>{t.syllableTable}</h2>
            <span>{syllableCount}</span>
          </div>
          <div className="syllable-legend">
            {(Object.keys(groupLabels) as SyllableGroupKey[]).map((key) => (
              <span key={key} className={`syllable-legend-item syllable-legend-${key}`}>{groupLabels[key]}</span>
            ))}
          </div>
          <div className="syllable-table-shell" aria-label={t.syllableTable}>
            <table className="syllable-table">
              <thead>
                <tr>
                  <th className="syllable-corner">{t.syllableAxis}</th>
                  {syllableInitials.map((initial) => (
                    <th key={initial}>{initial}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {syllableRows.map((row) => (
                  <tr key={`${row.group}-${row.final}`} className={`syllable-row syllable-row-${row.group}`}>
                    <th>
                      <span>{row.final}</span>
                    </th>
                    {syllableInitials.map((initial) => {
                      const syllable = row.cells[initial];
                      return (
                        <td key={`${row.final}-${initial}`} className={syllable ? "has-syllable" : ""}>
                          {syllable ? (
                            <button onClick={() => speak(syllable)} aria-label={syllable}>
                              {syllable}
                            </button>
                          ) : null}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
    }

    if (lesson === "rules") {
      return (
        <div className="rule-list">
          {ruleCopy[language].map((rule) => (
            <article key={rule.title}>
              <h3>{rule.title}</h3>
              <p>{rule.body}</p>
              <button onClick={() => markLearned(`rule-${rule.title}`)}>{t.learned}</button>
            </article>
          ))}
        </div>
      );
    }

    return (
      <>
        {selectedFinalCategory ? renderFinalStudy(selectedFinalCategory) : (
          <>
            <div className="section-heading"><h2>{t.finalCategories}</h2><span>24</span></div>
            <p className="final-category-prompt">{t.chooseFinalCategory}</p>
            <div className="final-category-list final-category-cards">
              {(Object.keys(finalCategoryData) as FinalCategoryKey[]).map((key) => {
                const items = finalCategoryData[key];
                return (
                  <button key={key} className={`final-category-card final-category-${key}`} onClick={() => openFinalCategory(key)}>
                    <span className="final-count">{items.length}</span>
                    <strong>{finalCategoryTitle(key)}</strong>
                    <span className="final-items">{items.join("  ")}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </>
    );
  }

  return (
    <main className="app-shell custom-shell">
      <header className="custom-header">
        <div className="brand-lockup">
          <img className="logo-image" src="/cwe-logo.jpeg" alt="CWE logo" />
          <div>
            <strong>{t.appName}</strong>
            <span>{t.brand}</span>
          </div>
        </div>
        <nav className="header-tabs" aria-label="Primary">
          <button className={section === "learn" ? "active" : ""} onClick={() => setSection("learn")}>
            <img src="/icons/book.png" alt="" />
            <span>{n.learn}</span>
          </button>
          <button className={section === "practice" ? "active" : ""} onClick={() => setSection("practice")}>
            <img src="/icons/trophy.png" alt="" />
            <span>{n.practice}</span>
          </button>
        </nav>
        <div className="top-actions">
          <select value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label="Language">
            <option value="zh">中文</option>
            <option value="ko">한국어</option>
            <option value="en">English</option>
          </select>
          <button className="ghost-button" onClick={() => account ? (setAccount(""), window.localStorage.removeItem("pinyin-account")) : setSection("progress")}>
            {account ? t.signOut : t.signIn}
          </button>
        </div>
      </header>

      <section className="custom-layout">
        <aside className="custom-sidebar">
          <nav className="ppt-menu side-curriculum" aria-label="Curriculum">
            {section === "learn" && learnMenu.map((group) => (
              <div key={group.key} className="menu-block">
                <button
                  className={`menu-group ${"lesson" in group && lesson === group.lesson ? "active" : ""}`}
                  onClick={() => {
                    if ("lesson" in group) chooseLesson(group.lesson);
                    if (group.items.length) toggleGroup(group.key);
                  }}
                >
                  <img src="/icons/star.png" alt="" />
                  <span>{group.items.length ? (expanded[group.key] ? "▼" : "›") : ""} {navText[language][group.key]}</span>
                </button>
                {expanded[group.key] && group.items.map((item, index) => (
                  "children" in item ? (
                    <div key={item.key} className="menu-nested">
                      <button className="menu-item menu-subgroup" onClick={() => toggleGroup(item.key)}>
                        <img src="/icons/heart.png" alt="" />
                        <span>{expanded[item.key] ? "▼" : "›"} {navText[language][item.key]}</span>
                      </button>
                      {expanded[item.key] && item.children.map((child) => (
                        <button key={child.lesson} className={`menu-item menu-leaf ${lesson === child.lesson ? "active" : ""}`} onClick={() => chooseLesson(child.lesson)}>
                          <img src="/icons/heart.png" alt="" />
                          <span>{lessonMenuText(child.lesson, child.label)}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button key={`${item.label}-${index}`} className={`menu-item ${lesson === item.lesson ? "active" : ""}`} onClick={() => chooseLesson(item.lesson)}>
                      <img src="/icons/heart.png" alt="" />
                      <span>{lessonMenuText(item.lesson, item.label)}</span>
                    </button>
                  )
                ))}
              </div>
            ))}
            {section === "practice" && practiceMenu.map((group) => (
              <div key={group.key} className="menu-block">
                <button className="menu-group" onClick={() => toggleGroup(group.key)}>
                  <img src="/icons/star.png" alt="" />
                  <span>{expanded[group.key] ? "▼" : "›"} {navText[language][group.key]}</span>
                </button>
                {expanded[group.key] && group.items.map((item) => (
                  <button key={item} className="menu-item">
                    <img src="/icons/heart.png" alt="" />
                    <span>{practiceItemText(item)}</span>
                  </button>
                ))}
              </div>
            ))}
            {section === "progress" && (
              <div className="menu-block">
                <button className="menu-group">
                  <img src="/icons/star.png" alt="" />
                  <span>▼ {t.progress}</span>
                </button>
                <button className="menu-item active">
                  <img src="/icons/heart.png" alt="" />
                  <span>{t.progress}</span>
                </button>
              </div>
            )}
          </nav>

          <article className="side-progress-card">
            <div className="rail-card-title">
              <h3>{n.quests}</h3>
              <button>{n.viewAll}</button>
            </div>
            <div className="quest-item">
              <img src="/icons/check-calendar.png" alt="" />
              <div>
                <strong>{t.progress}</strong>
                <div className="mini-progress"><span style={{ width: `${progressPct}%` }} /></div>
                <small>{learned.length} / {totalCards}</small>
              </div>
            </div>
            <div className="quest-item">
              <img src="/icons/clock.png" alt="" />
              <div>
                <strong>{n.studyTime}</strong>
                <div className="mini-progress"><span style={{ width: "35%" }} /></div>
                <small>5 / {n.minutes}</small>
              </div>
            </div>
          </article>
        </aside>

        <section className="custom-main-card">
          {section === "learn" && <div className="lesson-area">{renderLearningPanel()}</div>}
          {section === "practice" && (
            <section className="practice-grid">
              <article className="practice-card tone-challenge">
                <div className="section-heading"><h2>{t.toneChallenge}</h2><span>Level 1</span></div>
                <p className="plain-pinyin">{loanQuestions[0].plain}</p>
                <div className="tone-buttons">
                  {["Màidāngláo", "Máidǎnglāo", "Maidānglǎo"].map((option) => (
                    <button key={option} className={tonePick === option ? "active" : ""} onClick={() => setTonePick(option)}>{option}</button>
                  ))}
                </div>
                <button onClick={() => setToneResult(tonePick === loanQuestions[0].answer ? t.correct : t.wrong)}>{t.checkAnswer}</button>
                {toneResult && <div className="answer-strip"><strong>{toneResult}</strong><span>{loanQuestions[0].zh} · {loanQuestions[0].en} · {loanQuestions[0].ko}</span></div>}
              </article>
              <article className="practice-card compact-list"><h2>{t.typingGame}</h2><p>han4bao3bao1 → hànbǎobāo</p><h2>{t.listeningGame}</h2><p>学习 vs 休息 · 买书 vs 卖书 · 睡觉 vs 水饺</p><h2>{t.conversation}</h2><p>对不起 / 没关系 · 谢谢 / 不客气 · 我叫...</p></article>
            </section>
          )}
          {section === "progress" && (
            <section className="progress-layout">
              <article className="progress-card"><h2>{t.progress}</h2><div className="progress-ring" style={{ "--progress": `${progressPct}%` } as React.CSSProperties}><span>{progressPct}%</span></div><p>{t.learnedLabel}: {learned.length} / {totalCards}</p><p>{t.databaseReady}</p></article>
              <article className="progress-card account-card">
                <h2>{t.account}</h2>
                {account ? <><p>{account}</p><button onClick={() => { setAccount(""); window.localStorage.removeItem("pinyin-account"); }}>{t.signOut}</button></> : <>
                  <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t.email} type="email" />
                  <input value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t.password} type="password" />
                  <div className="split-actions"><button onClick={() => auth("signin")}>{t.loginAction}</button><button className="secondary" onClick={() => auth("signup")}>{t.createAccount}</button></div>
                  {authMessage && <strong className="auth-message">{authMessage}</strong>}
                </>}
              </article>
            </section>
          )}
        </section>
      </section>
    </main>
  );
}
