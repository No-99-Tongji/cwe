import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const source = readFileSync(resolve("app/page.tsx"), "utf8");
const requiredLocales = ["ko", "ja", "es", "fr"];
const canonicalUiTables = ["uiCopy", "uiNavText", "typingRulesCopy", "gameRulesCopy"];
const errors = [];

for (const table of canonicalUiTables) {
  const tableStart = source.indexOf(`const ${table}`);
  if (tableStart === -1) {
    errors.push(`Missing canonical locale table: ${table}`);
    continue;
  }
  const nextTable = source.indexOf("\nconst ", tableStart + 1);
  const section = source.slice(tableStart, nextTable === -1 ? source.length : nextTable);
  for (const locale of ["en", ...requiredLocales]) {
    if (!new RegExp(`\\n\\s*${locale}:`).test(section)) {
      errors.push(`Missing translation locale: ${locale}.${table}`);
    }
  }
}

// Locale-aware tables must use the UI resolver. This keeps ja/es/fr from being
// accidentally mapped back to English when a legacy zh/ko/en content table is reused.
const resolverTargets = [
  "practiceUi", "loanwordUi", "speakingUi", "presentationUi", "lessonSlideUi",
  "neutralToneUi", "toneSandhiUi", "twisterUi",
];
for (const table of resolverTargets) {
  if (!source.includes(`uiTable(${table}, uiLocale`)) {
    errors.push(`Locale resolver is not used for: ${table}`);
  }
}

if (errors.length) {
  console.error("i18n parity check failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log("i18n parity check passed: EN/KO/JA/ES/FR canonical UI tables are present.");
}
