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

async function rasterize(file, canvas, width, height) {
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
  setupReflection(get, createSvg, getSize);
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

function buildMetalEdge(board, bitmap) {
  // A single alpha mask also follows the pointed ends and curved edges of shaped plates.
  board.style.setProperty("--silhouette", `url("${bitmap.toDataURL()}")`);
  const rim = document.createElement("canvas");
  const { width, height } = bitmap;
  rim.width = width;
  rim.height = height;
  const mask = rim.getContext("2d");
  mask.drawImage(bitmap, 0, 0);
  mask.globalCompositeOperation = "destination-out";
  const inset = Math.min(5, Math.min(width, height) / 8);
  mask.drawImage(bitmap, inset, inset, width - 2 * inset, height - 2 * inset);
  board.style.setProperty("--edge-mask", `url("${rim.toDataURL()}")`);
  const depth = Math.max(6, Math.min(14, Math.max(board.clientWidth, board.clientHeight) * 0.026));
  const layers = [];
  for (let i = 16; i > 0; i--) {
    const slice = document.createElement("div");
    slice.className = "metal-layer";
    slice.style.transform = `translateZ(${-depth * i / 16}px)`;
    const tone = i <= 2 ? 78 - i * 4 : i >= 14 ? 55 + (i - 14) * 6 : 46 + 7 * Math.cos(i * 0.6);
    slice.style.background = `repeating-linear-gradient(17deg, #edf4ff21 0 1px, #151e2a25 1px 2px, transparent 2px 5px),
      linear-gradient(var(--edge-light-angle, 135deg), hsl(212 12% ${tone + 11}%), hsl(215 10% ${tone - 12}%) 60%, hsl(210 10% ${tone + 5}%))`;
    layers.push(slice);
  }
  board.prepend(...layers);
  return depth;
}

function galvanizedSheet(ctx, width, height) {
  // Jittered crystal nuclei give each zinc spangle its own diffuse brightness.
  let seed = 425;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const cell = 24;
  const columns = Math.ceil(width / cell) + 2;
  const rows = Math.ceil(height / cell) + 2;
  const crystals = Array.from({ length: columns * rows }, (_, index) => ({
    x: (index % columns - 1 + random()) * cell,
    y: (Math.floor(index / columns) - 1 + random()) * cell,
    tone: (random() - 0.5) * 31,
  }));
  const sheet = ctx.createImageData(width, height);
  for (let y = 0, i = 0; y < height; y++) {
    const row = Math.floor(y / cell) * columns;
    for (let x = 0; x < width; x++, i += 4) {
      const start = row + Math.floor(x / cell);
      const px = x + 1.6 * Math.sin(y / 5) + random();
      const py = y + 1.2 * Math.sin(x / 4) + random();
      let nearest = Infinity, tone = 0;
      for (let j = start; j <= start + 2 * columns; j += columns) {
        for (let k = j; k < j + 3; k++) {
          const crystal = crystals[k];
          const distance = (px - crystal.x) ** 2 + (py - crystal.y) ** 2;
          if (distance < nearest) {
            nearest = distance;
            tone = crystal.tone;
          }
        }
      }
      const value = 145 + tone + (random() - 0.5) * 33 - 27 * y / height;
      sheet.data[i] = value;
      sheet.data[i + 1] = value + 8;
      sheet.data[i + 2] = value + 15;
      sheet.data[i + 3] = 255;
    }
  }
  ctx.putImageData(sheet, 0, 0);
}

function buildSteelBack(board, bitmap, depth) {
  const { width, height } = bitmap;
  const sheet = document.createElement("canvas");
  sheet.width = width;
  sheet.height = height;
  sheet.className = "steel-back";
  sheet.style.transform = `translateZ(${-depth - 0.3}px)`;
  galvanizedSheet(sheet.getContext("2d"), width, height);
  const highlight = document.createElement("div");
  highlight.className = "steel-highlight";
  highlight.style.transform = `translateZ(${-depth - 0.6}px)`;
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
      transform: `translateZ(${-depth - z}px)`,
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

function setupReflection(get, createSvg, getSize) {
  const dialog = get("reflection-dialog"), stage = get("reflection-stage"), face = get("reflection-face");
  const board = get("reflection-board");
  const light = get("reflection-light"), status = get("reflection-status");
  const qualityButton = get("reflection-quality"), lightweightButton = get("reflection-lightweight");
  const frontGloss = get("reflection-front-gloss"), backGloss = get("reflection-back-gloss");
  let pitch = 0, yaw = 0, drag, context, original, display, response, frame;
  let generation = 0;
  let ratio = 1;
  let backLayers, bitmap, depth;
  let zoom = 1, lightweight = false;
  // Phase-shifted channels approximate dispersion along the prism rows.
  const spectrum = new Float32Array(3 * 256);
  for (let k = 0; k < spectrum.length; k++) {
    spectrum[k] = 0.5 + 0.5 * Math.cos((Math.floor(k / 3) / 256 - k % 3 / 3) * 2 * Math.PI);
  }

  function resizeFace() {
    const width = Math.min(stage.clientWidth * 0.76, stage.clientHeight * 0.74 * ratio);
    board.style.width = `${width}px`;
    board.style.height = `${width / ratio}px`;
    stage.style.perspective = `${Math.max(1000, width * 1.8, width / ratio * 1.8)}px`;
  }
  new ResizeObserver(resizeFace).observe(stage);

  function draw() {
    frame = undefined;
    board.style.transform = `scale(${zoom}) rotateX(${pitch}deg) rotateY(${yaw}deg)`;
    board.style.setProperty("--edge-light-angle", `${135 - yaw / 3 + pitch / 2}deg`);
    if (!original) return;
    const reversed = Math.abs(yaw) > 90;
    board.classList.toggle("is-reversed", reversed);
    if (reversed) {
      backLayers ??= buildSteelBack(board, bitmap, depth);
      const incidence = Math.cos(pitch * Math.PI / 180) * -Math.cos(yaw * Math.PI / 180);
      const brightness = 0.62 + (light.checked ? 0.37 : 0.14) * incidence;
      const gloss = backGloss.valueAsNumber / 100;
      const intensity = gloss * (light.checked ? 0.72 : 0.23) * (0.45 + incidence * 0.55);
      const x = 50 + Math.sin(yaw * Math.PI / 180) * 58, y = 48 + pitch * 0.9;
      backLayers.sheet.style.filter = `brightness(${brightness})`;
      backLayers.highlight.style.background = `radial-gradient(ellipse at ${x}% ${y}%,
        rgb(226 239 250 / ${intensity}) 0%, rgb(194 216 231 / ${intensity * 0.35}) 23%, transparent 62%)`;
      return;
    }
    const { width, height } = original;
    const source = original.data, pixels = display.data;
    // Retroreflective film returns the beam toward its source. The return falls off
    // as the sheet turns away, and the white film returns more light than colored ink.
    const angle = Math.hypot(pitch + 3, yaw - 2);
    const beam = light.checked ? 0.62 * Math.exp(-Math.pow(angle / 46, 1.7)) : 0;
    const glossStrength = frontGloss.valueAsNumber / 50;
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
  }

  function update() {
    frame ??= requestAnimationFrame(draw);
  }

  function tilt(x, y) {
    pitch = Math.max(-65, Math.min(65, x));
    yaw = y - 360 * Math.floor((y + 180) / 360);
    update();
  }

  function prepareFace() {
    const scale = lightweight ? 0.4 : 1;
    const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale));
    face.width = w;
    face.height = h;
    context = face.getContext("2d", { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0, w, h);
    original = context.getImageData(0, 0, w, h);
    display = context.createImageData(w, h);
    response = lightweight ? new Float32Array(w * h).fill(1) : filmTexture(w, h);
    display.data.set(original.data);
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

  get("open-reflection").addEventListener("click", async () => {
    const version = ++generation;
    const { width, height } = getSize();
    const scale = 1200 / Math.max(width, height);
    ratio = width / height;
    zoom = 1;
    original = null;
    board.hidden = true;
    status.textContent = "プレビューを準備しています。";
    dialog.showModal();
    stage.focus();
    resizeFace();
    tilt(12, -23);
    try {
      const surface = document.createElement("canvas");
      const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
      await rasterize(createSvg(), surface, w, h);
      if (version !== generation || !dialog.open) return;
      bitmap = surface;
      prepareFace();
      board.hidden = false;
      depth = buildMetalEdge(board, bitmap);
      status.textContent = "";
      update();
    } catch {
      if (version === generation) status.textContent = "プレビューを表示できませんでした。";
    }
  });
  dialog.addEventListener("close", () => {
    generation++;
    drag = undefined;
    original = display = response = null;
    backLayers = bitmap = null;
    board.classList.remove("is-reversed");
    board.replaceChildren(face);
    board.style.removeProperty("--silhouette");
    board.style.removeProperty("--edge-mask");
  });
  light.addEventListener("change", update);
  frontGloss.addEventListener("input", update);
  backGloss.addEventListener("input", update);
  get("reflection-back").addEventListener("click", () => tilt(0, 180));
  get("reflection-reset").addEventListener("click", () => tilt(0, 0));
  stage.addEventListener("pointerdown", event => {
    if (event.button !== 0 || drag) return;
    stage.setPointerCapture(event.pointerId);
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, pitch, yaw };
  });
  stage.addEventListener("pointermove", event => {
    if (drag?.pointer === event.pointerId) {
      tilt(drag.pitch - (event.clientY - drag.y) * 0.35, drag.yaw + (event.clientX - drag.x) * 0.35);
    }
  });
  stage.addEventListener("lostpointercapture", () => { drag = undefined; });
  function changeZoom(factor) {
    zoom = Math.max(0.45, Math.min(3, zoom * factor));
    update();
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
}
