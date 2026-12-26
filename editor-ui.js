import { enableTouchView } from "./app.js";

const get = id => document.getElementById(id);

function addSlider(id, name, upper, lower = 0) {
  const input = get(id);
  const unit = input.closest(".unit");
  const row = document.createElement("span");
  row.className = "slider-row";
  const label = input.closest("label");
  label.htmlFor = id;
  const range = document.createElement("input");
  range.type = "range";
  range.className = "adjust";
  range.id = id + "-slider";
  range.setAttribute("aria-label", name);
  if (id === "item-size") range.setAttribute("aria-labelledby", "size-label");
  unit.replaceWith(row);
  row.append(range, unit);
  range.addEventListener("input", () => {
    input.value = range.value;
    input.dispatchEvent(new Event(id === "road-width" ? "change" : "input", { bubbles:true }));
  });
  return () => {
    if (label.hidden) return;
    const automatic = input.value === "";
    const value = automatic ? (id === "roman-width" ? 100 : 0) : input.valueAsNumber;
    range.classList.toggle("automatic", automatic);
    range.min = input.min || String(Math.min(lower, Math.floor(value / 50) * 50));
    const limit = Math.max(upper, Math.ceil(value / 50) * 50, Number(range.min) + 100);
    range.max = input.max || String(limit);
    range.step = input.step === "any" ? "0.1" : input.step || "1";
    range.value = value;
    range.disabled = input.disabled;
    range.setAttribute("aria-valuetext", automatic ? "自動" : input.value + unit.lastElementChild.textContent);
  };
}

function wrapChoice(id) {
  const select = get(id);
  const field = document.createElement("span");
  const value = document.createElement("span");
  field.className = "long-choice";
  value.setAttribute("aria-hidden","true");
  select.replaceWith(field);
  field.append(value,select);
  return () => {
    const text = select.selectedOptions[0]?.textContent ?? "";
    if (value.textContent !== text) value.textContent = text;
  };
}

function routeChoices() {
  const select = get("route-border");
  const group = document.createElement("div");
  group.className = "route-choice";
  group.innerHTML = '<span>マークの縁取り</span><div class="route-style" role="group" aria-label="マークの縁取り"></div>';
  select.closest("label").after(group);
  for (const option of select.options) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = {outer:"外周に白線",inset:"青い余白付き",none:"白線なし"}[option.value];
    button.title = option.text;
    button.value = option.value;
    button.onclick = () => {
      select.value = option.value;
      select.dispatchEvent(new Event("change", {bubbles:true}));
    };
    group.lastElementChild.append(button);
  }
  return () => {
    for (const button of group.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.value === select.value));
    }
  };
}

function setupLibraryShortcuts() {
  const filters = get("template-filters");
  const search = get("template-search");
  const extra = [];
  for (const title of ["交差点名", "著名地点"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = title;
    button.setAttribute("aria-pressed", "false");
    button.onclick = () => {
      search.value = title;
      search.dispatchEvent(new Event("input", {bubbles:true}));
      filters.querySelector('[data-filter="all"]').setAttribute("aria-pressed","false");
      button.setAttribute("aria-pressed","true");
    };
    extra.push(button);
    filters.append(button);
  }
  function clearShortcut() {
    for (const button of extra) button.setAttribute("aria-pressed","false");
  }
  filters.addEventListener("click", event => {
    if (event.target.closest("[data-filter]")) clearShortcut();
  });
  search.addEventListener("input",clearShortcut);
}

function setupTextSettings() {
  const field = get("item-text-color-field");
  const color = get("item-text-color");
  const label = color.closest("label");
  label.htmlFor = color.id;
  const hex = document.createElement("input");
  hex.id = "color-code";
  hex.type = "text";
  hex.maxLength = 7;
  hex.pattern = "#?[0-9a-fA-F]{6}";
  hex.title = "6桁のカラーコード（例 #124897）";
  hex.setAttribute("aria-label", "文字色のカラーコード");
  hex.spellcheck = false;
  label.after(color, hex);
  get("reset-item-text-color").textContent = "標準色";
  get("reset-item-text-color").addEventListener("click", () => {
    hex.value = color.value.toUpperCase();
  });
  hex.addEventListener("input", () => {
    if (!hex.value || !hex.validity.valid) return;
    color.value = "#" + hex.value.replace(/^#/, "");
    color.dispatchEvent(new Event("input", { bubbles:true }));
  });
  hex.addEventListener("blur", () => { hex.value = color.value.toUpperCase(); });

  const font = get("item-latin-font");
  get("item-latin-font-field").firstChild.textContent = "英数字の書体";
  const details = font.closest("details");
  const options = details.querySelector(".property-detail-body");
  options.className = "type-options";
  details.replaceWith(options);

  const help = get("text-markup-help");
  help.classList.add("property-details");
  help.querySelector("summary").textContent = "一部の文字だけ変える（タグの使い方）";

  const rows = [
    ["letter-spacing", "日本語の字間", "自動", 400, -100],
    ["line-gap", "日本語とローマ字の行間", "標準", 200, -100],
    ["japanese-width", "日本語の横幅", "100%", 200, 25],
    ["roman-width", "ローマ字の横幅", "自動", 200, 25],
  ];
  const refreshRows = rows.map(([id, name, action, maximum, minimum]) => {
    const input = get(id);
    const row = input.closest("label");
    const group = document.createElement("div");
    group.className = "type-row";
    row.replaceWith(group);
    group.append(row);
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "type-reset";
    reset.textContent = action;
    reset.setAttribute("aria-label", name + "を" + action + "に戻す");
    group.append(reset);
    reset.addEventListener("click", () => {
      input.value = id === "japanese-width" ? "100" : "";
      input.dispatchEvent(new Event("input", { bubbles:true }));
      if (id === "line-gap") input.dispatchEvent(new Event("blur"));
    });
    const update = addSlider(id, name, maximum, minimum);
    return () => {
      if (row.hidden) return;
      update();
      if (action === "自動") reset.setAttribute("aria-pressed", String(input.value === ""));
    };
  });

  return () => {
    if (get("inspector").hidden) return;
    if (document.activeElement !== hex) hex.value = color.value.toUpperCase();
    const current = get("latin-font").selectedOptions[0]?.text;
    const title = current ? "既定 · " + current : "既定書体を使う";
    if (font.options[0].text !== title) font.options[0].text = title;
    for (const update of refreshRows) update();
  };
}

function setupControls() {
  setupLibraryShortcuts();
  const captions = {
    "add-text":"地名・\nローマ字", "add-label":"テキスト", "add-image":"画像",
    "add-overpass":"オーバーパス", "add-landmark-arrow":"著名地点用",
  };
  for (const [id, caption] of Object.entries(captions)) {
    const button = get(id);
    button.setAttribute("aria-label", button.dataset.label);
    button.lastChild.textContent = caption;
  }
  const sync = [
    setupTextSettings(),
    routeChoices(),
    addSlider("route-scale","マーク全体の大きさ",300),
    addSlider("item-size","選択した項目の大きさ",200),
    addSlider("road-width","道路線の幅",600),
    ...["template","direction-layout","landmark-layout","distance-layout","board-blue","frame"].map(wrapChoice),
  ];
  const update = () => sync.forEach(refresh => refresh());
  // The editor redraws the SVG after selection, drag, undo and project loading.
  new MutationObserver(update).observe(get("stage").querySelector("svg"), { childList:true });
  get("editor-workspace").addEventListener("change", update);
  get("inspector").addEventListener("input", update);
  get("editor-workspace").addEventListener("focusout", () => queueMicrotask(update));
  update();
  setupMobilePanels();
}

function setupMobilePanels() {
  const workspace = get("editor-workspace");
  const mobile = matchMedia("(max-width:900px)");
  const grip = document.createElement("button");
  grip.id = "sheet-grip";
  grip.type = "button";
  grip.setAttribute("aria-label", "パネルの高さを変更。上下にドラッグ、またはタップで切り替え");
  document.querySelector(".preview-panel").append(grip);
  const panel = document.createElement("button");
  panel.type = "button";
  panel.id = "panel-size";
  document.querySelector(".zoom-controls").before(panel);
  const screen = window.visualViewport;
  let slide;
  let expanded = false;
  function setHeight(ratio) {
    expanded = ratio >= 45;
    workspace.style.setProperty("--dock-height", ratio + "dvh");
    panel.textContent = expanded ? "パネル縮小" : "パネル拡大";
    panel.setAttribute("aria-pressed",String(expanded));
  }
  setHeight(36);
  panel.onclick = () => setHeight(expanded ? 36 : 56);
  grip.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    const sheet = workspace.dataset.dock === "tools" ? get("tool-palette") : get("properties");
    slide = { id:event.pointerId, y:event.clientY, height:sheet.getBoundingClientRect().height, moved:false };
    grip.setPointerCapture(event.pointerId);
  });
  grip.addEventListener("pointermove", event => {
    if (slide?.id !== event.pointerId) return;
    const delta = slide.y - event.clientY;
    if (!slide.moved && Math.abs(delta) < 4) return;
    slide.moved = true;
    setHeight(Math.min(60,Math.max(18,100 * (slide.height + delta) / innerHeight)));
  });
  grip.addEventListener("pointerup", event => {
    if (slide?.id !== event.pointerId) return;
    if (!slide.moved) panel.click();
    else if (slide.height + slide.y - event.clientY < 85) workspace.querySelector('button[data-dock="none"]').click();
    slide = null;
  });
  grip.addEventListener("lostpointercapture", () => { slide = null; });
  grip.onclick = event => { if (!event.detail) panel.click(); };

  function adjustScreen() {
    const keyboard = mobile.matches && screen && screen.scale === 1 && innerHeight - screen.height > 110;
    document.body.classList.toggle("keyboard-open", Boolean(keyboard));
    if (keyboard) {
      document.body.style.setProperty("--screen-height", screen.height + "px");
      document.activeElement?.closest(".editor-pages input,.editor-pages textarea")?.scrollIntoView({block:"nearest"});
    } else document.body.style.removeProperty("--screen-height");
  }
  screen?.addEventListener("resize", adjustScreen);
  mobile.addEventListener("change", adjustScreen);
}

enableTouchView();
setupControls();
