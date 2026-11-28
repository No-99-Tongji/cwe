import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const questionBankUrl = new URL("../app/games/power-cup/data/question-bank-v4.design.json", import.meta.url);
const engineUrl = new URL("../app/games/power-cup/power-cup-engine.ts", import.meta.url);
const i18nUrl = new URL("../app/games/power-cup/question-i18n.ts", import.meta.url);
const componentUrl = new URL("../app/games/power-cup/PinyinPowerCupV3.tsx", import.meta.url);
const questionBank = await readFile(questionBankUrl, "utf8");
const engineSource = (await readFile(engineUrl, "utf8")).replace(
  'import questionBankV4 from "./data/question-bank-v4.design.json";',
  `const questionBankV4 = ${questionBank} as const;`,
);
const engineSourceForTest = ts.transpileModule(engineSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const engine = await import(`data:text/javascript;base64,${Buffer.from(engineSourceForTest).toString("base64")}`);

const i18nSource = await readFile(i18nUrl, "utf8");
const i18nCompiled = ts.transpileModule(i18nSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const i18nModule = { exports: {} };
new Function("exports", "module", i18nCompiled)(i18nModule.exports, i18nModule);
const { getPowerCupQuestionText, getPowerCupToneName } = i18nModule.exports;

const locales = ["zh", "en", "ko", "ja", "es", "fr"];
const expectedTones = {
  zh: ["第一声", "第二声", "第三声", "第四声"],
  en: ["1st tone", "2nd tone", "3rd tone", "4th tone"],
  ko: ["1성", "2성", "3성", "4성"],
  ja: ["第1声", "第2声", "第3声", "第4声"],
  es: ["primer tono", "segundo tono", "tercer tono", "cuarto tono"],
  fr: ["premier ton", "deuxième ton", "troisième ton", "quatrième ton"],
};
const chineseInstruction = /给[“\"]|里的|标调|连读|读一读|比较|注意轻声|把它拼成|正确音节|并读出来/;

assert.equal(engine.powerCupQuestions.length, 251, "the V4 candidate bank must remain intact");
for (const locale of locales) {
  for (const [index, expected] of expectedTones[locale].entries()) {
    assert.equal(getPowerCupToneName(locale, index + 1), expected, `${locale} tone ${index + 1} must be localized`);
  }

  for (const question of engine.powerCupQuestions) {
    const text = getPowerCupQuestionText(question, locale);
    assert.ok(text.prompt.trim(), `${locale} prompt is required for ${question.id}`);
    assert.ok(text.submit.trim(), `${locale} submit label is required for ${question.id}`);
    assert.ok(text.toneChoices.trim(), `${locale} tone control label is required for ${question.id}`);

    if (question.kind === "read") {
      assert.equal(text.prompt, question.display, `${locale} must preserve reading material for ${question.id}`);
    }
    if (locale !== "zh" && locale !== "ja" && question.kind === "apply") {
      assert.doesNotMatch(text.prompt, chineseInstruction, `${locale} must not expose a Chinese instruction for ${question.id}`);
    }
    if (question.subtype === "tone_placement") {
      assert.equal(text.prompt, `${question.toneTask.base} + ${expectedTones[locale][question.toneTask.correctTone - 1]}`, `${locale} tone prompt must retain only the untoned base for ${question.id}`);
      assert.notEqual(text.prompt, question.toneTask.display, `${locale} tone prompt must not reveal the answer for ${question.id}`);
    }
  }
}

const componentSource = await readFile(componentUrl, "utf8");
assert.match(componentSource, /getPowerCupQuestionText\(question, uiLocale\)/, "the question card must use the locale-aware text helper");
assert.match(componentSource, /getPowerCupToneName\(uiLocale, tone\)/, "tone choices must expose localized names");
assert.doesNotMatch(componentSource, /onClick=\{submitToneAnswer\}>\{question\.toneTask\.display\}/, "the tone submit control must not reveal the correct pronunciation");

console.log("Power Cup question i18n checks passed: 251 cards, six locales, prompts, tone names, and answer concealment.");
