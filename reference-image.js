import { svgNode } from "./sign.js";

// Map normalized board coordinates back into the photographed quadrilateral.
export function boardToPhoto(points) {
  if (points.length !== 4 || !points.every(point => point.length === 2 && point.every(Number.isFinite))) return null;
  const convex = points.every(([x, y], i) => {
    const [nx, ny] = points[(i + 1) % 4], [tx, ty] = points[(i + 2) % 4];
    return (nx - x) * (ty - ny) - (ny - y) * (tx - nx) > 1e-6;
  });
  if (!convex) return null;
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = points;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const determinant = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / determinant;
  const h = (dx1 * dy3 - dx3 * dy1) / determinant;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3;
  const d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
  return (u, v) => {
    const z = g * u + h * v + 1;
    return [(a * u + b * v + x0) / z, (d * u + e * v + y0) / z];
  };
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width, height });
  return canvas;
}

function canvasSize(width, height, limit) {
  const scale = Math.min(1, limit / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

async function readPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = document.createElement("img");
    image.src = url;
    await image.decode();
    const [width, height] = canvasSize(image.naturalWidth, image.naturalHeight, 2304);
    const ctx = makeCanvas(width, height).getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, width, height);
    return { url, width, height, pixels: ctx.getImageData(0, 0, width, height).data };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export function warpPhoto(photo, map, boardWidth, boardHeight) {
  const [width, height] = canvasSize(boardWidth, boardHeight, 1500);
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const output = ctx.createImageData(width, height);
  const stride = photo.width * 4;
  const { pixels } = photo;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [sourceX, sourceY] = map((x + 0.5) / width, (y + 0.5) / height);
    const px = Math.max(0, Math.min(photo.width - 1, sourceX - 0.5));
    const py = Math.max(0, Math.min(photo.height - 1, sourceY - 0.5));
    const left = Math.floor(px), top = Math.floor(py);
    const tx = px - left, ty = py - top;
    const a = top * stride + left * 4;
    const b = left + 1 < photo.width ? a + 4 : a;
    const c = top + 1 < photo.height ? a + stride : a;
    const d = c + b - a;
    const dest = (y * width + x) * 4;
    for (let channel = 0; channel < 4; channel++) {
      const upper = pixels[a + channel] * (1 - tx) + pixels[b + channel] * tx;
      const lower = pixels[c + channel] * (1 - tx) + pixels[d + channel] * tx;
      output.data[dest + channel] = upper * (1 - ty) + lower * ty;
    }
  }
  ctx.putImageData(output, 0, 0);
  return canvas.toDataURL("image/png");
}

function initialCorners({ width, height }) {
  return [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]].map(([x, y]) => [x * width, y * height]);
}

export function setupReferenceImage(stage, onHistoryChange = () => {}) {
  const get = name => document.getElementById(`reference-${name}`);
  const dialog = get("dialog"), picker = get("picker"), fileInput = get("file"), apply = get("apply");
  const opacity = get("opacity"), visibleButton = get("visible");
  const overlay = svgNode("image", { class: "reference-image", "pointer-events": "none", "aria-hidden": "true", preserveAspectRatio: "none" });
  const markings = svgNode("g");
  const lensCircle = svgNode("circle");
  const lensBorder = svgNode("circle", { fill: "none", stroke: "white", "stroke-width": 2, "vector-effect": "non-scaling-stroke" });
  const lensClip = svgNode("clipPath", { id: "reference-lens-clip" }, [lensCircle]);
  const lensBackground = svgNode("rect", { fill: "#152842" });
  const lensImage = svgNode("image", { preserveAspectRatio: "none" });
  const reticle = [3, 1].map((width, i) => svgNode("path", { fill: "none", stroke: i ? "white" : "#152842",
    "stroke-width": width, "vector-effect": "non-scaling-stroke" }));
  const lensViewport = svgNode("svg", {}, [lensBackground, lensImage, ...reticle]);
  const lens = svgNode("g", { class: "reference-magnifier", display: "none", "pointer-events": "none", "aria-hidden": "true" },
    [lensClip, svgNode("g", { "clip-path": "url(#reference-lens-clip)" }, [lensViewport]), lensBorder]);
  let board = { width: 1, height: 1, before: null };
  let reference, pending, dragging, request = 0;
  let visible = true;
  let historyToken = 0;
  let nextHistoryToken = 1;
  const historyStates = new Map([[historyToken, { reference: null, visible, opacity: opacity.value }]]);
  function commitReferenceChange() {
    historyToken = nextHistoryToken++;
    historyStates.set(historyToken, {
      reference: reference ? { ...reference, points: reference.points?.map(point => [...point]) } : null,
      visible,
      opacity: opacity.value,
    });
    onHistoryChange();
  }
  function restoreReferenceHistory(token) {
    const saved = historyStates.get(token);
    if (!saved) return;
    historyToken = token;
    reference = saved.reference ? { ...saved.reference, points: saved.reference.points?.map(point => [...point]) } : null;
    visible = saved.visible;
    opacity.value = saved.opacity;
    get("status").textContent = "";
    refreshOverlay();
  }
  const layoutButton = get("layout");
  const layoutSheet = get("layout-sheet");
  layoutButton.addEventListener("click", () => {
    if (!board.layout) return;
    request++;
    reference = { warped: board.layout };
    visible = true;
    get("status").textContent = "";
    refreshOverlay();
    commitReferenceChange();
  });
  overlay.addEventListener("error", () => {
    if (reference && !reference.photo) {
      get("status").textContent = "レイアウト図を読み込めませんでした。";
      reference = null;
      refreshOverlay();
    }
  });

  function showMagnifier(index) {
    if (!pending || index == null) { lens.setAttribute("display", "none"); return; }
    const [x, y] = pending.points[index];
    const { width, height } = pending.photo;
    const matrix = picker.getScreenCTM();
    const screenScale = Math.hypot(matrix?.a, matrix?.b) || 1;
    const size = Math.min(132 / screenScale, Math.min(width, height) * 0.46);
    const inset = size * 0.08;
    const left = x > width / 2 ? inset : width - size - inset;
    const top = y > height / 2 ? inset : height - size - inset;
    const sample = size / 4, radius = size / 2;
    const sampleX = x - sample / 2, sampleY = y - sample / 2;
    lensViewport.setAttribute("x", left);
    lensViewport.setAttribute("y", top);
    lensViewport.setAttribute("width", size);
    lensViewport.setAttribute("height", size);
    lensViewport.setAttribute("viewBox", `${sampleX} ${sampleY} ${sample} ${sample}`);
    lensBackground.setAttribute("x", sampleX);
    lensBackground.setAttribute("y", sampleY);
    lensBackground.setAttribute("width", sample);
    lensBackground.setAttribute("height", sample);
    for (const circle of [lensCircle, lensBorder]) {
      circle.setAttribute("cx", left + radius);
      circle.setAttribute("cy", top + radius);
      circle.setAttribute("r", radius);
    }
    const arm = sample / 7;
    for (const path of reticle) path.setAttribute("d", `M${x - arm},${y}h${2 * arm}M${x},${y - arm}v${2 * arm}`);
    lens.removeAttribute("display");
  }

  function refreshOverlay() {
    get("controls").hidden = !reference;
    get("adjust").hidden = !reference?.photo;
    visibleButton.setAttribute("aria-pressed", String(visible));
    visibleButton.textContent = visible ? "参照図を隠す" : "参照図を表示";
    get("opacity-value").value = `${opacity.value}%`;
    if (!reference || !visible || !board.before) { overlay.remove(); return; }
    overlay.setAttribute("width", board.width);
    overlay.setAttribute("height", board.height);
    overlay.setAttribute("opacity", opacity.valueAsNumber / 100);
    if (overlay.getAttribute("href") !== reference.warped) overlay.setAttribute("href", reference.warped);
    if (board.before.parentNode === stage && overlay.nextSibling !== board.before) stage.insertBefore(overlay, board.before);
  }

  function drawCorners() {
    const { photo, points, history } = pending;
    const radius = Math.max(photo.width, photo.height) / 90;
    markings.replaceChildren();
    markings.append(svgNode("polygon", {
      points: points.map(point => point.join(",")).join(" "), fill: "#5547d4", "fill-opacity": 0.14, stroke: "white", "stroke-width": 2,
      "vector-effect": "non-scaling-stroke", "data-reference-box": "",
    }));
    points.forEach(([x, y], i) => markings.append(svgNode("circle", { cx: x, cy: y, r: radius, fill: "#5547d4", stroke: "white",
      "stroke-width": 2, "vector-effect": "non-scaling-stroke", "data-corner": i })));
    apply.disabled = !boardToPhoto(points);
    get("undo").disabled = !history.length;
    get("progress").textContent = apply.disabled ? "四隅が交差しない形に調整してください。" : "";
  }

  function openPicker(photo, points = initialCorners(photo)) {
    pending = { photo, points, history: [] };
    picker.setAttribute("viewBox", `0 0 ${photo.width} ${photo.height}`);
    picker.setAttribute("width", photo.width);
    picker.setAttribute("height", photo.height);
    lensImage.setAttribute("href", photo.url);
    lensImage.setAttribute("width", photo.width);
    lensImage.setAttribute("height", photo.height);
    showMagnifier(null);
    picker.replaceChildren(svgNode("image", { href: photo.url, width: photo.width, height: photo.height, preserveAspectRatio: "none" }), markings, lens);
    drawCorners();
    dialog.showModal();
  }

  function photoPoint(event) {
    const matrix = picker.getScreenCTM();
    if (!matrix) return null;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
  }

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const id = ++request;
    fileInput.value = "";
    get("status").textContent = "画像を読み込んでいます。";
    try {
      const photo = await readPhoto(file);
      if (id !== request) { URL.revokeObjectURL(photo.url); return; }
      get("status").textContent = "";
      if (dialog.open) { URL.revokeObjectURL(photo.url); return; }
      openPicker(photo);
    } catch {
      if (id === request) get("status").textContent = "画像を読み込めませんでした。JPEGやPNGの画像をお試しください。";
    }
  });

  picker.addEventListener("pointerdown", event => {
    if (!pending || dragging || !event.isPrimary || event.button !== 0) return;
    const point = photoPoint(event);
    if (!point || point[0] < 0 || point[1] < 0 || point[0] > pending.photo.width || point[1] > pending.photo.height) return;
    const corner = event.target.dataset.corner;
    if (corner === undefined && event.target.dataset.referenceBox === undefined) return;
    dragging = { index: corner === undefined ? null : Number(corner), pointer: event.pointerId, start: point, points: pending.points };
    showMagnifier(dragging.index);
    picker.setPointerCapture(event.pointerId);
  });
  picker.addEventListener("pointermove", event => {
    if (!pending) return;
    if (!dragging) {
      const corner = event.target.dataset.corner;
      showMagnifier(corner === undefined ? null : Number(corner));
      return;
    }
    if (dragging.pointer !== event.pointerId) return;
    const point = photoPoint(event);
    if (!point) return;
    const { width, height } = pending.photo;
    const { index, start, points } = dragging;
    const delta = point.map((value, axis) => value - start[axis]);
    if (index === null) {
      const offset = [width, height].map((extent, axis) => {
        const values = points.map(corner => corner[axis]);
        return Math.max(-Math.min(...values), Math.min(extent - Math.max(...values), delta[axis]));
      });
      pending.points = points.map(corner => corner.map((value, axis) => value + offset[axis]));
    } else {
      pending.points = points.map((corner, i) => i === index ? corner.map((value, axis) =>
        Math.max(0, Math.min(axis === 0 ? width : height, value + delta[axis]))) : corner);
    }
    drawCorners();
    showMagnifier(index);
  });
  picker.addEventListener("pointerleave", () => { if (!dragging) showMagnifier(null); });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    picker.addEventListener(type, event => {
      if (dragging?.pointer !== event.pointerId) return;
      const { points } = dragging;
      dragging = null;
      showMagnifier(null);
      if (type === "pointerup" && pending.points.some((point, i) => point.some((value, axis) => value !== points[i][axis]))) {
        pending.history.push(points);
      } else pending.points = points;
      drawCorners();
    });
  }
  const undo = () => {
    if (!pending?.history.length || dragging) return;
    pending.points = pending.history.pop();
    drawCorners();
  };
  get("undo").addEventListener("click", undo);
  get("reset").addEventListener("click", () => {
    if (!pending || dragging) return;
    pending.history.push(pending.points);
    pending.points = initialCorners(pending.photo);
    drawCorners();
  });
  get("cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("keydown", event => {
    if (event.key === "Escape") event.stopPropagation();
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      event.stopPropagation();
      undo();
    }
  });
  dialog.addEventListener("close", () => {
    if (pending && pending.photo !== reference?.photo) URL.revokeObjectURL(pending.photo.url);
    pending = dragging = null;
    picker.replaceChildren();
  });
  apply.addEventListener("click", () => {
    if (!pending) return;
    const map = boardToPhoto(pending.points);
    if (!map) return;
    try {
      const warped = warpPhoto(pending.photo, map, board.width, board.height);
      reference = { photo: pending.photo, points: pending.points, warped };
      visible = true;
      refreshOverlay();
      commitReferenceChange();
      dialog.close();
    } catch {
      get("progress").textContent = "写真を板面に合わせられませんでした。";
    }
  });
  opacity.addEventListener("input", refreshOverlay);
  visibleButton.addEventListener("click", () => {
    visible = !visible;
    refreshOverlay();
    commitReferenceChange();
  });
  get("adjust").addEventListener("click", () => { if (reference?.photo) openPicker(reference.photo, reference.points); });
  get("remove").addEventListener("click", () => {
    request++;
    reference = null;
    overlay.removeAttribute("href");
    get("status").textContent = "";
    refreshOverlay();
    commitReferenceChange();
  });

  const render = (width, height, before, layout, sheet) => {
    if (reference && !reference.photo && layout !== board.layout) reference = null;
    board = { width, height, before, layout };
    layoutButton.hidden = !layout;
    layoutSheet.hidden = !sheet;
    if (sheet) layoutSheet.href = sheet;
    else layoutSheet.removeAttribute("href");
    refreshOverlay();
  };
  render.historyToken = () => historyToken;
  render.restoreHistory = restoreReferenceHistory;
  return render;
}
