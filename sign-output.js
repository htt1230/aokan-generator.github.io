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

function roundedRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function polygon(context, points) {
  context.beginPath();
  context.moveTo(...points[0]);
  for (const point of points.slice(1)) context.lineTo(...point);
  context.closePath();
}

function drawPerspectiveSurface(context, image, vertices) {
  const surface = document.createElement("canvas");
  surface.width = 1200;
  surface.height = 675;
  const gl = surface.getContext("webgl", {
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  if (!gl) return false;

  const compileShader = (type, source) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("Unable to create share image shader");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`Unable to compile share image shader: ${message}`);
    }
    return shader;
  };
  const vertexShader = compileShader(gl.VERTEX_SHADER, `
    attribute vec4 position;
    attribute vec2 textureCoordinate;
    varying vec2 uv;
    void main() {
      gl_Position = position;
      uv = textureCoordinate;
    }
  `);
  const fragmentShader = compileShader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform sampler2D signTexture;
    varying vec2 uv;
    void main() {
      gl_FragColor = texture2D(signTexture, uv);
    }
  `);
  const program = gl.createProgram();
  if (!program) throw new Error("Unable to create share image program");
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Unable to link share image program: ${gl.getProgramInfoLog(program)}`);
  }

  const positionBuffer = gl.createBuffer();
  const textureBuffer = gl.createBuffer();
  const texture = gl.createTexture();
  if (!positionBuffer || !textureBuffer || !texture) {
    throw new Error("Unable to create share image buffers");
  }
  const textureCoordinates = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const positions = vertices.flatMap(([x, y, w]) => {
    const clipX = x / 1200 * 2 - 1;
    const clipY = 1 - y / 675 * 2;
    return [clipX * w, clipY * w, 0, w];
  });
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
  const positionLocation = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(positionLocation);
  gl.vertexAttribPointer(positionLocation, 4, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, textureBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(textureCoordinates.flat()), gl.STATIC_DRAW);
  const textureLocation = gl.getAttribLocation(program, "textureCoordinate");
  gl.enableVertexAttribArray(textureLocation);
  gl.vertexAttribPointer(textureLocation, 2, gl.FLOAT, false, 0, 0);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.uniform1i(gl.getUniformLocation(program, "signTexture"), 0);
  gl.viewport(0, 0, surface.width, surface.height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLE_FAN, 0, 4);
  gl.finish();
  context.drawImage(surface, 0, 0);
  surface.width = 0;
  surface.height = 0;
  return true;
}

function drawAngledSign(context, image, pose, box) {
  const scale = Math.min(box.width / image.width, box.height / image.height);
  const width = image.width * scale, height = image.height * scale;
  const zoom = Math.max(1, Math.min(3, pose.zoom || 1));
  const pitch = (pose.pitch || 0) * Math.PI / 180;
  const yaw = (pose.yaw || 0) * Math.PI / 180;
  const perspective = pose.perspective && pose.boardWidth
    ? pose.perspective * width / pose.boardWidth
    : Math.max(1000, width * 1.8, height * 1.8, zoom * Math.hypot(width, height) * 0.72);
  const project = (x, y, z = 0) => {
    const rotatedX = Math.cos(yaw) * x + Math.sin(yaw) * z;
    const rotatedZ = -Math.sin(yaw) * x + Math.cos(yaw) * z;
    const rotatedY = Math.cos(pitch) * y - Math.sin(pitch) * rotatedZ;
    const depth = Math.sin(pitch) * y + Math.cos(pitch) * rotatedZ;
    const perspectiveScale = perspective / (perspective - zoom * depth);
    return [rotatedX * zoom * perspectiveScale, rotatedY * zoom * perspectiveScale, 1 / perspectiveScale];
  };
  const local = [[-width / 2, -height / 2], [width / 2, -height / 2],
    [width / 2, height / 2], [-width / 2, height / 2]];
  const projected = local.map(([x, y]) => project(x, y));
  const center = projected.reduce(([x, y], point) => [x + point[0] / 4, y + point[1] / 4], [0, 0]);
  const minX = Math.min(...projected.map(([x]) => x)), maxX = Math.max(...projected.map(([x]) => x));
  const minY = Math.min(...projected.map(([, y]) => y)), maxY = Math.max(...projected.map(([, y]) => y));
  const fit = Math.min(1, box.width / (maxX - minX), box.height / (maxY - minY));
  const mapToCard = ([x, y]) => [box.x + box.width / 2 + (x - center[0]) * fit,
    box.y + box.height / 2 + (y - center[1]) * fit];
  const vertices = projected.map(([x, y, w], index) => [...mapToCard([x, y]), w]);
  const corners = vertices.map(([x, y]) => [x, y]);
  if (!pose.transparent) {
    const back = local.map(([x, y]) => mapToCard(project(x, y, -6)));
    const sideColors = ["#71849b", "#9aa9b8", "#526983", "#8798a9"];
    for (let index = 0; index < 4; index++) {
      const next = (index + 1) % 4;
      polygon(context, [corners[index], corners[next], back[next], back[index]]);
      context.fillStyle = sideColors[index];
      context.fill();
    }
    context.save();
    context.shadowColor = "#00000070";
    context.shadowBlur = 26;
    context.shadowOffsetX = 0;
    context.shadowOffsetY = 16;
    polygon(context, corners);
    context.fillStyle = "#183d73";
    context.fill();
    context.restore();
  }
  if (!drawPerspectiveSurface(context, image, vertices)) {
    const [topLeft, topRight, , bottomLeft] = corners;
    const a = (topRight[0] - topLeft[0]) / image.width;
    const b = (topRight[1] - topLeft[1]) / image.width;
    const c = (bottomLeft[0] - topLeft[0]) / image.height;
    const d = (bottomLeft[1] - topLeft[1]) / image.height;
    context.save();
    context.transform(a, b, c, d, topLeft[0], topLeft[1]);
    context.drawImage(image, 0, 0);
    context.restore();
  }
  if (pose.transparent) return;
  polygon(context, corners);
  context.strokeStyle = "#d7e0e8";
  context.lineWidth = 2;
  context.stroke();
}

let shareWordmark;
function loadShareWordmark() {
  if (!shareWordmark) {
    const image = new Image();
    image.src = new URL("./assets/aokan-wordmark.svg", import.meta.url).href;
    shareWordmark = image.decode().then(() => image);
  }
  return shareWordmark;
}

export async function createShareImage(artwork, title, pose, fileName = "aokan-share.png") {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 675;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Share image canvas unavailable");

  const background = context.createLinearGradient(0, 0, 1200, 675);
  background.addColorStop(0, pose ? "#101b2c" : "#ffffff");
  background.addColorStop(1, pose ? "#080d16" : "#edf3f9");
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);

  let surface = pose?.surface;
  if (!surface) {
    const viewBox = artwork.viewBox.baseVal;
    if (!(viewBox.width > 0 && viewBox.height > 0)) throw new Error("Sign artwork needs a viewBox");
    surface = document.createElement("canvas");
    const scale = 1200 / Math.max(viewBox.width, viewBox.height);
    await rasterize(artwork, surface, Math.max(1, Math.round(viewBox.width * scale)),
      Math.max(1, Math.round(viewBox.height * scale)));
  }

  if (pose) {
    drawAngledSign(context, surface, pose, { x: 585, y: 64, width: 570, height: 525 });
  } else {
    const box = { x: 585, y: 64, width: 570, height: 525 };
    const scale = Math.min(box.width / surface.width, box.height / surface.height);
    const width = surface.width * scale, height = surface.height * scale;
    const x = box.x + (box.width - width) / 2, y = box.y + (box.height - height) / 2;
    context.save();
    context.shadowColor = "#112b4b38";
    context.shadowBlur = 22;
    context.shadowOffsetY = 12;
    roundedRect(context, x - 5, y - 5, width + 10, height + 10, 5);
    context.fillStyle = "#aebac7";
    context.fill();
    context.restore();
    context.drawImage(surface, x, y, width, height);
    roundedRect(context, x - 2, y - 2, width + 4, height + 4, 4);
    context.strokeStyle = "#b8c2cd";
    context.lineWidth = 2;
    context.stroke();
  }

  const wordmark = await loadShareWordmark();
  context.drawImage(wordmark, 62, 250, 432, 85.4);
  context.fillStyle = pose ? "#f5f8fd" : "#18202b";
  context.font = "500 35px 'Yu Gothic UI', 'Meiryo', sans-serif";
  context.fillText("で作成しました。", 72, 405);
  context.fillStyle = pose ? "#aabbd2" : "#59697c";
  context.font = "600 21px 'Yu Gothic UI', 'Meiryo', sans-serif";
  context.fillText(title, 72, 452, 455);
  context.fillStyle = pose ? "#8eb9f7" : "#245b9f";
  context.font = "600 19px 'Yu Gothic UI', 'Meiryo', sans-serif";
  context.fillText("#道路看板工房", 72, 610);
  context.font = "500 24px Helvetica, Arial, sans-serif";
  context.fillText("@imosuwa", 72, 502);

  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Share image encoding failed");
  return new File([blob], fileName, { type: "image/png" });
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

function createMetalMesh(template, displayWidth) {
  const scale = displayWidth / template.width;
  const depth = Math.max(3, Math.min(12, Math.max(template.width, template.height) * scale * 0.013));
  const outline = plateOutline(template).filter(([x, y], i, points) => {
    const [previousX, previousY] = points[(i + points.length - 1) % points.length];
    return Math.hypot(x - previousX, y - previousY) * scale >= 0.001;
  });
  const centerX = template.width / 2, centerY = template.height / 2;
  const vertices = outline.map(([x, y]) => [(x - centerX) * scale, (y - centerY) * scale]);
  const winding = Math.sign(vertices.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = vertices[(i + 1) % vertices.length];
    return sum + x * nextY - y * nextX;
  }, 0));
  const sides = vertices.map(([x, y], i) => {
    const next = (i + 1) % vertices.length;
    const [nextX, nextY] = vertices[next];
    const angle = Math.atan2(nextY - y, nextX - x);
    return { i, next, fill: `hsl(210 10% ${43 + 8 * winding * Math.cos(angle - 0.7)}%)` };
  });
  return { vertices, sides, depth, winding };
}

function projectMetalMesh(mesh, layer, width, height, perspective, zoom, pitch, yaw) {
  const transform = new DOMMatrix().scaleSelf(zoom)
    .rotateAxisAngleSelf(1, 0, 0, pitch).rotateAxisAngleSelf(0, 1, 0, yaw);
  function project([x, y], z) {
    const point = transform.transformPoint({ x, y, z });
    const scale = perspective / Math.max(0.01, perspective - point.z);
    return [width / 2 + point.x * scale, height / 2 + point.y * scale, point.z];
  }
  const front = mesh.vertices.map(vertex => project(vertex, 0));
  const back = mesh.vertices.map(vertex => project(vertex, -mesh.depth));
  const faces = [];
  for (const { i, next, fill } of mesh.sides) {
    const points = [front[i], front[next], back[next], back[i]];
    const [a, b, , d] = points;
    const cross = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    if (cross * mesh.winding >= 0) continue;
    const path = "M" + points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L") + "Z";
    const depth = points.reduce((sum, point) => sum + point[2], 0);
    faces.push({ path, depth, fill });
  }
  faces.sort((a, b) => a.depth - b.depth);
  // A single fill under the visible faces covers antialiasing seams at shared edges.
  layer.firstElementChild.setAttribute("d", faces.map(face => face.path).join(""));
  const shading = layer.lastElementChild;
  while (shading.children.length < faces.length) {
    shading.append(document.createElementNS("http://www.w3.org/2000/svg", "path"));
  }
  while (shading.children.length > faces.length) shading.lastElementChild.remove();
  faces.forEach(({ path, fill }, i) => {
    shading.children[i].setAttribute("d", path);
    shading.children[i].setAttribute("fill", fill);
  });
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
  return createReflectiveSurface(canvas, w, h, bitmap, lightweight);
}

export function createReflectiveOverlay(canvas, width, height) {
  return createReflectiveSurface(canvas, width, height);
}

function createReflectiveSurface(canvas, width, height, bitmap, lightweight = false) {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: Boolean(bitmap) });
  let source;
  if (bitmap) {
    context.drawImage(bitmap, 0, 0, width, height);
    source = context.getImageData(0, 0, width, height).data;
  }
  const display = context.createImageData(width, height);
  const response = lightweight ? new Float32Array(width * height).fill(1) : filmTexture(width, height);
  if (source) display.data.set(source);

  return function drawSurface(pitch, yaw, light = true, glossStrength = 1) {
    if (Math.abs(yaw) > 90) return;
    const pixels = display.data;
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
        if (source && !source[i + 3]) continue;
        const dx = (x - centerX) / extent;
        const radius2 = dx * dx + dy * dy;
        const grain = response[i / 4];
        const gloss = glossStrength * beam * (170 / (1 + 250 * radius2) ** 2 + 23 / (1 + 38 * radius2));
        const halo = beam * (0.18 + band * 0.82) * 97 /
          (1 + 95 * dy * dy + 18 * (dx + 0.18) ** 2);
        const hue = (Math.floor((dx * 4 + dy * 2.7 + phase + Math.floor(row) * 0.08) * 256) & 255) * 3;
        if (!source) {
          // Draw colored light and prism texture without sampling the vector artwork.
          const strength = gloss + halo;
          const tint = strength > 0 ? halo / strength : 0;
          const film = 1 + (grain - 1) * 0.65;
          pixels[i + 3] = Math.min(165, strength * film);
          for (let channel = 0; channel < 3; channel++) {
            pixels[i + channel] = 248 + (130 + 120 * spectrum[hue + channel] - 248) * tint;
          }
          continue;
        }
        const returnLight = beam * grain / (1 + 1.35 * radius2);
        const gain = ambient + returnLight * (1.12 - 0.12 * band);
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

// Sample in plate coordinates so that corrosion stays put when the view changes.
function paintNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const u = x - ix, v = y - iy;
  function hash(a, b) {
    let n = Math.imul(a, 374761393) + Math.imul(b, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  const top = hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u;
  const bottom = hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u;
  return top * (1 - v) + bottom * v;
}

function weatherPaint(source, width, height, pattern) {
  const aged = pattern === "aged";
  const bolts = aged || pattern === "bolts";
  const edges = aged || pattern === "edge";
  const clamp = n => Math.min(1, Math.max(0, n));
  const roughness = new Float32Array(width * height);
  for (let y = 0, i = 0; y < height; y++) {
    const py = (y + 0.5) * 300 / height;
    for (let x = 0; x < width; x++, i++) {
      const px = (x + 0.5) * 1200 / width;
      const grain = paintNoise(px, py) - 0.5;
      const patch = paintNoise(px / 41, py / 31) - 0.5;
      const pits = paintNoise(px / 6, py / 5) - 0.5;
      const noise = patch * 0.9 + pits * 0.65 + grain * 0.45;
      let rust = 0, stain = 0;
      if (edges) {
        const edge = Math.min(px, 1200 - px, py, (300 - py) * 0.7);
        const depth = (aged ? 19 : 9) * (noise + (aged ? 0.35 : 0.1)) - edge;
        rust = clamp(0.5 + depth / 3);
        stain = clamp(0.55 + depth / 16);
        if (aged) rust = Math.max(rust, clamp((noise - 0.62) * 6));
      }
      if (bolts) {
        const dx = px - (px < 600 ? 364 : 900);
        const dy = py - (py < 149 ? 92 : 191);
        const radius = Math.hypot(dx, dy);
        const run = Math.abs(dx + 4 * pits + 5 * patch);
        const streak = clamp(1 - run / 12) * clamp((py - 87) / 16) * (1 - Math.max(0, dy) / 145);
        stain = Math.max(stain, streak, clamp(1 - radius / 30 + noise * 0.4));
        rust = Math.max(rust, clamp((13 - radius) / 5 + noise), clamp((streak - 0.65 + noise * 0.4) * 2));
      }
      roughness[i] = 1 - 0.88 * rust - 0.1 * stain;
      const tone = 1 + grain * 0.04 + patch * (aged ? 0.11 : 0.035);
      const oxide = 95 + 92 * grain + 80 * pits - 30 * rust;
      for (let c = 0; c < 3; c++) {
        const paint = source[i * 4 + c] * (tone - stain * (0.21 + 0.14 * c) - (aged ? c * 0.035 : 0));
        source[i * 4 + c] = paint * (1 - rust) + oxide * (c === 0 ? 1 : c === 1 ? 0.52 : 0.28) * rust;
      }
    }
  }
  return roughness;
}

function paintedFaces(bitmap, width, height, pattern, reflections) {
  const base = document.createElement("canvas");
  base.width = width;
  base.height = height;
  const context = base.getContext("2d");
  context.drawImage(bitmap, 0, 0, width, height);
  const source = context.getImageData(0, 0, width, height).data;
  const roughness = weatherPaint(source, width, height, pattern);
  return canvas => {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(width, height);
    const pixels = image.data;
    if (!reflections) {
      pixels.set(source);
      ctx.putImageData(image, 0, 0);
      return null;
    }
    return (pitch, yaw, light, gloss) => {
      if (Math.abs(yaw) > 90) return;
      const diffuse = 0.52 + (light ? 0.31 : 0.07) * Math.cos(yaw * Math.PI / 180) * Math.cos(pitch * Math.PI / 180);
      const centerX = width * (0.55 - yaw / 52);
      const centerY = height * 0.42 + width * pitch / 58;
      for (let y = 0, i = 0; y < height; y++) {
        const dy = (y - centerY) / width;
        for (let x = 0; x < width; x++, i += 4) {
          const dx = (x - centerX) / width;
          const sheen = (light ? 43 : 12) * gloss * roughness[i / 4] / (1 + 10 * dx * dx + 24 * dy * dy) ** 2;
          for (let c = 0; c < 3; c++) pixels[i + c] = source[i + c] * diffuse + sheen;
          pixels[i + 3] = source[i + 3];
        }
      }
      ctx.putImageData(image, 0, 0);
    };
  };
}

function setupReflection(get) {
  const dialog = get("reflection-dialog"), stage = get("reflection-stage"), face = get("reflection-face");
  const board = get("reflection-board");
  const scene = get("reflection-scene"), input = get("reflection-input");
  const rim = get("reflection-rim");
  const light = get("reflection-light"), status = get("reflection-status");
  const reflections = get("reflection-enabled");
  const qualityButton = get("reflection-quality"), lightweightButton = get("reflection-lightweight");
  const frontGloss = get("reflection-front-gloss"), backGloss = get("reflection-back-gloss");
  const rust = get("reflection-rust");
  rust.addEventListener("change", () => {
    if (bitmap && plate.finish === "paint") prepareFace();
  });
  let pitch = 0, yaw = 0, drag, drawFace, frame, lightingTimer;
  let generation = 0;
  let ratio = 1;
  let backLayers, bitmap, plate, mesh, drawReverse;
  const reverse = document.createElement("canvas");
  reverse.style.backfaceVisibility = "hidden";
  reverse.style.transform = "translateZ(var(--plate-back-z)) rotateY(180deg)";
  let perspective = 1000;
  let zoom = 1, lightweight = false;

  function updatePerspective(width) {
    const height = width / ratio;
    const nearEdgeRoom = zoom * Math.hypot(width, height) * 0.72;
    perspective = Math.max(1000, width * 1.8, height * 1.8, nearEdgeRoom);
    scene.style.perspective = `${perspective}px`;
  }

  function resizeFace() {
    const width = Math.min(stage.clientWidth * 0.76, stage.clientHeight * 0.74 * ratio);
    board.style.width = `${width}px`;
    board.style.height = `${width / ratio}px`;
    updatePerspective(width);
    if (bitmap && plate && width > 0) {
      mesh = createMetalMesh(plate, width);
      board.style.setProperty("--plate-back-z", `${-mesh.depth}px`);
      if (!plate.doubleSided) backLayers ??= buildSteelBack(board, bitmap, plate);
      update();
    }
  }
  new ResizeObserver(resizeFace).observe(stage);

  function draw() {
    frame = undefined;
    board.style.transform = `scale(${zoom}) rotateX(${pitch}deg) rotateY(${yaw}deg)`;
    board.dataset.backVisible = String(Math.abs(yaw) > 90);
    if (mesh) projectMetalMesh(mesh, rim, stage.clientWidth, stage.clientHeight, perspective, zoom, pitch, yaw);
  }

  function drawLighting() {
    lightingTimer = undefined;
    if (drag && zoom >= 2) return;
    if (backLayers) {
      if (reflections.checked) lightSteelBack(backLayers, pitch, yaw, light.checked, backGloss.valueAsNumber / 100);
      else lightSteelBack(backLayers, 0, 180, false, 0);
    }
    drawFace?.(pitch, yaw, light.checked, frontGloss.valueAsNumber / 50);
    drawReverse?.(pitch, yaw < 0 ? yaw + 180 : yaw - 180, light.checked, backGloss.valueAsNumber / 50);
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
    const createFace = plate.finish === "paint" ? paintedFaces(bitmap, w, h, rust.value, reflections.checked)
      : canvas => {
        if (reflections.checked) return createReflectiveFace(canvas, bitmap, w, h, lightweight);
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(bitmap, 0, 0, w, h);
        return null;
      };
    drawFace = createFace(face);
    if (plate.doubleSided) {
      drawFace?.(0, 0, light.checked, frontGloss.valueAsNumber / 50);
      board.append(reverse);
      drawReverse = createFace(reverse);
      drawReverse?.(0, 0, light.checked, backGloss.valueAsNumber / 50);
    }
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
    get("reflection-rust-control").hidden = template.finish !== "paint";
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
    tilt(0, 0);
    try {
      const surface = document.createElement("canvas");
      const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
      const artwork = await createSvg();
      if (version !== generation || !dialog.open) return;
      await rasterize(artwork, surface, w, h);
      if (version !== generation || !dialog.open) return;
      bitmap = surface;
      plate = template;
      prepareFace();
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
    drawReverse = backLayers = bitmap = plate = null;
    mesh = null;
    rim.firstElementChild.removeAttribute("d");
    rim.lastElementChild.replaceChildren();
    board.replaceChildren(face);
  });
  reflections.addEventListener("change", () => {
    for (const control of [light, frontGloss, backGloss]) control.disabled = !reflections.checked;
    if (bitmap) prepareFace();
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
  openReflection.shareSnapshot = () => bitmap && dialog.open
    ? { surface: face, transparent: plate.transparent, pitch, yaw, zoom, perspective, boardWidth: board.clientWidth } : null;
  return openReflection;
}
