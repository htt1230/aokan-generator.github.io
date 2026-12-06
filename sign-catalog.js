import { signCategories, signSpecimens } from "./sign-catalog-data.js";

const url = name => new URL(`./assets/pdf/${name}`, import.meta.url).href;
const specimenSheet = page => url(`sign-specimens-${page}.png`);
const sheets = new Map();

function loadSheet(page) {
  if (!sheets.has(page)) {
    const request = fetch(specimenSheet(page)).then(response => {
      if (!response.ok) throw new Error("一覧画像を読み込めませんでした。");
      return response.blob();
    }).then(blob => createImageBitmap(blob)).catch(error => {
      sheets.delete(page);
      throw error;
    });
    sheets.set(page, request);
  }
  return sheets.get(page);
}

function imageFromCrop(source, [x, y, width, height]) {
  const scale = Math.min(1, 1200 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  context.drawImage(source, x, y, width, height, 0, 0, canvas.width, canvas.height);
  const png = canvas.toDataURL("image/png");
  return { image: png.length <= 700000 ? png : canvas.toDataURL("image/jpeg", 0.93),
    imageWidth: canvas.width, imageHeight: canvas.height };
}

const searchKey = value => value.normalize("NFKC").toLowerCase().replace(/[\s\-―–−ー]/g, "");

export function setupSignCatalog(accept) {
  const dialog = document.getElementById("sign-library");
  const find = id => dialog.querySelector(`#${id}`);
  const results = find("catalog-results"), query = find("catalog-query"), category = find("catalog-category");
  const count = find("catalog-count"), status = find("catalog-status");
  const pages = find("catalog-pages"), pageInput = find("catalog-page");
  const canvas = find("catalog-canvas"), selection = find("catalog-crop-box"), cropButton = find("catalog-use-crop");
  const viewer = find("catalog-viewer"), index = find("catalog-index");
  let target, pdfPromise, pageCanvas, pageNumber, renderId = 0, crop, start;
  let prepared = false;

  for (const [key, name] of signCategories.entries()) category.add(new Option(name, key));
  function renderResults() {
    const needle = searchKey(query.value);
    const matched = signSpecimens.filter(spec => (category.value === "" || spec.group === Number(category.value)) &&
      searchKey(`${spec.code} ${spec.description}`).includes(needle));
    count.textContent = `${matched.length}件`;
    results.replaceChildren(...matched.map((spec, i) => {
      const button = document.createElement("button");
      button.className = "catalog-card";
      button.type = "button";
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      const image = document.createElementNS(svg.namespaceURI, "image");
      const clip = document.createElementNS(svg.namespaceURI, "clipPath");
      const clipRect = document.createElementNS(svg.namespaceURI, "rect");
      const clipId = `catalog-specimen-clip-${i}`;
      clip.id = clipId;
      ["x", "y", "width", "height"].forEach((key, axis) => clipRect.setAttribute(key, spec.crop[axis]));
      clip.append(clipRect);
      svg.setAttribute("viewBox", spec.crop.join(" "));
      svg.setAttribute("aria-hidden", "true");
      image.setAttribute("href", specimenSheet(spec.page));
      image.setAttribute("width", "1750");
      image.setAttribute("height", "1238");
      image.setAttribute("preserveAspectRatio", "none");
      image.setAttribute("clip-path", `url(#${clipId})`);
      svg.append(clip, image);
      const label = document.createElement("span");
      label.textContent = [spec.code, spec.description].filter(Boolean).join(" ");
      button.append(svg, label);
      button.addEventListener("click", () => {
        const operation = target;
        button.disabled = true;
        loadSheet(spec.page).then(sheet => {
          if (!dialog.open || target !== operation) return;
          receive({ ...imageFromCrop(sheet, spec.crop), title: label.textContent });
        }).catch(error => { status.textContent = error.message; }).finally(() => { button.disabled = false; });
      });
      return button;
    }));
  }

  function receive(image) {
    accept(image, target);
    dialog.close();
  }

  function loadPDF() {
    pdfPromise ??= import(url("pdf.min.mjs")).then(module => {
      module.GlobalWorkerOptions.workerSrc = url("pdf.worker.min.mjs");
      return module.getDocument({
        url: new URL("./zushu_16_1-16.pdf", import.meta.url).href,
        cMapUrl: url("cmaps/"), cMapPacked: true, standardFontDataUrl: url("fonts/"),
        isEvalSupported: false,
      }).promise;
    }).catch(error => {
      pdfPromise = null;
      throw error;
    });
    return pdfPromise;
  }

  function paintCrop(next) {
    crop = next;
    selection.hidden = !crop;
    cropButton.disabled = !pageCanvas;
    if (!crop) return;
    const [x, y, width, height] = crop;
    Object.assign(selection.style, { left: `${100 * x}%`, top: `${100 * y}%`,
      width: `${100 * width}%`, height: `${100 * height}%` });
  }

  async function showPage(value) {
    const requested = ++renderId;
    start = null;
    pageCanvas = null;
    paintCrop(null);
    status.textContent = "PDFを読み込んでいます。";
    try {
      const pdf = await loadPDF();
      if (requested !== renderId) return;
      pageInput.max = pdf.numPages;
      pageNumber = Math.max(1, Math.min(pdf.numPages, Math.round(value) || 1));
      pageInput.value = pageNumber;
      pages.textContent = `/ ${pdf.numPages}`;
      find("catalog-prev").disabled = pageNumber <= 1;
      find("catalog-next").disabled = pageNumber >= pdf.numPages;
      const page = await pdf.getPage(pageNumber);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 2000 / Math.max(size.width, size.height) });
      const buffer = document.createElement("canvas");
      buffer.width = Math.ceil(viewport.width);
      buffer.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: buffer.getContext("2d"), viewport }).promise;
      if (requested !== renderId) return;
      pageCanvas = buffer;
      canvas.width = buffer.width;
      canvas.height = buffer.height;
      canvas.getContext("2d").drawImage(buffer, 0, 0);
      paintCrop(null);
      status.textContent = "";
    } catch {
      if (requested === renderId) status.textContent = "PDFを表示できませんでした。";
    }
  }

  const point = event => {
    const rect = canvas.getBoundingClientRect();
    return [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height]
      .map(value => Math.min(1, Math.max(0, value)));
  };
  canvas.addEventListener("pointerdown", event => {
    if (!pageCanvas || event.button !== 0) return;
    start = point(event);
    canvas.setPointerCapture(event.pointerId);
    paintCrop(null);
  });
  canvas.addEventListener("pointermove", event => {
    if (!start) return;
    const [x, y] = point(event);
    paintCrop([Math.min(x, start[0]), Math.min(y, start[1]), Math.abs(x - start[0]), Math.abs(y - start[1])]);
  });
  const finish = () => {
    start = null;
    if (crop && pageCanvas && (crop[2] * pageCanvas.width < 4 || crop[3] * pageCanvas.height < 4)) paintCrop(null);
  };
  canvas.addEventListener("pointerup", finish);
  canvas.addEventListener("pointercancel", finish);
  cropButton.addEventListener("click", () => {
    if (!pageCanvas) return;
    const region = (crop ?? [0, 0, 1, 1]).map((value, i) => value * (i % 2 ? pageCanvas.height : pageCanvas.width));
    receive({ ...imageFromCrop(pageCanvas, region), title: `標準設計図集 PDF ${pageNumber}ページ` });
  });
  find("catalog-clear-crop").addEventListener("click", () => paintCrop(null));
  find("catalog-show-pages").addEventListener("click", () => {
    index.hidden = true;
    viewer.hidden = false;
    if (!pageCanvas) showPage(Number(pageInput.value));
  });
  find("catalog-show-index").addEventListener("click", () => {
    viewer.hidden = true;
    index.hidden = false;
    status.textContent = "";
  });
  pageInput.addEventListener("change", () => showPage(Number(pageInput.value)));
  find("catalog-prev").addEventListener("click", () => showPage(Number(pageInput.value) - 1));
  find("catalog-next").addEventListener("click", () => showPage(Number(pageInput.value) + 1));
  query.addEventListener("input", renderResults);
  category.addEventListener("change", renderResults);
  find("catalog-close").addEventListener("click", () => dialog.close());
  return operation => {
    target = operation;
    find("catalog-use-crop").textContent = operation === "new" ? "この範囲から作成" : "この範囲を板面に追加";
    if (!prepared) { renderResults(); prepared = true; }
    dialog.showModal();
  };
}
