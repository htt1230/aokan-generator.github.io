import { createReflectiveFace, rasterize } from "./sign-output.js";

const get = id => document.getElementById(id);
const icons = {
  home: "M3 11 12 3l9 8v10h-6v-7H9v7H3Z",
  undo: "M9 5 3 11l6 6M3 11h11a7 7 0 0 1 7 7",
  redo: "m15 5 6 6-6 6m6-6H10a7 7 0 0 0-7 7",
  cube: "m12 2 9 5v10l-9 5-9-5V7Zm-9 5 9 5 9-5m-9 5v10",
  save: "M4 3h13l4 4v14H3V3h1Zm3 0v6h9V3M7 21v-8h10v8",
  download: "M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
  book: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14",
  pointer: "M4 3 20 13l-7 1 4 6-3 2-4-7-5 5Z",
  hand: "M8 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7q0 7-7 7-4 0-6-3l-4-6q-1-3 2-2l3 3Z",
  multi: "M8 3H3v5m0 4v5h5M12 3h5v5M10 10h11v11H10Z",
  copy: "M9 9h12v12H9ZM5 15H3V3h12v2",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7",
  panelLeft: "M3 4h18v16H3ZM9 4v16",
  panelRight: "M3 4h18v16H3Zm12 0v16",
  plus: "M12 3v18M3 12h18",
  sliders: "M3 7h4m4 0h10M7 5h4v4H7Zm-4 12h10m4 0h4m-8-2h4v4h-4Z",
  layers: "m12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5",
  board: "M2 4h20v14H2Zm5 14v4m10-4v4",
  expand: "M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6",
  arrow: "M2 11h13V6l7 6-7 6v-5H2Z",
  straight: "M3 11h18v2H3Z",
  stripe: "M2 11h3v2H2Zm6 0h3v2H8Zm6 0h3v2h-3Zm6 0h2v2h-2Z",
  bridge: "M2 11h20M2 13h20M3 5l3 3h12l3-3M3 19l3-3h12l3 3",
  overpass: "M2 12h5m10 0h5M8 3v18M16 3v18M11 3v18m2-18v18",
  ring: "M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM12 2v3m0 14v3M2 12h3m14 0h3",
  cut: "M9 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM8 9l13 11M8 15 21 4",
  sketch: "M2 17q1-9 5-9t2 6q-1 5 4 1l7-11 2 2-7 10-4 2",
  tunnel: "M3 20v-9a9 9 0 0 1 18 0v9h-4v-9a5 5 0 0 0-10 0v9Z",
  car: "M3 17V9h18v8H3Zm1-8 3-5h10l3 5M5 17v3m14-3v3M6 13h2m8 0h2",
  radio: "M3 8h18v12H3Zm0 0 15-6M12 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm3-1h3m-3 3h3",
  landmark: "M2 10h13L9 4h5l8 8-8 8H9l6-6H2Z",
};
function icon(key) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "ui-icon");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", icons[key]);
  svg.append(path);
  return svg;
}

const groups = [
  ["text", "文字・地名", [
    ["add-text", "地名・ローマ字", "札幌", "地名 日本語 英語"],
    ["add-label", "単体テキスト", "Aa"], ["add-textbox", "テキスト枠", "文字", "テキストボックス"],
    ["add-enclosure", "地名の囲い", "囲"], ["add-distance", "距離表示", "300m", "km"],
  ]],
  ["road", "道路・矢印", [
    ["add-arrow", "矢印", "arrow"], ["add-road", "直線道路", "straight", "線"],
    ["draw-road", "自由描画", "sketch", "フリー 曲線 円弧"], ["split-road", "カット", "cut", "切断 分割"],
    ["add-striped-road", "しま模様", "stripe", "縞 破線"], ["add-overpass", "オーバーパス", "overpass"],
    ["add-bridge", "橋", "bridge"], ["add-roundabout", "環状交差点", "ring", "ラウンドアバウト"],
    ["add-landmark-arrow", "著名地点の矢印", "landmark"],
  ]],
  ["symbol", "標識・マーク", [
    ["add-route", "路線番号", "12", "国道 道道"], ["add-roadname", "道路通称名", "明治通り"],
    ["add-expressway", "高速道路", "E5"], ["add-noentry", "進入禁止", "−", "通行禁止"],
    ["add-from-catalog", "PDF標識", "book", "一覧"],
  ]],
  ["symbol", "施設・交通", [
    ["add-train", "鉄道", null, "電車 駅"], ["add-bus", "バス"], ["add-roadside-icon", "道の駅"],
    ["add-tunnel-icon", "トンネル", "tunnel"], ["add-car-icon", "車", "car"], ["add-radio-icon", "ラジオ", "radio"],
  ]],
];
export const searchKey = value => value.normalize("NFKC").toLowerCase()
  .replace(/(\d)の(?=\d)/g, "$1").replace(/[\s・-]/g, "");
function filterList(input, buttons, entries, empty, key, after) {
  let active = "all";
  function update() {
    const query = searchKey(input.value);
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset[key] === active));
    for (const { node, category, keywords } of entries) {
      node.hidden = (active !== "all" && category !== active) || !searchKey(keywords).includes(query);
    }
    empty.hidden = entries.some(entry => !entry.node.hidden);
    after?.();
  }
  input.addEventListener("input", () => { active = "all"; update(); });
  for (const button of buttons) button.addEventListener("click", () => {
    active = button.dataset[key];
    input.value = "";
    update();
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing) {
      const results = entries.filter(entry => !entry.node.hidden);
      if (results.length === 1) results[0].node.click();
    }
  });
  update();
}

export function setupLibrary(createShowcaseSvg) {
  for (const node of document.querySelectorAll("[data-icon]")) node.prepend(icon(node.dataset.icon));
  const showcase = get("showcase");
  const startScreen = get("start-screen");
  const heading = get("start-title");
  const pageStyle = document.documentElement.style;
  let backgroundFrame;
  function updateBackground() {
    backgroundFrame = undefined;
    if (startScreen.hidden || showcase.hidden) return;
    const scroll = startScreen.scrollTop;
    const headingTop = heading.getBoundingClientRect().top - startScreen.getBoundingClientRect().top + scroll;
    const fadeEnd = Math.max(1, headingTop - startScreen.clientHeight * 0.76);
    const progress = Math.max(0, Math.min(1, scroll / fadeEnd));
    const color = [12, 33, 61].map(channel => Math.round(channel + (255 - channel) * progress));
    pageStyle.setProperty("--landing-background", `rgb(${color.join(" ")})`);
    const inkProgress = Math.max(0, Math.min(1, (progress - 0.29) / 0.21));
    const blend = inkProgress * inkProgress * (3 - 2 * inkProgress);
    const ink = [12, 24, 41].map(channel => Math.round(255 + (channel - 255) * blend));
    const outline = Math.sin(inkProgress * Math.PI) * 0.86;
    pageStyle.setProperty("--landing-ink", `rgb(${ink.join(" ")})`);
    pageStyle.setProperty("--landing-ink-outline", `rgb(10 24 44 / ${outline.toFixed(3)})`);
  }
  function scheduleBackgroundUpdate() {
    backgroundFrame ??= requestAnimationFrame(updateBackground);
  }
  startScreen.addEventListener("scroll", scheduleBackgroundUpdate, { passive: true });
  const backgroundLayout = new ResizeObserver(scheduleBackgroundUpdate);
  backgroundLayout.observe(startScreen);
  backgroundLayout.observe(showcase);
  updateBackground();
  const plate = get("showcase-plate");
  const scene = showcase.querySelector(".showcase-scene");
  const surface = get("showcase-surface");
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  let drawSurface, surfaceFrame, surfaceLoading;
  let lastDraw = -Infinity;
  let inView = false;
  let swaying = false;
  let swayQueued = false;
  const yawOf = style => parseFloat(style.rotate.split(" ").at(-1));
  function updateSurface(time) {
    surfaceFrame = undefined;
    if (!inView || !drawSurface) return;
    const moving = !motionPreference.matches || swaying;
    if (!moving || time - lastDraw >= 1000 / 36) {
      const style = getComputedStyle(plate);
      const normal = new DOMMatrixReadOnly(style.transform);
      const pitch = -Math.asin(normal.m32) * 180 / Math.PI;
      drawSurface(pitch, yawOf(style));
      surface.hidden = false;
      lastDraw = time;
    }
    if (moving) surfaceFrame = requestAnimationFrame(updateSurface);
  }
  async function loadSurface() {
    const svg = await createShowcaseSvg();
    const { width, height } = svg.viewBox.baseVal;
    const w = 800, h = Math.round(w * height / width);
    const bitmap = document.createElement("canvas");
    await rasterize(svg, bitmap, w, h);
    drawSurface = createReflectiveFace(surface, bitmap, w, h);
    syncShowcaseMotion();
  }
  function syncShowcaseMotion() {
    showcase.classList.toggle("is-rotating", inView && !motionPreference.matches && !swaying);
    if (inView && drawSurface) surfaceFrame ??= requestAnimationFrame(updateSurface);
  }
  async function swayPlate() {
    if (swaying) {
      swayQueued = true;
      return;
    }
    swaying = true;
    syncShowcaseMotion();
    const angle = yawOf(getComputedStyle(plate));
    const oppositeAngle = angle < 0 ? 20 : -20;
    const keyframes = [angle, oppositeAngle, angle].map(yaw => ({
      rotate: `y ${yaw}deg`,
      easing: "ease-in-out",
    }));
    try {
      await plate.animate(keyframes, 1400).finished;
    } finally {
      swaying = false;
      if (swayQueued && inView) {
        swayQueued = false;
        void swayPlate();
      } else {
        swayQueued = false;
        syncShowcaseMotion();
      }
    }
  }
  get("showcase-spin").addEventListener("click", swayPlate);
  motionPreference.addEventListener("change", syncShowcaseMotion);
  const fadeThreshold = 0.18;
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    scene.classList.toggle("is-faded", entry.intersectionRatio < fadeThreshold);
    if (inView) surfaceLoading ??= loadSurface().catch(() => {});
    syncShowcaseMotion();
  }, { root: startScreen, threshold: [0, fadeThreshold] }).observe(scene);
  syncShowcaseMotion();
  const grid = document.querySelector(".tool-grid");
  const entries = [];
  for (const [category, title, tools] of groups) {
    const section = document.createElement("section");
    const heading = document.createElement("h3");
    heading.textContent = title;
    section.append(heading);
    for (const [id, label, glyph, aliases = ""] of tools) {
      const node = get(id);
      const preview = document.createElement("span");
      preview.className = "tool-preview";
      preview.setAttribute("aria-hidden", "true");
      preview.append(node.querySelector("img") ?? (icons[glyph] ? icon(glyph) : glyph));
      node.className = "tool-button";
      node.replaceChildren(preview, document.createTextNode(label));
      node.dataset.label = label;
      node.title = label;
      section.append(node);
      entries.push({ node, category, keywords: label + aliases + title });
    }
    grid.append(section);
  }
  filterList(get("tool-search"), document.querySelectorAll("[data-tool-category]"), entries, get("no-tools"), "toolCategory", () => {
    for (const section of grid.children) section.hidden = !section.querySelector("button:not([hidden])");
    grid.parentElement.scrollTop = 0;
  });
  const cards = [...get("start-choices").children].map(node => {
    const keywords = node.textContent;
    const category = /108|106-/.test(keywords) ? "direction" : /118-|119-/.test(keywords) ? "route" : "place";
    return { node, category: node.dataset.startTemplate === "blank" ? "blank" : category, keywords };
  });
  filterList(get("template-search"), document.querySelectorAll("[data-filter]"), cards, get("no-templates"), "filter");
  const menu = get("export-options"), trigger = get("export-menu");
  const ref = document.querySelector(".reference-panel");
  function showExport(open) {
    menu.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
  }
  trigger.addEventListener("click", () => showExport(menu.hidden));
  trigger.parentElement.addEventListener("focusout", event => {
    if (event.relatedTarget && !trigger.parentElement.contains(event.relatedTarget)) showExport(false);
  });
  document.addEventListener("click", event => {
    if (!trigger.contains(event.target)) showExport(false);
    if (!ref.contains(event.target) && !event.target.closest("dialog")) ref.open = false;
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.isComposing || event.target.closest("dialog, input[type=search]")) return;
    if (!menu.hidden) {
      event.stopPropagation();
      showExport(false);
      trigger.focus();
    } else if (ref.open) {
      event.stopPropagation();
      ref.open = false;
      ref.querySelector("summary").focus();
    }
  }, true);
  const toast = document.querySelector(".studio-toast");
  let timer;
  new MutationObserver(() => {
    clearTimeout(timer);
    if (toast.textContent) timer = setTimeout(() => {
      get("clipboard-status").textContent = "";
      get("project-feedback").textContent = "";
    }, 3200);
  }).observe(toast, { childList: true, subtree: true });
}
