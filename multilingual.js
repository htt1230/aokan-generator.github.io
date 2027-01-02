// The regional outlines are the unmodified Regular faces in
// https://github.com/notofonts/noto-cjk/tree/main/Sans/SubsetOTF (SIL OFL 1.1).
// Only the local asset URL is fetched. Sign text never leaves the browser.
const fonts = {
  ko: ["NotoSansKR-Regular.otf", "韓国語"],
  "zh-Hans": ["NotoSansSC-Regular.otf", "簡体字"],
  "zh-Hant": ["NotoSansTC-Regular.otf", "繁体字"],
  ru: ["pdf/fonts/LiberationSans-Regular.ttf", "キリル文字"],
};
const cache = new Map();
const requested = new Set();
let redraw;

export function onLanguageFontChange(callback) {
  redraw = callback;
}

async function loadFace(language, entry) {
  try {
    const url = new URL("./assets/" + fonts[language][0], import.meta.url);
    const response = await fetch(url);
    if (!response.ok) throw new Error("Font HTTP " + response.status);
    entry.face = window.opentype.parse(await response.arrayBuffer(), { lowMemory: true });
  } catch (error) {
    entry.failed = true;
    console.warn("Could not load " + fonts[language][0], error);
  }
  redraw?.();
}

function regionalFace(language) {
  let entry = cache.get(language);
  if (!entry) {
    entry = {};
    cache.set(language, entry);
    loadFace(language, entry);
  }
  if (!entry.face) requested.add(language);
  return entry.face;
}

// Read once after laying out the board. A failed request for a previous
// project should not affect export or the status of the current project.
export function languageFontStatus() {
  const unavailable = [...requested].filter(key => !cache.get(key).face);
  requested.clear();
  const failed = unavailable.filter(key => cache.get(key).failed);
  if (failed.length) return failed.map(key => fonts[key][1]).join("・") +
    "の書体を読み込めませんでした。再読み込みしてください。";
  return unavailable.length ? unavailable.map(key => fonts[key][1]).join("・") + "の書体を読み込んでいます。" : "";
}

const han = /\p{Script=Han}/u;
const kana = /[\p{Script=Hiragana}\p{Script=Katakana}ー]/u;
const hangul = /\p{Script=Hangul}/u;
const cyrillic = /\p{Script=Cyrillic}/u;

// Use the same lookup for measuring runs, tracing paths and detecting
// missing characters. Never silently substitute Japanese for a requested
// regional Han form while its font is still loading.
export function characterFace(char, preferred, japanese, language) {
  if (hangul.test(char)) return regionalFace("ko");
  if (cyrillic.test(char)) return regionalFace("ru");
  if (kana.test(char)) return japanese;
  if (!han.test(char)) return preferred;
  if (language === "zh-Hans" || language === "zh-Hant" || language === "ko") {
    return regionalFace(language);
  }
  if (!japanese || japanese.charToGlyphIndex(char)) return japanese;
  const simplified = regionalFace("zh-Hans");
  return simplified && !simplified.charToGlyphIndex(char) ? regionalFace("zh-Hant") : simplified;
}

export function referenceGlyph(char, standard) {
  if (hangul.test(char)) return "한";
  if (cyrillic.test(char)) return "М";
  if (han.test(char) || kana.test(char)) return "国";
  return standard;
}
