const toneMarkMap = Object.freeze({
  a: Object.freeze(["ā", "á", "ǎ", "à"]),
  o: Object.freeze(["ō", "ó", "ǒ", "ò"]),
  e: Object.freeze(["ē", "é", "ě", "è"]),
  i: Object.freeze(["ī", "í", "ǐ", "ì"]),
  u: Object.freeze(["ū", "ú", "ǔ", "ù"]),
  ü: Object.freeze(["ǖ", "ǘ", "ǚ", "ǜ"]),
});

export function normalizePinyin(value) {
  return String(value ?? "").replace(/v/gi, "ü").normalize("NFC");
}

export function chooseToneTarget(syllable) {
  const normalized = normalizePinyin(syllable);

  for (const vowel of ["a", "o", "e"]) {
    const index = normalized.indexOf(vowel);
    if (index !== -1) return index;
  }

  const iuIndex = normalized.indexOf("iu");
  if (iuIndex !== -1) return iuIndex + 1;

  const uiIndex = normalized.indexOf("ui");
  if (uiIndex !== -1) return uiIndex + 1;

  for (let index = normalized.length - 1; index >= 0; index -= 1) {
    if (["i", "u", "ü"].includes(normalized[index])) return index;
  }

  return -1;
}

export function addToneMark(syllable, tone) {
  const normalized = normalizePinyin(syllable);
  if (tone === 0 || tone === 5 || tone < 1 || tone > 4) return normalized;

  const target = chooseToneTarget(normalized);
  if (target === -1) return normalized;

  const vowel = normalized[target];
  const markedVowel = toneMarkMap[vowel]?.[tone - 1] ?? vowel;
  return `${normalized.slice(0, target)}${markedVowel}${normalized.slice(target + 1)}`.normalize("NFC");
}

export { toneMarkMap };
