import type { PowerCupQuestion } from "./power-cup-engine";

export type PowerCupQuestionLocale = "zh" | "en" | "ko" | "ja" | "es" | "fr";

type QuestionCopy = {
  tones: readonly [string, string, string, string];
  submit: string;
  toneChoices: string;
  tonePlacement: (base: string, tone: string) => string;
  yiSandhi: (hanzi: string, material: string) => string;
  buSandhi: (hanzi: string, material: string) => string;
  neutralContrast: (material: string) => string;
  neutralRead: (material: string) => string;
  spelling: (material: string) => string;
  teacherReference: {
    tonePlacement: string;
    yiSandhi: string;
    buSandhi: string;
    neutral: string;
    spelling: string;
    third2: string;
    third3: string;
    third4: string;
  };
};

const questionCopy: Record<PowerCupQuestionLocale, QuestionCopy> = {
  zh: {
    tones: ["第一声", "第二声", "第三声", "第四声"],
    submit: "提交",
    toneChoices: "选择声调",
    tonePlacement: (base, tone) => `${base} + ${tone}`,
    yiSandhi: (hanzi, material) => `给“${hanzi}”里的 yi 标调并连读：${material}`,
    buSandhi: (hanzi, material) => `给“${hanzi}”里的 bu 标调并连读：${material}`,
    neutralContrast: (material) => `读一读，比较：${material}`,
    neutralRead: (material) => `读一读，注意轻声：${material}`,
    spelling: (material) => `把它拼成正确音节并读出来：${material}`,
    teacherReference: {
      tonePlacement: "先选标调字母，再选声调并完整朗读。",
      yiSandhi: "后接第四声读 yí；后接第一、二、三声通常读 yì。",
      buSandhi: "后接第四声读 bú；后接第一、二、三声读 bù。",
      neutral: "轻声音节短而轻，具体音高随前一音节变化。",
      spelling: "按拼写规则拼合后完整朗读。",
      third2: "两个第三声相连时，前一个在自然连读中接近第二声。",
      third3: "按词义和意群自然连读，不机械逐字改调。",
      third4: "按词义和意群自然连读，不设唯一固定变调串。",
    },
  },
  en: {
    tones: ["1st tone", "2nd tone", "3rd tone", "4th tone"],
    submit: "Submit",
    toneChoices: "Choose a tone",
    tonePlacement: (base, tone) => `${base} + ${tone}`,
    yiSandhi: (hanzi, material) => `Mark yi in “${hanzi}” and read it: ${material}`,
    buSandhi: (hanzi, material) => `Mark bu in “${hanzi}” and read it: ${material}`,
    neutralContrast: (material) => `Read and compare: ${material}`,
    neutralRead: (material) => `Read aloud with a neutral tone: ${material}`,
    spelling: (material) => `Build the correct syllable and read it: ${material}`,
    teacherReference: {
      tonePlacement: "Choose the vowel, choose the tone, then read the full syllable.",
      yiSandhi: "Before a fourth tone, yi is read yí; before first, second, or third tone, it is usually yì.",
      buSandhi: "Before a fourth tone, bu is read bú; before first, second, or third tone, it is bù.",
      neutral: "A neutral syllable is short and light; its pitch depends on the preceding syllable.",
      spelling: "Apply the spelling rule, then read the complete syllable.",
      third2: "With two third tones together, the first is pronounced close to a second tone in connected speech.",
      third3: "Read naturally by phrase meaning and grouping; do not change every syllable mechanically.",
      third4: "Read naturally by phrase meaning and grouping; there is no single fixed sandhi sequence.",
    },
  },
  ko: {
    tones: ["1성", "2성", "3성", "4성"],
    submit: "제출",
    toneChoices: "성조 선택",
    tonePlacement: (base, tone) => `${base} + ${tone}`,
    yiSandhi: (hanzi, material) => `“${hanzi}”의 yi에 성조를 표시하고 읽으세요: ${material}`,
    buSandhi: (hanzi, material) => `“${hanzi}”의 bu에 성조를 표시하고 읽으세요: ${material}`,
    neutralContrast: (material) => `읽고 비교하세요: ${material}`,
    neutralRead: (material) => `경성에 주의하여 읽으세요: ${material}`,
    spelling: (material) => `올바른 음절을 만들고 읽으세요: ${material}`,
    teacherReference: {
      tonePlacement: "성조를 놓을 모음을 고르고 성조를 선택한 뒤 전체 음절을 읽습니다.",
      yiSandhi: "4성 앞에서는 yí, 1·2·3성 앞에서는 보통 yì로 읽습니다.",
      buSandhi: "4성 앞에서는 bú, 1·2·3성 앞에서는 bù로 읽습니다.",
      neutral: "경성 음절은 짧고 가볍게 읽으며 높이는 앞 음절에 따라 달라집니다.",
      spelling: "철자 규칙을 적용한 뒤 완성된 음절을 읽습니다.",
      third2: "3성이 두 개 이어지면 앞 음절은 자연스러운 연결에서 2성에 가깝게 납니다.",
      third3: "뜻과 어구 단위에 맞춰 자연스럽게 읽고 기계적으로 모두 바꾸지 않습니다.",
      third4: "뜻과 어구 단위에 맞춰 자연스럽게 읽으며 하나의 고정된 변조열은 없습니다.",
    },
  },
  ja: {
    tones: ["第1声", "第2声", "第3声", "第4声"],
    submit: "決定",
    toneChoices: "声調を選ぶ",
    tonePlacement: (base, tone) => `${base} + ${tone}`,
    yiSandhi: (hanzi, material) => `「${hanzi}」の yi に声調を付けて読みます：${material}`,
    buSandhi: (hanzi, material) => `「${hanzi}」の bu に声調を付けて読みます：${material}`,
    neutralContrast: (material) => `読んで比べましょう：${material}`,
    neutralRead: (material) => `軽声に注意して読みましょう：${material}`,
    spelling: (material) => `正しい音節を作って読みましょう：${material}`,
    teacherReference: {
      tonePlacement: "声調を付ける母音を選び、声調を選んでから音節全体を読みます。",
      yiSandhi: "第四声の前では yí、第一・二・三声の前では通常 yì と読みます。",
      buSandhi: "第四声の前では bú、第一・二・三声の前では bù と読みます。",
      neutral: "軽声音節は短く軽く読み、高さは前の音節によって変わります。",
      spelling: "つづり規則を使って音節を作り、全体を読みます。",
      third2: "第三声が二つ続くと、前の音節は自然な発話で第二声に近くなります。",
      third3: "意味とまとまりに沿って自然に読み、機械的に全てを変えません。",
      third4: "意味とまとまりに沿って自然に読み、固定の変調列はありません。",
    },
  },
  es: {
    tones: ["primer tono", "segundo tono", "tercer tono", "cuarto tono"],
    submit: "Enviar",
    toneChoices: "Elige un tono",
    tonePlacement: (base, tone) => `${base} + ${tone}`,
    yiSandhi: (hanzi, material) => `Marca yi en “${hanzi}” y léelo: ${material}`,
    buSandhi: (hanzi, material) => `Marca bu en “${hanzi}” y léelo: ${material}`,
    neutralContrast: (material) => `Lee y compara: ${material}`,
    neutralRead: (material) => `Lee con tono neutro: ${material}`,
    spelling: (material) => `Forma la sílaba correcta y léela: ${material}`,
    teacherReference: {
      tonePlacement: "Elige la vocal, elige el tono y luego lee la sílaba completa.",
      yiSandhi: "Ante cuarto tono, yi se lee yí; ante primer, segundo o tercer tono, normalmente yì.",
      buSandhi: "Ante cuarto tono, bu se lee bú; ante primer, segundo o tercer tono, bù.",
      neutral: "Una sílaba neutra es breve y ligera; su altura depende de la sílaba anterior.",
      spelling: "Aplica la regla de escritura y luego lee la sílaba completa.",
      third2: "Con dos terceros tonos seguidos, el primero se acerca al segundo tono al hablar seguido.",
      third3: "Lee de forma natural según el sentido y los grupos de palabras; no cambies cada sílaba mecánicamente.",
      third4: "Lee de forma natural según el sentido y los grupos de palabras; no hay una única secuencia fija.",
    },
  },
  fr: {
    tones: ["premier ton", "deuxième ton", "troisième ton", "quatrième ton"],
    submit: "Valider",
    toneChoices: "Choisissez un ton",
    tonePlacement: (base, tone) => `${base} + ${tone}`,
    yiSandhi: (hanzi, material) => `Marquez yi dans « ${hanzi} » et lisez : ${material}`,
    buSandhi: (hanzi, material) => `Marquez bu dans « ${hanzi} » et lisez : ${material}`,
    neutralContrast: (material) => `Lisez et comparez : ${material}`,
    neutralRead: (material) => `Lisez avec un ton neutre : ${material}`,
    spelling: (material) => `Formez la syllabe correcte et lisez-la : ${material}`,
    teacherReference: {
      tonePlacement: "Choisissez la voyelle, choisissez le ton, puis lisez la syllabe entière.",
      yiSandhi: "Devant un quatrième ton, yi se lit yí ; devant les premier, deuxième ou troisième tons, généralement yì.",
      buSandhi: "Devant un quatrième ton, bu se lit bú ; devant les premier, deuxième ou troisième tons, bù.",
      neutral: "Une syllabe neutre est brève et légère ; sa hauteur dépend de la syllabe précédente.",
      spelling: "Appliquez la règle d'orthographe, puis lisez la syllabe entière.",
      third2: "Avec deux troisièmes tons successifs, le premier se prononce proche du deuxième ton en liaison.",
      third3: "Lisez naturellement selon le sens et les groupes de mots ; ne modifiez pas chaque syllabe mécaniquement.",
      third4: "Lisez naturellement selon le sens et les groupes de mots ; il n'existe pas une seule suite fixe.",
    },
  },
};

function practiceMaterial(value: string) {
  const afterPrompt = value.split(/[：:]/).at(-1)?.trim() || value;
  const pinyinExpression = /[A-Za-z\u00c0-\u024f]+(?:\s*\+\s*[A-Za-z\u00c0-\u024f1-4]+)+/.exec(afterPrompt);
  return pinyinExpression?.[0] ?? afterPrompt;
}

function teacherReferenceKey(question: PowerCupQuestion): keyof QuestionCopy["teacherReference"] | null {
  if (question.subtype === "tone_placement") return "tonePlacement";
  if (question.subtype === "yi_sandhi") return "yiSandhi";
  if (question.subtype === "bu_sandhi") return "buSandhi";
  if (question.subtype === "neutral_contrast" || question.subtype === "neutral_read") return "neutral";
  if (question.subtype === "spelling_application") return "spelling";
  if (question.subtype === "third_2") return "third2";
  if (question.subtype === "third_3") return "third3";
  if (question.subtype === "third_4") return "third4";
  return null;
}

export function getPowerCupQuestionText(question: PowerCupQuestion, locale: PowerCupQuestionLocale) {
  const copy = questionCopy[locale];
  const material = practiceMaterial(question.display);
  const tone = question.toneTask ? copy.tones[question.toneTask.correctTone - 1] : "";
  let prompt = question.display;

  switch (question.subtype) {
    case "tone_placement":
      prompt = copy.tonePlacement(question.toneTask?.base ?? material, tone);
      break;
    case "yi_sandhi":
      prompt = copy.yiSandhi(question.hanzi ?? "一", material);
      break;
    case "bu_sandhi":
      prompt = copy.buSandhi(question.hanzi ?? "不", material);
      break;
    case "neutral_contrast":
      prompt = copy.neutralContrast(material);
      break;
    case "neutral_read":
      prompt = copy.neutralRead(material);
      break;
    case "spelling_application":
      prompt = copy.spelling(material);
      break;
  }

  const referenceKey = teacherReferenceKey(question);
  return {
    prompt,
    submit: copy.submit,
    toneChoices: copy.toneChoices,
    toneName: tone,
    teacherReference: referenceKey ? copy.teacherReference[referenceKey] : undefined,
  };
}

export function getPowerCupToneName(locale: PowerCupQuestionLocale, tone: 1 | 2 | 3 | 4) {
  return questionCopy[locale].tones[tone - 1];
}
