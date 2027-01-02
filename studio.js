import { buildSteelBack, createReflectiveOverlay, lightSteelBack } from "./sign-output.js";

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
  feedback: "M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 5h10M7 13h7",
  image: "M3 4h18v16H3ZM3 16l5-5 4 4 3-3 6 6M16 8h.01",
  pointer: "M4 3 20 13l-7 1 4 6-3 2-4-7-5 5Z",
  hand: "M8 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7q0 7-7 7-4 0-6-3l-4-6q-1-3 2-2l3 3Z",
  multi: "M8 3H3v5m0 4v5h5M12 3h5v5M10 10h11v11H10Z",
  copy: "M9 9h12v12H9ZM5 15H3V3h12v2",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7",
  panelLeft: "M3 4h18v16H3ZM9 4v16",
  panelRight: "M3 4h18v16H3Zm12 0v16",
  plus: "M12 3v18M3 12h18",
  sliders: "M3 7h4m4 0h10M7 5h4v4H7Zm-4 12h10m4 0h4m-8-2h4v4h-4Z",
  letterSpacing: "M2 12 5 4l3 8M3 9h4m9 3 3-8 3 8m-5-3h4M8 18h8m-6-2-2 2 2 2m4-4 2 2-2 2",
  lineSpacing: "M3 4h18M3 20h18m-9-13v10m-2-8 2-2 2 2m-4 6 2 2 2-2",
  textWidth: "M3 4v16M21 4v16M6 12h12m-9-3-3 3 3 3m6-6 3 3-3 3",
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
    ["add-route", "路線番号", "12", "国道 道道"], ["add-roadname", "道路通称名", "石狩街道"],
    ["add-expressway", "高速道路", "E5"],
    ["add-interchange", "高速道路名＋IC名", "E1A", "高速道路番号 IC番号 インターチェンジ 併記"],
    ["add-ic", "IC名", "15", "インターチェンジ 出口番号"], ["add-noentry", "進入禁止", "−", "通行禁止"],
    ["add-from-catalog", "PDF標識", "book", "一覧"],
    ["add-image", "画像を貼り付け", "image", "写真 画像取り込み PNG JPEG WebP SVG"],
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

export function setupLibrary(loadShowcaseSigns) {
  for (const node of document.querySelectorAll("[data-icon]")) node.prepend(icon(node.dataset.icon));
  const showcase = get("showcase");
  const startScreen = get("start-screen");
  const heading = get("start-title");
  const desktop = matchMedia("(min-width: 781px)");
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const newProjectTab = get("new-project-tab");
  const savedProjectTab = get("saved-project-tab");
  let libraryScrollFrame;
  showcase.querySelector('a[href="#start-title"]').addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    cancelAnimationFrame(libraryScrollFrame);
    libraryScrollFrame = undefined;
    heading.focus({ preventScroll: true });
    const from = startScreen.scrollTop;
    const distance = heading.getBoundingClientRect().top - startScreen.getBoundingClientRect().top - 16;
    const to = Math.max(0, Math.min(from + distance, startScreen.scrollHeight - startScreen.clientHeight));
    if (motionPreference.matches) {
      startScreen.scrollTop = to;
      syncShowcaseMotion();
      return;
    }
    let startedAt;
    let lastTop = from;
    function scrollToLibrary(time) {
      libraryScrollFrame = undefined;
      if (showcase.hidden || startScreen.hidden || Math.abs(startScreen.scrollTop - lastTop) > 1) {
        syncShowcaseMotion();
        return;
      }
      startedAt ??= time;
      const progress = Math.min(1, (time - startedAt) / 650);
      const eased = progress ** 2 * (3 - 2 * progress);
      startScreen.scrollTop = from + (to - from) * eased;
      lastTop = startScreen.scrollTop;
      if (progress < 1) libraryScrollFrame = requestAnimationFrame(scrollToLibrary);
      else syncShowcaseMotion();
    }
    libraryScrollFrame = requestAnimationFrame(scrollToLibrary);
    syncShowcaseMotion();
  });
  const pageStyle = document.documentElement.style;
  let backgroundFrame;
  function updateBackground() {
    backgroundFrame = undefined;
    if (startScreen.hidden || showcase.hidden) return;
    const scroll = startScreen.scrollTop;
    const headingTop = heading.getBoundingClientRect().top - startScreen.getBoundingClientRect().top + scroll;
    const libraryInView = headingTop - scroll < startScreen.clientHeight - 24;
    startScreen.classList.toggle("library-in-view", libraryInView);
    if (newProjectTab.getAttribute("aria-selected") === "true") {
      savedProjectTab.tabIndex = desktop.matches && !libraryInView ? 0 : -1;
    }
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
  desktop.addEventListener("change", scheduleBackgroundUpdate);
  const backgroundLayout = new ResizeObserver(scheduleBackgroundUpdate);
  backgroundLayout.observe(startScreen);
  backgroundLayout.observe(showcase);
  updateBackground();
  const plate = get("showcase-plate");
  const scene = showcase.querySelector(".showcase-scene");
  const artwork = get("showcase-art");
  const spin = get("showcase-spin");
  const backs = new Map();
  let rear, drawReflection;
  const frontDuration = 3700;
  const backDuration = 2100;
  const rearMidpoint = backDuration / 2;
  const frontEase = frontDuration / backDuration - 1;
  const startProgress = 0.27;
  const frontTravel = progress => progress + frontEase * Math.sin(2 * Math.PI * progress) / (2 * Math.PI);
  const startYaw = 180 * frontTravel(startProgress) - 90;
  let signs = [];
  let selected, nextSign;
  let frame, previousTime, surfaceLoading;
  let elapsed = frontDuration * startProgress;
  let backFacing = false;
  let lastBackDraw = -Infinity;
  let lastReflectionDraw = -Infinity;
  let inView = false;
  let modelReady = false;
  let spinRequested = false;
  let playbackRate = 1;
  const pitch = -Math.asin(new DOMMatrixReadOnly(getComputedStyle(plate).transform).m32) * 180 / Math.PI;

  function showSurface(yaw, time) {
    const angle = yaw + (backFacing ? 180 : 0);
    plate.style.rotate = `y ${angle}deg`;
    if (backFacing) {
      if (rear && Math.abs(yaw) < 70 && time - lastBackDraw >= 100) {
        lightSteelBack(rear.layers, pitch, angle, true, 0.28);
        lastBackDraw = time;
      }
      return;
    }
    if (drawReflection && Math.abs(yaw) < 72 && time - lastReflectionDraw >= 1000 / 24) {
      drawReflection(pitch, yaw);
      lastReflectionDraw = time;
    }
  }

  function pickNextSign() {
    const choices = signs.filter(sign => sign !== selected);
    return choices[Math.floor(Math.random() * choices.length)] ?? selected;
  }

  function stageArtwork(sign) {
    if (sign && artwork.firstElementChild !== sign.artwork) artwork.replaceChildren(sign.artwork);
  }

  function activateSign(sign) {
    selected = sign;
    stageArtwork(sign);
    if (!sign) return;
    const ratio = sign.template.width / sign.template.height;
    const next = backs.get(ratio);
    scene.style.setProperty("--showcase-board-ratio", ratio);
    if (next === rear) return;
    if (rear) rear.element.hidden = true;
    next.element.hidden = false;
    rear = next;
  }

  function updateSurface(time) {
    frame = undefined;
    const delta = previousTime === undefined ? 0 : Math.min(time - previousTime, 200);
    previousTime = time;
    const targetRate = spinRequested ? 1.5 : 1;
    playbackRate += (targetRate - playbackRate) * (1 - Math.exp(-delta / 350));
    for (let remaining = delta; remaining > 0;) {
      const step = Math.min(remaining, 12);
      remaining -= step;
      advanceTurn(step * playbackRate);
    }
    const travel = backFacing ? elapsed / backDuration : frontTravel(elapsed / frontDuration);
    const yaw = 180 * travel - 90;
    showSurface(yaw, time);
    frame = requestAnimationFrame(updateSurface);
  }

  function rotationRate(angle) {
    const headings = [1, 2, 3, 4, 1];
    const sector = (((angle % 360) + 360) % 360) / 90;
    const index = Math.floor(sector);
    const progress = sector - index;
    const easing = progress ** 2 * (3 - 2 * progress);
    return headings[index] + (headings[index + 1] - headings[index]) * easing;
  }

  function advanceTurn(delta) {
    const duration = backFacing ? backDuration : frontDuration;
    const travel = backFacing ? elapsed / duration : frontTravel(elapsed / duration);
    const angle = 180 * travel + (backFacing ? 90 : -90);
    elapsed += delta * rotationRate(angle);
    if (backFacing && elapsed >= rearMidpoint && !nextSign) {
      nextSign = pickNextSign();
      stageArtwork(nextSign);
    }
    if (elapsed < duration) return;
    elapsed -= duration;
    backFacing = !backFacing;
    if (!backFacing) {
      activateSign(nextSign ?? selected);
      nextSign = undefined;
      spinRequested = false;
    }
  }

  function prepareBack({ width, height }) {
    const ratio = width / height;
    if (!backs.has(ratio)) {
      const element = document.createElement("div");
      element.className = "showcase-back";
      const mask = document.createElement("canvas");
      const scale = 540 / Math.max(width, height);
      mask.width = Math.max(1, Math.round(width * scale));
      mask.height = Math.max(1, Math.round(height * scale));
      mask.getContext("2d").fillRect(0, 0, mask.width, mask.height);
      const layers = buildSteelBack(element, mask, { width, height });
      lightSteelBack(layers, pitch, 180, true, 0.28);
      element.hidden = true;
      plate.append(element);
      backs.set(ratio, { element, layers });
    }
  }

  async function prepareShowcase() {
    signs = await loadShowcaseSigns();
    for (const { template } of signs) prepareBack(template);
    activateSign(pickNextSign());
    if (!selected) await artwork.querySelector("img")?.decode().catch(() => {});
    drawReflection = createReflectiveOverlay(get("showcase-gloss"), 750, 560);
    showSurface(startYaw, performance.now());
    modelReady = Boolean(rear);
    scene.classList.remove("is-loading");
    spin.disabled = !modelReady;
    syncShowcaseMotion();
  }

  function syncShowcaseMotion() {
    if (modelReady && inView && libraryScrollFrame === undefined && !motionPreference.matches) {
      frame ??= requestAnimationFrame(updateSurface);
      return;
    }
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = previousTime = undefined;
    if (motionPreference.matches) {
      elapsed = frontDuration * startProgress;
      backFacing = false;
      nextSign = undefined;
      stageArtwork(selected);
      spinRequested = false;
      playbackRate = 1;
      showSurface(startYaw, performance.now());
    }
  }

  spin.addEventListener("click", () => {
    if (motionPreference.matches) {
      activateSign(pickNextSign());
      showSurface(startYaw, performance.now());
    } else {
      spinRequested = true;
    }
  });
  motionPreference.addEventListener("change", syncShowcaseMotion);
  const fadeThreshold = 0.18;
  new IntersectionObserver(([entry]) => {
    inView = entry.intersectionRatio >= fadeThreshold;
    scene.classList.toggle("is-faded", !inView);
    if (inView) surfaceLoading ??= prepareShowcase();
    syncShowcaseMotion();
  }, { root: startScreen, threshold: [0, fadeThreshold] }).observe(scene);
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
  return () => selected;
}
