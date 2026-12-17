import { sampleContour } from "./standard-contours.js";

function encodeSvg(file) {
  return new Blob([new XMLSerializer().serializeToString(file)], { type: "image/svg+xml;charset=utf-8" });
}

export function downloadFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function rasterize(file, canvas, width, height) {
  const image = new Image();
  file.setAttribute("width", width);
  file.setAttribute("height", height);
  const url = URL.createObjectURL(encodeSvg(file));
  try {
    image.src = url;
    await image.decode();
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, width, height);
    return context;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function setupSignOutput(get, createSvg, getSize, fileName) {
  for (const button of document.querySelectorAll("[data-close-dialog]")) {
    button.addEventListener("click", () => button.closest("dialog").close());
  }
  get("download").addEventListener("click", () => downloadFile(encodeSvg(createSvg()), fileName("svg")));
  const dialog = get("png-dialog");
  const width = get("png-width"), height = get("png-height"), lock = get("png-lock");
  const submit = get("png-submit"), error = get("png-error");
  let ratio = 1;
  let request = 0;
  const fitOther = (from, to, factor) => {
    if (lock.checked && from.valueAsNumber > 0) {
      to.value = Math.max(1, Math.round(from.valueAsNumber * factor));
    }
  };
  width.addEventListener("input", () => fitOther(width, height, 1 / ratio));
  height.addEventListener("input", () => fitOther(height, width, ratio));
  lock.addEventListener("change", () => fitOther(width, height, 1 / ratio));
  get("download-png").addEventListener("click", () => {
    const size = getSize();
    ratio = size.width / size.height;
    width.value = Math.max(1, Math.round(2400 * Math.min(1, ratio)));
    height.value = Math.max(1, Math.round(width.valueAsNumber / ratio));
    error.textContent = "";
    dialog.showModal();
  });
  dialog.addEventListener("close", () => { request++; submit.disabled = false; });
  get("png-form").addEventListener("submit", async event => {
    event.preventDefault();
    const w = width.valueAsNumber, h = height.valueAsNumber;
    if (!event.currentTarget.reportValidity() || submit.disabled) return;
    if (w * h > 32_000_000) {
      error.textContent = "幅×高さが3,200万画素以下になるよう調整してください。";
      return;
    }
    submit.disabled = true;
    error.textContent = "";
    const version = ++request;
    try {
      const file = createSvg();
      const name = fileName("png");
      const canvas = document.createElement("canvas");
      await rasterize(file, canvas, w, h);
      const png = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      if (!png) throw new Error("PNG encoding failed");
      if (version === request && dialog.open) {
        downloadFile(png, name);
        dialog.close();
      }
    } catch {
      if (version === request) error.textContent = "PNGを作成できませんでした。出力サイズを小さくして再試行してください。";
    } finally {
      if (version === request) submit.disabled = false;
    }
  });
  const openReflection = setupReflection(get);
  get("open-reflection").addEventListener("click", () => openReflection(getSize(), createSvg));
  return openReflection;
}

// Keep the prism seams and film grain fixed to the sheet while the light moves.
function filmTexture(width, height) {
  const texture = new Float32Array(width * height);
  let seed = 12345;
  for (let y = 0, p = 0; y < height; y++) {
    for (let x = 0; x < width; x++, p++) {
      const u = (x + y * 0.72) / 7;
      const v = (y - x * 0.72) / 7;
      const edge = Math.max(Math.abs(u - Math.round(u)), Math.abs(v - Math.round(v)));
      const seam = Math.max(0, (edge - 0.34) / 0.16);
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      texture[p] = 0.96 + seam * 0.13 + (seed / 4294967296 - 0.5) * 0.085;
    }
  }
  return texture;
}

function plateOutline({ width, height, plateArtwork, roadnameBase, capsuleModule }) {
  const contour = plateArtwork?.[0] ?? roadnameBase?.[0];
  if (contour) return sampleContour(contour);
  if (!capsuleModule) return [[0, 0], [width, 0], [width, height], [0, height]];
  const r = height / 2;
  return [width - r, r].flatMap((cx, half) => Array.from({ length: 49 }, (_, i) => {
    const angle = (half - 0.5 + i / 48) * Math.PI;
    return [cx + r * Math.cos(angle), r + r * Math.sin(angle)];
  }));
}

function buildMetalEdge(board, template, displayWidth) {
  const scale = displayWidth / template.width;
  const depth = Math.max(3, Math.min(12, Math.max(template.width, template.height) * scale * 0.013));
  const outline = plateOutline(template).map(point => point.map(value => value * scale));
  const walls = document.createElement("div");
  walls.className = "metal-walls";
  outline.forEach(([x, y], i) => {
    const [nextX, nextY] = outline[(i + 1) % outline.length];
    const length = Math.hypot(nextX - x, nextY - y);
    if (length < 0.001) return;
    const angle = Math.atan2(nextY - y, nextX - x);
    const wall = document.createElement("span");
    // A perpendicular face joins each contour edge at z=0 to the same edge at z=-depth.
    Object.assign(wall.style, {
      width: `${length + 0.25}px`, height: `${depth}px`, left: `${x}px`, top: `${y}px`,
      transform: `rotateZ(${angle}rad) rotateX(-90deg)`,
      backgroundColor: `hsl(210 10% ${43 + 9 * Math.cos(angle - 0.7)}%)`,
    });
    walls.append(wall);
  });
  board.querySelector(".metal-walls")?.remove();
  board.prepend(walls);
  return depth;
}

function galvanizedSheet(width, height) {
  // Jittered crystal nuclei give each zinc spangle its own diffuse brightness.
  let seed = 425;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const cell = Math.max(12, Math.max(width, height) / 52);
  const columns = Math.ceil(width / cell) + 2;
  const rows = Math.ceil(height / cell) + 2;
  const crystals = Array.from({ length: columns * rows }, (_, index) => ({
    x: (index % columns - 1 + random()) * cell,
    y: (Math.floor(index / columns) - 1 + random()) * cell,
    tone: (random() - 0.5) * 31,
  }));
  const namespace = "http://www.w3.org/2000/svg";
  const sheet = document.createElementNS(namespace, "svg");
  sheet.setAttribute("viewBox", `0 0 ${width} ${height}`);
  sheet.setAttribute("preserveAspectRatio", "none");
  crystals.forEach(({ x, y, tone }, index) => {
    let polygon = [[0, 0], [width, 0], [width, height], [0, height]];
    const row = Math.floor(index / columns), col = index % columns;
    for (let r = Math.max(0, row - 2); r < Math.min(rows, row + 3); r++) {
      for (let c = Math.max(0, col - 2); c < Math.min(columns, col + 3); c++) {
        const neighbor = crystals[r * columns + c];
        if (r * columns + c === index) continue;
        const dx = neighbor.x - x, dy = neighbor.y - y;
        const value = ([px, py]) => (px - x - dx / 2) * dx + (py - y - dy / 2) * dy;
        polygon = polygon.flatMap((point, i) => {
          const next = polygon[(i + 1) % polygon.length];
          const a = value(point), b = value(next);
          const result = a <= 0 ? [point] : [];
          if ((a <= 0) !== (b <= 0)) result.push(point.map((v, axis) => v + (next[axis] - v) * a / (a - b)));
          return result;
        });
      }
    }
    if (polygon.length < 3) return;
    const tile = document.createElementNS(namespace, "polygon");
    const value = Math.round(154 + tone - 20 * y / height);
    tile.setAttribute("fill", `rgb(${value} ${value + 8} ${value + 15})`);
    tile.setAttribute("points", polygon.map(point => point.map(v => v.toFixed(3)).join(",")).join(" "));
    sheet.append(tile);
  });
  return sheet;
}

export function buildSteelBack(board, bitmap, plate) {
  const { width, height } = bitmap;
  const clip = plateOutline(plate).map(([x, y]) => `${100 * x / plate.width}% ${100 * y / plate.height}%`).join(",");
  const sheet = galvanizedSheet(width, height);
  sheet.setAttribute("class", "steel-back");
  sheet.style.clipPath = `polygon(${clip})`;
  sheet.style.transform = "translateZ(var(--plate-back-z))";
  const highlight = document.createElement("div");
  highlight.className = "steel-highlight";
  highlight.style.clipPath = sheet.style.clipPath;
  highlight.style.transform = "translateZ(calc(var(--plate-back-z) - 0.6px))";
  board.append(sheet, highlight);

  const pixels = bitmap.getContext("2d").getImageData(0, 0, width, height).data;
  const unit = Math.min(1, width / 480, height / 350);
  const railCount = Math.max(2, Math.round(height / 205) + 1);
  const uprightCount = width < 450 ? 1 : width > 1000 && height < 500 ? 3 : 2;
  const horizontal = Array.from({ length: railCount }, (_, i) => height * (0.055 + 0.89 * i / (railCount - 1)));
  const vertical = Array.from({ length: uprightCount }, (_, i) => width * (i + 0.5) / uprightCount);

  function metal(className, x, y, w, h, z) {
    const element = document.createElement("div");
    element.className = className;
    Object.assign(element.style, {
      left: `${100 * x / width}%`, top: `${100 * y / height}%`,
      width: `${100 * w / width}%`, height: `${100 * h / height}%`,
      transform: `translateZ(calc(var(--plate-back-z) - ${z}px))`,
    });
    board.append(element);
    return element;
  }

  function channel(center, thickness, upright, z, projection) {
    const limit = upright ? height : width;
    const across = Math.max(1, Math.round(thickness / 2));
    const mid = Math.floor(center);
    const opaque = (along, offset) => {
      const x = upright ? mid + offset : along, y = upright ? along : mid + offset;
      return pixels[4 * (y * width + x) + 3] > 240;
    };
    const fits = position => opaque(position, 0) && opaque(position, -across) && opaque(position, across);
    let start = 0, end = limit - 1;
    while (start < end && !fits(start)) start++;
    while (end > start && !fits(end)) end--;
    if (end - start < 8 * unit) return null;
    const cross = center - thickness / 2;
    const part = upright ? metal("steel-channel", cross, start, thickness, end - start, z)
      : metal("steel-channel", start, cross, end - start, thickness, z);
    part.style.setProperty("--channel-depth", `${projection}px`);
    for (const side of ["top", "bottom", "left", "right", "cap"]) {
      const surface = document.createElement("span");
      surface.className = side;
      part.append(surface);
    }
    return [start, end];
  }

  for (const y of horizontal) channel(y, 17 * unit, false, 1, 5);
  for (const x of vertical) {
    const span = channel(x, 57 * unit, true, 6, 11);
    if (!span) continue;
    for (const y of horizontal.filter(y => y >= span[0] + 6 * unit && y <= span[1] - 6 * unit)) {
      for (const side of [-1, 1]) metal("steel-bolt", x + side * 17 * unit - 5 * unit, y - 5 * unit, 10 * unit, 10 * unit, 18);
    }
  }
  return { sheet, highlight };
}

export function lightSteelBack({ sheet, highlight }, pitch, yaw, light, gloss) {
  const incidence = Math.max(0, -Math.cos(pitch * Math.PI / 180) * Math.cos(yaw * Math.PI / 180));
  const brightness = 0.62 + (light ? 0.37 : 0.14) * incidence;
  const intensity = gloss * (light ? 0.72 : 0.23) * (0.45 + incidence * 0.55);
  const x = 50 + Math.sin(yaw * Math.PI / 180) * 58, y = 48 + pitch * 0.9;
  sheet.style.filter = `brightness(${brightness})`;
  highlight.style.background = `radial-gradient(ellipse at ${x}% ${y}%,
    rgb(226 239 250 / ${intensity}) 0%, rgb(194 216 231 / ${intensity * 0.35}) 23%, transparent 62%)`;
}

// Phase-shifted channels approximate dispersion along the prism rows.
const spectrum = new Float32Array(3 * 256);
for (let k = 0; k < spectrum.length; k++) {
  spectrum[k] = 0.5 + 0.5 * Math.cos((Math.floor(k / 3) / 256 - k % 3 / 3) * 2 * Math.PI);
}

export function createReflectiveFace(canvas, bitmap, w, h, lightweight = false) {
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, w, h);
  const original = context.getImageData(0, 0, w, h);
  const display = context.createImageData(w, h);
  const response = lightweight ? new Float32Array(w * h).fill(1) : filmTexture(w, h);
  display.data.set(original.data);

  return function drawSurface(pitch, yaw, light = true, glossStrength = 1) {
    if (Math.abs(yaw) > 90) return;
    const { width, height } = original;
    const source = original.data, pixels = display.data;
    // Retroreflective film returns the beam toward its source. The return falls off
    // as the sheet turns away, and the white film returns more light than colored ink.
    const angle = Math.hypot(pitch + 3, yaw - 2);
    const beam = light ? 0.62 * Math.exp(-Math.pow(angle / 46, 1.7)) : 0;
    const ambient = 0.29 + 0.1 * Math.cos(angle * Math.PI / 180);
    const extent = Math.max(width, height);
    const centerX = width * (0.54 - yaw / 100);
    const centerY = height * (0.48 + pitch / 80);
    const phase = yaw * 0.06 + pitch * 0.04;
    for (let y = 0, i = 0; y < height; y++) {
      const dy = (y - centerY) / extent;
      const row = y / 22;
      const band = row - Math.floor(row) < 0.48 ? 1 : 0;
      for (let x = 0; x < width; x++, i += 4) {
        if (!source[i + 3]) continue;
        const dx = (x - centerX) / extent;
        const radius2 = dx * dx + dy * dy;
        const grain = response[i / 4];
        const returnLight = beam * grain / (1 + 1.35 * radius2);
        const gain = ambient + returnLight * (1.12 - 0.12 * band);
        const gloss = glossStrength * beam * (170 / (1 + 250 * radius2) ** 2 + 23 / (1 + 38 * radius2));
        const halo = beam * (0.18 + band * 0.82) * 97 /
          (1 + 95 * dy * dy + 18 * (dx + 0.18) ** 2);
        const hue = (Math.floor((dx * 4 + dy * 2.7 + phase + Math.floor(row) * 0.08) * 256) & 255) * 3;
        const scatter = (grain - 1) * (12 + 75 * beam);
        for (let channel = 0; channel < 3; channel++) {
          pixels[i + channel] = source[i + channel] * gain + scatter +
            grain * (gloss + halo * (0.28 + 0.5 * (spectrum[hue + channel] - 0.5)));
        }
      }
    }
    context.putImageData(display, 0, 0);
  };
}

function setupReflection(get) {
  const dialog = get("reflection-dialog"), stage = get("reflection-stage"), face = get("reflection-face");
  const board = get("reflection-board");
  const scene = get("reflection-scene"), input = get("reflection-input");
  const light = get("reflection-light"), status = get("reflection-status");
  const qualityButton = get("reflection-quality"), lightweightButton = get("reflection-lightweight");
  const frontGloss = get("reflection-front-gloss"), backGloss = get("reflection-back-gloss");
  let pitch = 0, yaw = 0, drag, drawFace, frame, lightingTimer;
  let generation = 0;
  let ratio = 1;
  let backLayers, bitmap, plate;
  let zoom = 1, lightweight = false;

  function updatePerspective(width) {
    const height = width / ratio;
    const nearEdgeRoom = zoom * Math.hypot(width, height) * 0.72;
    scene.style.perspective = `${Math.max(1000, width * 1.8, height * 1.8, nearEdgeRoom)}px`;
  }

  function resizeFace() {
    const width = Math.min(stage.clientWidth * 0.76, stage.clientHeight * 0.74 * ratio);
    board.style.width = `${width}px`;
    board.style.height = `${width / ratio}px`;
    updatePerspective(width);
    if (bitmap && plate && width > 0) {
      const depth = buildMetalEdge(board, plate, width);
      board.style.setProperty("--plate-back-z", `${-depth}px`);
      backLayers ??= buildSteelBack(board, bitmap, plate);
      update();
    }
  }
  new ResizeObserver(resizeFace).observe(stage);

  function draw() {
    frame = undefined;
    board.style.transform = `scale(${zoom}) rotateX(${pitch}deg) rotateY(${yaw}deg)`;
  }

  function drawLighting() {
    lightingTimer = undefined;
    if (drag && zoom >= 2) return;
    if (backLayers) {
      lightSteelBack(backLayers, pitch, yaw, light.checked, backGloss.valueAsNumber / 100);
    }
    drawFace?.(pitch, yaw, light.checked, frontGloss.valueAsNumber / 50);
  }

  function update(updateLighting = true) {
    frame ??= requestAnimationFrame(draw);
    if (updateLighting && (!drag || zoom < 2)) lightingTimer ??= setTimeout(drawLighting, 1000 / 30);
  }

  function tilt(x, y) {
    pitch = Math.max(-65, Math.min(65, x));
    yaw = y - 360 * Math.floor((y + 180) / 360);
    update();
  }

  function prepareFace() {
    const scale = lightweight ? 0.4 : 1;
    const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale));
    drawFace = createReflectiveFace(face, bitmap, w, h, lightweight);
    update();
  }

  for (const [button, lowResolution] of [[qualityButton, false], [lightweightButton, true]]) {
    button.addEventListener("click", () => {
      if (lightweight === lowResolution) return;
      lightweight = lowResolution;
      qualityButton.setAttribute("aria-pressed", String(!lightweight));
      lightweightButton.setAttribute("aria-pressed", String(lightweight));
      if (bitmap) prepareFace();
    });
  }

  async function openReflection(template, createSvg) {
    if (dialog.open) return;
    const version = ++generation;
    const { width, height } = template;
    const scale = 1200 / Math.max(width, height);
    ratio = width / height;
    zoom = 1;
    drawFace = null;
    board.hidden = true;
    status.textContent = "プレビューを準備しています。";
    dialog.showModal();
    stage.focus();
    resizeFace();
    tilt(12, -23);
    try {
      const surface = document.createElement("canvas");
      const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
      const artwork = await createSvg();
      if (version !== generation || !dialog.open) return;
      await rasterize(artwork, surface, w, h);
      if (version !== generation || !dialog.open) return;
      bitmap = surface;
      prepareFace();
      plate = template;
      resizeFace();
      board.hidden = false;
      status.textContent = "";
      update();
    } catch {
      if (version === generation) status.textContent = "プレビューを表示できませんでした。";
    }
  }
  dialog.addEventListener("close", () => {
    generation++;
    drag = undefined;
    clearTimeout(lightingTimer);
    lightingTimer = undefined;
    drawFace = null;
    backLayers = bitmap = plate = null;
    board.replaceChildren(face);
  });
  light.addEventListener("change", update);
  frontGloss.addEventListener("input", update);
  backGloss.addEventListener("input", update);
  get("reflection-back").addEventListener("click", () => tilt(0, 180));
  get("reflection-reset").addEventListener("click", () => tilt(0, 0));
  input.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    stage.focus({ preventScroll: true });
    input.setPointerCapture(event.pointerId);
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
  });
  input.addEventListener("pointermove", event => {
    if (drag?.pointer === event.pointerId) {
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      drag.x = event.clientX;
      drag.y = event.clientY;
      tilt(pitch - dy * 0.35, yaw + dx * 0.35);
    }
  });
  function endDrag(event) {
    if (drag?.pointer !== event.pointerId) return;
    drag = undefined;
    update();
  }
  input.addEventListener("pointerup", endDrag);
  input.addEventListener("pointercancel", endDrag);
  input.addEventListener("lostpointercapture", endDrag);
  function changeZoom(factor) {
    const next = Math.max(0.45, Math.min(3, zoom * factor));
    if (next === zoom) return;
    zoom = next;
    updatePerspective(board.clientWidth);
    update(false);
  }
  stage.addEventListener("wheel", event => {
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1);
    changeZoom(Math.exp(-pixels * 0.0015));
  }, { passive: false });
  stage.addEventListener("keydown", event => {
    if (["+", "=", "-"].includes(event.key)) {
      event.preventDefault();
      changeZoom(event.key === "-" ? 1 / 1.15 : 1.15);
      return;
    }
    const step = { ArrowUp: [-5, 0], ArrowDown: [5, 0], ArrowLeft: [0, -5], ArrowRight: [0, 5] }[event.key];
    if (!step) return;
    event.preventDefault();
    tilt(pitch + step[0], yaw + step[1]);
  });
  return openReflection;
}
