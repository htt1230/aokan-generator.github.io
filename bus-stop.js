import { applyHelveticaSvg } from "./helvetica-font.js";

const assetRoot = new URL("./assets/bus-stop/", import.meta.url);
const fontRoot = new URL("./assets/", import.meta.url);
const sourceFontSize = 96;
// Tracking values recorded in the original XCF text layers.
const labelTracking = { ja: 11, roman: -2 };
const japaneseBaseSpacing = { 2: -60, 3: 50, 4: -10, 5: -10 };
const maxLabelWidth = 840;
const japaneseHeight = 185;
const romanCapHeight = 50;
const graphemes = new Intl.Segmenter("ja", { granularity: "grapheme" });
const stops = [
  ["teine", "手稲駅北口", "JR Teineeki Kitaguchi"],
  ["hus", "北海道科学大学", "Hokkaido kagaku daigaku"],
  ["maeda", "前田中央通", "Maedachuodori"],
  ["nishi", "大学通西", "Daigaku dori Nishi"],
];

function setupBusStopComposer() {
  const get = id => document.getElementById(id);
  const canvas = get("bus-stop-preview");
  const context = canvas.getContext("2d");
  const controls = get("bus-stop-controls");
  const body = get("bus-stop-body"), name = get("bus-stop-name");
  const japanese = get("bus-stop-ja"), roman = get("bus-stop-roman");
  const japaneseSpacing = get("bus-stop-ja-spacing"), romanSpacing = get("bus-stop-roman-spacing");
  const resetSpacing = get("bus-stop-reset-spacing");
  const frame = get("bus-stop-frame"), shade = get("bus-stop-shade"), showRoman = get("bus-stop-show-roman");
  const save = get("save-bus-stop"), status = get("bus-stop-status");
  const images = new Map();
  let manifest, fonts, resources, revision = 0;

  name.add(new Option("自由入力", ""));
  for (const [id, ja, en] of stops) {
    name.add(new Option(ja, id));
    get("bus-stop-ja-list").append(new Option(ja, ja));
    get("bus-stop-roman-list").append(new Option(en, en));
  }
  [name.value, japanese.value, roman.value] = stops[0];

  function syncSpacingControls() {
    const show = showRoman.checked;
    roman.disabled = romanSpacing.disabled = !show;
    get("bus-stop-roman-spacing-field").hidden = !show;
    for (const input of [japaneseSpacing, romanSpacing]) {
      const amount = input.valueAsNumber;
      const label = `${amount > 0 ? "+" : ""}${amount} px`;
      get(`${input.id}-value`).value = label;
      input.setAttribute("aria-valuetext", label);
    }
    resetSpacing.disabled = !japaneseSpacing.valueAsNumber && !romanSpacing.valueAsNumber;
  }

  async function loadManifest() {
    const response = await fetch(new URL("layers.json", assetRoot));
    if (!response.ok) throw new Error("Missing bus stop assets");
    return response.json();
  }

  async function loadFonts() {
    const { parse, Path } = window.opentype;
    const asset = async name => {
      const response = await fetch(new URL(name, fontRoot));
      if (!response.ok) throw new Error("Missing bus stop font");
      return response;
    };
    const [ja, latin, outline] = await Promise.all([
      asset("BIZUDGothic-Bold.ttf").then(response => response.arrayBuffer()).then(parse),
      asset("LiberationSans-Bold.ttf").then(response => response.arrayBuffer()).then(parse),
      asset("helvetica-bold-alphanumeric.svg").then(response => response.text()),
    ]);
    const source = new DOMParser().parseFromString(outline, "image/svg+xml").documentElement;
    return { ja, roman: applyHelveticaSvg(latin, source, Path) };
  }

  function loadResources() {
    resources ??= Promise.all([loadManifest(), loadFonts()]).then(([bounds, faces]) => {
      manifest = bounds;
      fonts = faces;
    }).catch(error => {
      resources = undefined;
      throw error;
    });
    return resources;
  }

  function labelPath(kind, value, extraSpacing = 0) {
    return fonts[kind].getPath(value, 0, 0, sourceFontSize, {
      letterSpacing: (labelTracking[kind] + extraSpacing) / sourceFontSize,
    });
  }

  function drawPath(path, centerX, originY, scaleX, scaleY, color) {
    const { x1, x2 } = path.getBoundingBox();
    context.save();
    context.translate(centerX - (x1 + x2) * scaleX / 2, originY);
    context.scale(scaleX, scaleY);
    context.fillStyle = color;
    context.fill(new Path2D(path.toPathData(3)));
    context.restore();
  }

  function drawJapanese(value, centerY, adjustment, color) {
    const letters = Array.from(graphemes.segment(value), ({ segment }) => segment).filter(char => !/^\s+$/u.test(char));
    if (!letters.length) return;
    const spacing = (japaneseBaseSpacing[letters.length] ?? 0) + adjustment;
    const centerX = manifest.width / 2;
    if (letters.length === 2) {
      const paths = letters.map(char => labelPath("ja", char));
      const bounds = paths.map(path => path.getBoundingBox());
      const height = Math.max(...bounds.map(({ y1, y2 }) => y2 - y1));
      if (height <= 0) return;
      const scale = japaneseHeight / height;
      paths.forEach((path, i) => {
        const { y1, y2 } = bounds[i];
        const halfSpread = (manifest.width / 2 + spacing) / 2;
        drawPath(path, centerX + (i === 0 ? -halfSpread : halfSpread), centerY - (y1 + y2) * scale / 2, scale, scale, color);
      });
      return;
    }
    const text = letters.join("");
    const path = labelPath("ja", text);
    const { x1, x2, y1, y2 } = path.getBoundingBox();
    if (x2 <= x1 || y2 <= y1) return;
    const scale = japaneseHeight / (y2 - y1);
    const scaleX = Math.min(scale, maxLabelWidth / (x2 - x1));
    const spaced = spacing && letters.length > 1 ? labelPath("ja", text, spacing / scaleX) : path;
    const box = spaced.getBoundingBox();
    drawPath(spaced, centerX, centerY - (y1 + y2) * scale / 2, Math.min(scale, maxLabelWidth / (box.x2 - box.x1)), scale, color);
  }

  function drawRoman(value, spacing, color) {
    if (!value) return;
    const path = labelPath("roman", value);
    const { x1, x2 } = path.getBoundingBox();
    if (x2 <= x1) return;
    const cap = labelPath("roman", "H").getBoundingBox();
    const scale = romanCapHeight / (cap.y2 - cap.y1);
    const scaleX = Math.min(scale, maxLabelWidth / (x2 - x1));
    const spaced = spacing ? labelPath("roman", value, spacing / scaleX) : path;
    const box = spaced.getBoundingBox();
    drawPath(spaced, manifest.width / 2, 828 - cap.y2 * scale, Math.min(scale, maxLabelWidth / (box.x2 - box.x1)), scale, color);
  }

  async function loadLayer(id) {
    if (!images.has(id)) {
      const image = new Image();
      image.src = new URL(`${id}.png`, assetRoot).href;
      images.set(id, image.decode().then(() => image).catch(error => {
        images.delete(id);
        throw error;
      }));
    }
    return images.get(id);
  }

  async function render() {
    const current = ++revision;
    save.disabled = true;
    const operator = body.value;
    const ja = japanese.value.trim();
    const en = showRoman.checked ? roman.value.trim() : "";
    const layers = [operator, shade.checked && "shade", frame.checked && "surface"].filter(Boolean);
    status.textContent = "レイヤーを読み込んでいます。";
    try {
      const [, loaded] = await Promise.all([loadResources(), Promise.all(layers.map(loadLayer))]);
      if (current !== revision) return;
      canvas.width = manifest.width;
      canvas.height = manifest.height;
      const drawLayer = (id, index) => {
        const { x, y } = manifest.layers[id];
        context.drawImage(loaded[index], x, y);
      };
      drawLayer(operator, 0);
      const ink = operator === "cb" ? "#000000" : "#ffffff";
      drawJapanese(ja, en ? 670 : 703, japaneseSpacing.valueAsNumber, ink);
      drawRoman(en, romanSpacing.valueAsNumber, ink);
      layers.slice(1).forEach((id, index) => drawLayer(id, index + 1));
      canvas.setAttribute("aria-label", [body.selectedOptions[0].text, ja, en].filter(Boolean).join(" / "));
      status.textContent = "";
      save.disabled = false;
    } catch {
      if (current === revision) status.textContent = "標識か書体を読み込めませんでした。ページを再読み込みしてください。";
    }
  }

  controls.addEventListener("change", event => {
    if (event.target === name) {
      const stop = stops.find(([id]) => id === name.value);
      if (stop) [, japanese.value, roman.value] = stop;
    }
    if (event.target === showRoman) syncSpacingControls();
    if (![japanese, roman, japaneseSpacing, romanSpacing].includes(event.target)) render();
  });
  controls.addEventListener("input", event => {
    if (event.target === japaneseSpacing || event.target === romanSpacing) {
      syncSpacingControls();
      render();
      return;
    }
    if (event.target !== japanese && event.target !== roman) return;
    name.value = stops.find(([, ja, en]) => ja === japanese.value && en === roman.value)?.[0] ?? "";
    render();
  });
  resetSpacing.addEventListener("click", () => {
    japaneseSpacing.value = romanSpacing.value = "0";
    syncSpacingControls();
    render();
  });
  save.addEventListener("click", () => {
    const label = (japanese.value.trim() || (showRoman.checked ? roman.value.trim() : ""))
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 40) || "blank";
    const filename = `bus-stop-${body.value}-${label}.png`;
    canvas.toBlob(blob => {
      if (!blob) {
        status.textContent = "PNGを保存できませんでした。";
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  });
  syncSpacingControls();
  render();
}

setupBusStopComposer();
