import { board, directions, frames, templates } from "./templates.js";
import { shields } from "./route-art.js";
import { constrain, drawSign, onBoard, svgNode, textBlocks, usesLatinFont, warningsFor } from "./sign.js";

const storageKey = "aokan-generator:v1";
const byId = id => document.getElementById(id);
const controls = {
  template: byId("template"), stage: byId("stage"), directions: byId("directions"),
  frame: byId("frame"),
  place: byId("place"), roman: byId("roman"), route: byId("route"), number: byId("number"),
  numberSize: byId("number-size"),
  dx: byId("offset-x"), dy: byId("offset-y"), reset: byId("reset"), download: byId("download"),
  fontStatus: byId("font-status"), selectionStatus: byId("selection-status"),
  arialLoader: byId("arial-loader"), arialLocal: byId("arial-local"),
  arialFile: byId("arial-file"), arialError: byId("arial-error"),
};
const has = (items, key) => Object.hasOwn(items, key);

function normalizeNumber(value, route) {
  const limit = shields[route]?.digits ?? 4;
  return value.replace(/[０-９]/g, char => String(char.charCodeAt(0) - 0xff10))
    .replace(/[^0-9]/g, "").slice(0, limit);
}

function normalizeNumberSize(value) {
  if (!Number.isFinite(value)) return 100;
  const { min, max } = controls.numberSize;
  return Math.max(Number(min), Math.min(Number(max), Math.round(value)));
}

function restore() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    // The editor also works when browser storage is unavailable.
  }
  const values = Object.fromEntries(Object.keys(templates).map(id => [
    id, Object.fromEntries(Object.entries(directions).map(([key, defaults]) => {
      const entry = saved?.values?.[id]?.[key];
      const route = has(shields, entry?.route) || entry?.route === "none" ? entry.route : defaults.route;
      return [key, {
        place: typeof entry?.place === "string" ? entry.place : defaults.place,
        roman: typeof entry?.roman === "string" ? entry.roman : defaults.roman,
        route,
        number: normalizeNumber(typeof entry?.number === "string" ? entry.number : defaults.number, route),
        numberSize: normalizeNumberSize(entry?.numberSize),
        dx: Number.isSafeInteger(entry?.dx) ? entry.dx : 0,
        dy: Number.isSafeInteger(entry?.dy) ? entry.dy : 0,
      }];
    })),
  ]));
  return {
    id: has(templates, saved?.id) ? saved.id : "advance",
    frame: has(frames, saved?.frame) ? saved.frame : "line",
    selected: has(directions, saved?.selected) ? saved.selected : "straight",
    values,
  };
}

const state = restore();
const currentTemplate = () => templates[state.id];
const currentValues = () => state.values[state.id];
const currentEntry = () => currentValues()[state.selected];
let font;
let bundledLatin;
let arial;
let fontsLoading = true;
const latinFont = () => arial ?? bundledLatin;
let blocks;
let drag;

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Storage can be disabled or full. Keep editing in memory.
  }
}

const svg = svgNode("svg", { "aria-label": "標識プレビュー。矢印キーで選択中の文字を移動", tabindex: "0" });
controls.stage.append(svg);
const directionButtons = {};
for (const [key, { label }] of Object.entries(directions)) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", () => selectDirection(key));
  controls.directions.append(button);
  directionButtons[key] = button;
}
for (const [key, { name, code }] of Object.entries(templates)) {
  controls.template.add(new Option(`${name}（${code}）`, key));
}
for (const [key, { label }] of Object.entries(frames)) {
  controls.frame.add(new Option(label, key));
}

function syncPosition() {
  const { dx, dy } = currentEntry();
  controls.dx.value = dx;
  controls.dy.value = dy;
}

function syncFields() {
  const entry = currentEntry();
  controls.template.value = state.id;
  controls.frame.value = state.frame;
  for (const [key, button] of Object.entries(directionButtons)) {
    button.setAttribute("aria-pressed", String(state.selected === key));
  }
  for (const key of ["place", "roman", "route", "number"]) controls[key].value = entry[key];
  controls.number.disabled = entry.route === "none";
  controls.numberSize.value = entry.numberSize;
  controls.numberSize.disabled = controls.number.disabled || !entry.number;
  syncPosition();
}

function selectDirection(key) {
  state.selected = key;
  syncFields();
  refresh();
}

function boxRect(box, padding, attributes) {
  return svgNode("rect", {
    x: box.x1 - padding, y: box.y1 - padding,
    width: box.x2 - box.x1 + padding * 2, height: box.y2 - box.y1 + padding * 2,
    ...attributes,
  });
}

function render() {
  const template = currentTemplate();
  const values = currentValues();
  const latin = latinFont() ?? font;
  blocks = textBlocks(template, values, font, latin);
  const { defs, painted, obstacles } = drawSign(template, values, blocks, latin, frames[state.frame]);
  svg.setAttribute("viewBox", `0 0 ${board.width} ${template.height}`);
  svg.setAttribute("width", board.width);
  svg.setAttribute("height", template.height);
  svg.setAttribute("aria-label", `標識プレビュー。矢印キーで${directions[state.selected].label}の文字を移動`);
  svg.style.aspectRatio = `${board.width} / ${template.height}`;
  const selected = blocks[state.selected];
  const hitTargets = Object.entries(blocks).map(([key, { box }]) => boxRect(box, 15, {
    fill: "transparent", class: "text-target", "data-direction": key,
  }));
  const frame = boxRect(selected.box, 23, {
    fill: "none", stroke: "#8ee8ff", "stroke-width": 2, "vector-effect": "non-scaling-stroke",
    "stroke-dasharray": "5 4", "pointer-events": "none", rx: 12,
  });
  const overlay = svgNode("g", { "clip-path": "url(#board-clip)", "aria-hidden": "true" }, [frame, ...hitTargets]);
  svg.replaceChildren(defs, painted, overlay);
  byId("sign-code").textContent = template.code;
  byId("dimensions").textContent = `${board.width.toLocaleString("ja-JP")} × ${template.height.toLocaleString("ja-JP")} mm`;
  const invalid = Object.entries(blocks).filter(([, block]) => block.unsupported.length || (block.hasText && !onBoard(block.box, template.height)));
  const missingLatin = !latinFont() && usesLatinFont(template, values);
  controls.download.disabled = !font || missingLatin || invalid.length > 0;
  controls.arialLoader.hidden = !font;
  byId("latin-font-name").textContent = arial ? "Arial Bold" : bundledLatin ? "Liberation Sans Bold" : "";
  controls.reset.disabled = currentEntry().dx === 0 && currentEntry().dy === 0;
  controls.selectionStatus.textContent = font ? warningsFor(state.selected, template, blocks, obstacles) : "";
  if (!font || missingLatin) {
    controls.fontStatus.textContent = fontsLoading
      ? "書体を読み込んでいます。"
      : `${!font ? "日本語" : "英数字"}の書体を読み込めませんでした。ページを再読み込みしてください。`;
  } else {
    controls.fontStatus.textContent = invalid.length
      ? `${invalid.map(([key]) => directions[key].label).join("・")}の文字を調整すると、SVGを保存できます。`
      : "";
  }
}

function refresh() {
  render();
  persist();
}

controls.template.addEventListener("change", () => {
  state.id = controls.template.value;
  syncFields();
  refresh();
});
controls.frame.addEventListener("change", () => {
  state.frame = controls.frame.value;
  refresh();
});
for (const key of ["place", "roman"]) {
  controls[key].addEventListener("input", () => {
    currentEntry()[key] = controls[key].value;
    refresh();
  });
}
controls.route.addEventListener("change", () => {
  const entry = currentEntry();
  entry.route = controls.route.value;
  entry.number = normalizeNumber(entry.number, entry.route);
  syncFields();
  refresh();
});
controls.number.addEventListener("input", event => {
  if (!event.isComposing) updateNumber();
});
controls.number.addEventListener("compositionend", updateNumber);
controls.numberSize.addEventListener("input", () => {
  const value = controls.numberSize.valueAsNumber;
  if (!Number.isFinite(value)) return;
  currentEntry().numberSize = normalizeNumberSize(value);
  refresh();
});
controls.numberSize.addEventListener("blur", () => {
  controls.numberSize.value = currentEntry().numberSize;
});

function updateNumber() {
  const input = controls.number;
  const position = input.selectionStart;
  const raw = input.value;
  const entry = currentEntry();
  entry.number = normalizeNumber(raw, entry.route);
  if (raw !== entry.number) {
    input.value = entry.number;
    const caret = normalizeNumber(raw.slice(0, position), entry.route).length;
    input.setSelectionRange(caret, caret);
  }
  controls.numberSize.disabled = controls.number.disabled || !entry.number;
  refresh();
}

function move(dx, dy, updateFields = true) {
  const entry = currentEntry();
  Object.assign(entry, constrain(blocks[state.selected].bounds, currentTemplate().height, dx, dy));
  if (updateFields) syncPosition();
  refresh();
}

for (const key of ["dx", "dy"]) {
  controls[key].addEventListener("input", () => {
    const value = controls[key].valueAsNumber;
    if (!Number.isFinite(value)) return;
    const position = { ...currentEntry(), [key]: value };
    move(position.dx, position.dy, false);
  });
  controls[key].addEventListener("change", syncPosition);
  controls[key].addEventListener("blur", syncPosition);
}
controls.reset.addEventListener("click", () => {
  Object.assign(currentEntry(), { dx: 0, dy: 0 });
  syncPosition();
  refresh();
});

function pointerPosition(event) {
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
}

svg.addEventListener("pointerdown", event => {
  const key = event.target.dataset.direction;
  if (!key || !event.isPrimary || event.button !== 0 || drag) return;
  event.preventDefault();
  svg.focus({ preventScroll: true });
  selectDirection(key);
  const { dx, dy } = currentEntry();
  drag = { pointer: event.pointerId, start: pointerPosition(event), dx, dy };
  svg.setPointerCapture(event.pointerId);
  controls.stage.classList.add("dragging");
});
svg.addEventListener("pointermove", event => {
  if (drag?.pointer !== event.pointerId) return;
  const { x, y } = pointerPosition(event);
  move(drag.dx + x - drag.start.x, drag.dy + y - drag.start.y);
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  svg.addEventListener(type, event => {
    if (drag?.pointer !== event.pointerId) return;
    drag = null;
    controls.stage.classList.remove("dragging");
  });
}
svg.addEventListener("keydown", event => {
  const deltas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (!has(deltas, event.key)) return;
  event.preventDefault();
  const [x, y] = deltas[event.key];
  const step = event.shiftKey ? 10 : 1;
  const { dx, dy } = currentEntry();
  move(dx + x * step, dy + y * step);
});

controls.download.addEventListener("click", () => {
  if (controls.download.disabled) return;
  const template = currentTemplate();
  const { defs, painted } = drawSign(template, currentValues(), blocks, latinFont(), frames[state.frame]);
  const file = svgNode("svg", {
    viewBox: `0 0 ${board.width} ${template.height}`,
    width: `${board.width}mm`, height: `${template.height}mm`,
  }, [defs, painted]);
  const xml = new XMLSerializer().serializeToString(file);
  const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `aokan-${state.id}.svg`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

async function loadArial(getFile, errorMessage) {
  controls.arialError.textContent = "";
  controls.arialFile.disabled = true;
  controls.arialLocal.disabled = true;
  try {
    const file = await getFile();
    if (!file) throw new Error("Arial Bold not found");
    const face = window.opentype.parse(await file.arrayBuffer());
    const names = face.names.preferredFamily ?? face.names.fontFamily;
    const os2 = face.tables.os2;
    if (!Object.values(names ?? {}).includes("Arial") || os2?.usWeightClass !== 700 ||
        (os2.fsSelection & 1) || !face.charToGlyphIndex("H") || !face.charToGlyphIndex("0")) {
      controls.arialError.textContent = "Arial Bold（700）のファイルを選んでください。";
      return;
    }
    arial = face;
    render();
  } catch {
    controls.arialError.textContent = errorMessage;
  } finally {
    controls.arialFile.value = "";
    controls.arialFile.disabled = false;
    controls.arialLocal.disabled = false;
  }
}

controls.arialLocal.hidden = typeof window.queryLocalFonts !== "function";
controls.arialLocal.addEventListener("click", () => {
  loadArial(async () => {
    const [face] = await window.queryLocalFonts({ postscriptNames: ["Arial-BoldMT"] });
    return face?.blob();
  }, "端末の Arial Bold を読み込めませんでした。ファイルを選択してください。");
});
controls.arialFile.addEventListener("change", () => {
  const [file] = controls.arialFile.files;
  if (file) loadArial(() => file, "ファイルを開けませんでした。Arial Bold の TTF または OTF を選んでください。");
});

syncFields();
render();

async function bundledFont(file) {
  const response = await fetch(new URL(`./assets/${file}`, import.meta.url));
  if (!response.ok) throw new Error(`Font HTTP ${response.status}`);
  return window.opentype.parse(await response.arrayBuffer());
}

function applyFootlessOne(face) {
  const one = face.charToGlyph("1");
  const height = one.getBoundingBox().y2;
  const unit = height / 200;
  const left = (one.advanceWidth - 78 * unit) / 2;
  const x = coordinate => left + coordinate * unit;
  const y = coordinate => coordinate * unit;
  // Use the hand-drawn 1 from the route reference, retaining the font's advance.
  const outline = new window.opentype.Path();
  outline.unitsPerEm = face.unitsPerEm;
  outline.moveTo(x(0), y(159));
  outline.curveTo(x(26), y(160), x(43), y(175), x(47), y(200));
  outline.lineTo(x(78), y(200));
  outline.lineTo(x(78), 0);
  outline.lineTo(x(39), 0);
  outline.lineTo(x(39), y(128));
  outline.lineTo(x(0), y(128));
  outline.closePath();
  one.path = outline;
  return face;
}

const [japaneseResult, latinResult] = await Promise.allSettled([
  bundledFont("MPLUSRounded1c-Regular.ttf"),
  bundledFont("LiberationSans-Bold.ttf").then(applyFootlessOne),
]);
font = japaneseResult.value;
bundledLatin = latinResult.value;
fontsLoading = false;
render();
