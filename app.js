import { isProjectLink, projectFile, projectUrl, readProjectLink } from "./project-link.js";
import { arrowLabels, arrowPart, board, boardBlues, bridgeDefaults, customArrow, defaultArrowheadFactor, defaultBoardBlue, defaultLineGap, defaultRoadFlatMargin, directionLayoutDefaults, expresswayPanel, interchangeRows, frames, guidanceTextHeight, guidanceTextPresets, isPlainTextFigure, junctions, landmarkArrowPart, landmarkPanelDefault, ringPoints, roundaboutDefaults, templates, textBoxDefaults, pictogramPaths } from "./templates.js";
import { arrowAnchors, arrowEnds, arrowSnapGuides, boxAnchors, snapArrow } from "./arrow-snap.js";
import { hasDistanceDigitStyle, latinFontNames, layoutKey, minFigureScale, newItem, normalizeImageCrop, normalizeNumber, normalizeSize, normalizeTextWidth, restoreEditor, sizeLimits, starterItems, storageKey, templateFor, templateJunction } from "./editor-state.js";
import { constrain, defaultItemTextColor, drawSign, geometryFor, onBoard, ringPath, roadOverlaps, setAddressDigitFont, signLayerOrder, svgNode, usesLatinFont, warningsFor } from "./sign.js";
import { cellText, plainText } from "./text-markup.js";
import { arcRoadOutline, arcRoadPart, cornerRoadPart, curvedRoadPath, defaultRoadWidth, joinedRoadParts, maxEndRetraction, recognizeRoadNetwork, roadArrowModes, roadArrowOutline, roadCenterline, roadPart, roadWidth, straightRoadJoin } from "./road-drawing.js";
import { setupReferenceImage } from "./reference-image.js";
import { applyHelveticaSvg } from "./helvetica-font.js";
import { readJapaneseFontFile, saveJapaneseFontFile } from "./japanese-font.js";
import { isLocalLatin, listLatinFonts, loadLatinFont, registerLatinFont } from "./latin-font.js";
import { languageFontStatus, onLanguageFontChange } from "./multilingual.js";
import { contourPath, drawContours } from "./standard-contours.js";
import { setupSignCatalog } from "./sign-catalog.js";
import { buildSteelBack, createShareImage, downloadFile, lightSteelBack, setupSignOutput } from "./sign-output.js";
import { searchKey, setupLibrary } from "./studio.js";
import { readBoardImage } from "./image-import.js";

const byId = id => document.getElementById(id);
const workspace = byId("editor-workspace");
const viewport = workspace.querySelector(".viewport");
const smallScreen = matchMedia("(max-width: 900px)");
const controls = {
  template: byId("template"), frame: byId("frame"),
  boardBlue: byId("board-blue"),
  boardWidth: byId("board-width"), boardHeight: byId("board-height"),
  textPreset: byId("text-size-preset"),
  badgeName: byId("badge-name"), badgeCode: byId("badge-code"), badgeSubtitle: byId("badge-subtitle"),
  stage: byId("stage"), selection: byId("selection"), inspector: byId("inspector"),
  place: byId("place"), roman: byId("roman"), distance: byId("distance"), singleText: byId("single-text"), boxText: byId("box-text"),
  spacing: byId("letter-spacing"), lineGap: byId("line-gap"),
  textWidth: byId("text-width"), textHeight: byId("text-height"), japaneseWidth: byId("japanese-width"), romanWidth: byId("roman-width"),
  route: byId("route"), number: byId("number"), size: byId("item-size"), routeScale: byId("route-scale"),
  dx: byId("offset-x"), dy: byId("offset-y"), reset: byId("reset"),
  resetLayout: byId("reset-layout"), download: byId("download"),
  fontStatus: byId("font-status"), selectionStatus: byId("selection-status"),
  latinFont: byId("latin-font"), itemLatinFont: byId("item-latin-font"), placeLatin: byId("place-latin"), arialLocal: byId("arial-local"),
  arialFile: byId("arial-file"), arialError: byId("arial-error"),
  japaneseFont: byId("japanese-font"), japaneseFontFile: byId("japanese-font-file"), japaneseFontStatus: byId("japanese-font-status"),
  distanceDigitStyle: byId("distance-digit-style"),
  addressKanjiWeight: byId("address-kanji-weight"),
  textWeight: byId("text-weight"),
};
const kindLabel = { text: "地名・ローマ字", label: "単体テキスト", textbox: "テキストボックス", enclosure: "地名の囲い", specimen: "PDF標識", image: "貼り付け画像", route: "路線番号", distance: "距離表示", roadname: "道路通称名", expressway: "高速道路番号", noentry: "進入禁止", bridge: "橋" };
Object.assign(kindLabel, { train: "鉄道アイコン", bus: "バスアイコン", roadside: "道の駅アイコン",
  "landmark-arrow": "著名地点の矢印",
  tunnel: "トンネルアイコン", car: "車のアイコン", radio: "ラジオアイコン",
  phone: "非常電話アイコン", layby: "待避所アイコン", emergencyBay: "非常駐車帯アイコン" });
const hasTextWidth = kind => kind === "text" || kind === "distance" || kind === "label";
const hasTextWeight = kind => ["text", "distance", "label", "textbox", "roadname"].includes(kind);
const hasJapaneseSpacing = kind => kind === "text" || kind === "roadname" || isPlainTextFigure(kind);
const straightFigureKinds = { line: "直線道路", striped: "しま模様", overpass: "オーバーパス", bridge: "橋", arrow: "矢印" };
const straightArrowKind = spec => spec?.line?.length === 2 ? spec.roadStyle ?? (spec.road ? "line" : "arrow") : null;
const previousProject = readStored(storageKey);
const state = restoreEditor(previousProject ?? {});
const archiveKey = `${storageKey}:archive`;
const storedArchive = readStored(archiveKey);
let pastProjects = Array.isArray(storedArchive) ? storedArchive.filter(entry => entry?.document && Number.isFinite(new Date(entry.savedAt).getTime())) : [];
let canResume = Boolean(previousProject && typeof previousProject === "object");
const currentBlue = () => state.boardBlue === defaultBoardBlue && state.junction !== "blank"
  ? templates[state.id].boardColor ?? board.blue : boardBlues[state.boardBlue].color;
let selectedArrow = null;
let selectedBadgePart = "";
let multiSelectMode = false;
let drawingRoad = null;
let roadJoin = null;
let placement = null;
let clipboard;
let handMode = false;
let spaceHeld = false;
let panning;
let viewX = 0;
let viewY = 0;
function syncModes() {
  const movingView = handMode || spaceHeld;
  byId("select-mode").setAttribute("aria-pressed", String(!movingView && !placement && !multiSelectMode && !drawingRoad));
  byId("pan-mode").setAttribute("aria-pressed", String(movingView));
  byId("multi-select-mode").setAttribute("aria-pressed", String(multiSelectMode));
  viewport.classList.toggle("hand", movingView);
  byId("pan-hint").hidden = !handMode;
}
function chooseMode(mode) {
  if (drawingRoad || drag) return;
  setPlacement(null);
  handMode = mode === "pan";
  multiSelectMode = mode === "multi";
  syncModes();
  svg.focus({ preventScroll: true });
}
byId("select-mode").addEventListener("click", () => chooseMode("select"));
byId("stop-tool").addEventListener("click", () => {
  chooseMode("select");
  if (selectionCount()) showSelectionPanel();
});
byId("pan-mode").addEventListener("click", () => chooseMode(handMode ? "select" : "pan"));
byId("multi-select-mode").addEventListener("click", () => {
  chooseMode(multiSelectMode ? "select" : "multi");
});
const selectedIds = new Set();
const selectedArrows = new Set();
function selectionCount() { return selectedIds.size + selectedArrows.size; }
function clearSelection() { selectedIds.clear(); selectedArrows.clear(); selectedBadgePart = ""; }
function normalizeSelection() {
  const ids = new Set(currentItems().map(item => item.id));
  for (const id of selectedIds) if (!ids.has(id)) selectedIds.delete(id);
  const active = currentTemplate();
  for (const index of selectedArrows) if (!active.arrows[index] || active.hiddenArrows[index]) selectedArrows.delete(index);
}
const headDirections = ["straight", "left", "right", "diagonal"];
function arrowEndAdjustments(spec, head, tail, movingEnd = "head") {
  head = Number.isFinite(head) ? head : 0;
  tail = Number.isFinite(tail) ? tail : 0;
  if (spec.line?.length === 2) {
    const [[x1, y1], [x2, y2]] = spec.line;
    const span = Math.hypot(x2 - x1, y2 - y1);
    // Keep the two ends distinct in floating-point calculations.
    const usable = maxEndRetraction(span);
    if (movingEnd === "tail") tail = Math.max(-usable - head, tail);
    else head = Math.max(-usable - tail, head);
    return { head, tail, headMin: -usable - tail, tailMin: -usable - head };
  }
  const headMin = spec.headMin ?? -200, tailMin = spec.tailMin ?? -600;
  return { head: Math.max(headMin, head), tail: Math.max(tailMin, tail), headMin, tailMin };
}
const radiansPerDegree = Math.PI / 180;
const arrowSize = value => Number.isFinite(value) ? Math.max(25, value) : 100;
const arrowScale = settings => arrowSize(settings.size) / 100;
const arrowheadFactor = (settings, key, minimum) => Number.isFinite(settings[key]) ? Math.max(minimum, settings[key]) : defaultArrowheadFactor;
const arrowheadFields = [["arrowhead-length", "headLengthFactor", 0.01], ["arrowhead-width", "headWidthFactor", 0]];
const arrowDefaultWidth = spec => spec?.baseWidth ?? (spec?.ringCenter ? roundaboutDefaults.width : defaultRoadWidth);
const arrowMaxWidth = spec => spec?.ringCenter ? roundaboutDefaults.radius - roundaboutDefaults.minInnerRadius
  : Math.max(600, arrowDefaultWidth(spec));
const arrowMinWidth = spec => Math.min(20, arrowDefaultWidth(spec));
function arrowRoadWidth(settings, spec) {
  const value = settings.roadWidth ?? settings.startWidth ?? settings.endWidth;
  return Number.isFinite(value) ? roadWidth(value, arrowMinWidth(spec), arrowMaxWidth(spec)) : arrowDefaultWidth(spec);
}
const supportsRoadArrows = spec => spec?.road && spec.line && !spec.roadStyle && !spec.circular?.closed;
const roadArrowMode = (spec, settings) => supportsRoadArrows(spec) && roadArrowModes.includes(settings.roadArrows)
  ? settings.roadArrows : "none";
const roundTenth = value => Math.round(value * 10) / 10;
const minBlankBoardExtent = 100;
const boardExtent = (value, minimum, fallback = minimum) => Number.isFinite(value)
  ? Math.max(minimum, Math.min(10000, Math.round(value / 100) * 100)) : fallback;
const defaultBoardExtent = (template, axis) => template[axis] ?? board[axis];
const boardMinimum = (template, axis, blank = state.junction === "blank") =>
  blank && !template.plateArtwork && !template.roadnameBase ? minBlankBoardExtent : defaultBoardExtent(template, axis);
const draftRoadWidth = ({ width, height }) => Math.min(defaultRoadWidth, Math.max(20, Math.min(width, height) * 0.12));
const rotationAngle = value => Number.isFinite(value)
  ? ((Math.round((value % 360) * 1000) + 360000) % 360000) / 1000 : 0;
const snapRotation = angle => Math.round(angle / 15) * 15;
// A sketched straight road keeps its original heading even when its edits are reset.
const arrowRotation = (spec, settings) => spec.baseAngle === undefined ? rotationAngle(settings.angle)
  : spec.baseAngle + (Number.isFinite(settings.angle) ? settings.angle % 360 : 0);
function rotateVector([x, y], angle) {
  const cos = Math.cos(angle * radiansPerDegree), sin = Math.sin(angle * radiansPerDegree);
  return [x * cos - y * sin, x * sin + y * cos];
}
const vectorAngle = ([x, y]) => Math.atan2(y, x) / radiansPerDegree;
function arrowSettings(index) {
  return state.arrowTransforms[layoutKey(state.id, state.junction)]?.[index] ?? {};
}
function activeArrowLayout() {
  const template = templateFor(state.id, state.junction);
  const added = state.addedArrows[layoutKey(state.id, state.junction)];
  if (!added?.length) return template;
  const arrows = [...template.arrows], arrowSpecs = [...template.arrowSpecs];
  added.forEach((road, index) => {
    const { points, ...spec } = customArrow(index, road);
    arrows.push(points);
    arrowSpecs.push(spec);
  });
  return { ...template, arrows, arrowSpecs };
}
function currentTemplate() {
  const template = activeArrowLayout();
  const size = state.boardSizes[layoutKey(state.id, state.junction)] ?? {};
  const fixedBoard = template.plateArtwork || template.roadnameBase;
  const width = fixedBoard ? template.width : boardExtent(size.width, boardMinimum(template, "width"), defaultBoardExtent(template, "width"));
  const height = fixedBoard ? template.height : boardExtent(size.height, boardMinimum(template, "height"), defaultBoardExtent(template, "height"));
  const lengths = state.arrowLengths[layoutKey(state.id, state.junction)] ?? {};
  const arrowPivots = [];
  const arrowSpecs = [...template.arrowSpecs];
  const deletedArrows = template.arrowSpecs.map((spec, index) => Boolean(spec.replacement) || arrowSettings(index).hidden === true);
  const hiddenArrows = deletedArrows.map((deleted, index) => deleted || arrowSettings(index).layerHidden === true);
  const layerOrder = state.layerOrders[layoutKey(state.id, state.junction)];
  const plateColor = /^#[0-9a-f]{6}$/i.test(size.plateColor) ? size.plateColor : template.plateColor;
  return { ...template, width, height, plateColor, blue: currentBlue(), arrowPivots, arrowSpecs, deletedArrows, hiddenArrows, layerOrder, arrows: template.arrows.map((points, index) => {
    const spec = template.arrowSpecs[index];
    const settings = arrowSettings(index);
    const endAdjustments = arrowEndAdjustments(spec, lengths[spec.key], settings.tail);
    const { head: delta, tail } = endAdjustments;
    const dx = Number.isFinite(settings.dx) ? settings.dx : 0;
    const dy = Number.isFinite(settings.dy) ? settings.dy : 0;
    const angle = arrowRotation(spec, settings);
    const scale = arrowScale(settings);
    const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
    const top = Math.min(...ys);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (top + Math.max(...ys)) / 2;
    const lineWidth = arrowRoadWidth(settings, spec);
    const roadArrows = roadArrowMode(spec, settings);
    const shaftArrow = spec.line && !spec.road;
    const headLengthFactor = arrowheadFactor(settings, "headLengthFactor", 0.01);
    const headWidthFactor = arrowheadFactor(settings, "headWidthFactor", 0);
    let ends = spec, circular = spec.circular;
    const useLayoutOutline = spec.layoutOutline && !delta && !tail && lineWidth === arrowDefaultWidth(spec) && roadArrows === "none"
      && headLengthFactor === defaultArrowheadFactor && headWidthFactor === defaultArrowheadFactor;
    if (circular && (delta || tail || lineWidth !== arrowDefaultWidth(spec))) {
      const part = arcRoadPart(spec.key, spec.line, lineWidth, circular.closed, tail, delta);
      points = part.points;
      ends = part;
      circular = part.circular;
      arrowSpecs[index] = { ...spec, curved: Boolean(circular), circular,
        headIndices: part.headIndices, tailIndices: part.tailIndices };
    } else if (spec.ringCenter && lineWidth !== arrowDefaultWidth(spec)) {
      points = ringPoints(...spec.ringCenter, lineWidth);
    } else if (spec.road && spec.layoutOutline && !circular && !useLayoutOutline) {
      const line = [...spec.line];
      line[0] = line[0].map((v, i) => v + tail * spec.tail[i]);
      line[line.length - 1] = line.at(-1).map((v, i) => v + delta * spec.head[i]);
      ends = roadPart(spec.key, line, lineWidth, lineWidth, spec.curved);
      points = ends.points;
    } else if (shaftArrow && (delta || tail || lineWidth !== arrowDefaultWidth(spec) || headLengthFactor !== defaultArrowheadFactor || headWidthFactor !== defaultArrowheadFactor)) {
      const line = [...spec.line];
      line[0] = line[0].map((value, i) => value + spec.tail[i] * tail);
      line[line.length - 1] = line.at(-1).map((value, i) => value + spec.head[i] * delta);
      ends = spec.landmarkArrow ? landmarkArrowPart(spec.key, line, lineWidth, spec.roadside)
        : arrowPart(spec.key, line, lineWidth, lineWidth, headLengthFactor, headWidthFactor);
      points = ends.points;
    } else if (spec.line && (lineWidth !== arrowDefaultWidth(spec) || roadArrows !== "none")) {
      const part = spec.endWidth ? cornerRoadPart(spec.key, spec.line, lineWidth, spec.endWidth * lineWidth / spec.baseWidth)
        : roadPart(spec.key, spec.line, lineWidth, lineWidth, spec.curved);
      points = part.points;
      arrowSpecs[index] = { ...spec, headIndices: part.headIndices, headPointIndices: part.headPointIndices, tailIndices: part.tailIndices };
    }
    if ((angle || spec.circular) && (ends.head || ends.tail)) {
      arrowSpecs[index] = { ...arrowSpecs[index], capDirections: {
        head: ends.head && rotateVector(ends.head, angle),
        tail: ends.tail && rotateVector(ends.tail, angle),
      } };
    }
    const { headIndices, tailIndices } = arrowSpecs[index];
    const resized = spec.circular || shaftArrow || (spec.road && spec.layoutOutline) ? points : points.map(([px, py], i) => {
      const movesWithHead = headIndices ? headIndices.includes(i) : i < 3 || i >= points.length - 2;
      const [hx, hy] = spec.head && movesWithHead ? spec.head : [0, 0];
      const [tx, ty] = tailIndices?.includes(i) ? spec.tail : [0, 0];
      return [px + hx * delta + tx * tail, py + hy * delta + ty * tail];
    });
    const transformPoint = ([x, y]) => {
      if (!angle && scale === 1) return [x + dx, y + dy];
      const [rx, ry] = rotateVector([(x - cx) * scale, (y - cy) * scale], angle);
      return [cx + dx + rx, cy + dy + ry];
    };
    let placed = resized.map(transformPoint);
    // Store the point relative to the chord so resizing and rotation preserve the bend.
    const bend = settings.bend;
    if (straightArrowKind(spec) === "line" && Number.isFinite(bend?.fraction) && Number.isFinite(bend.offset)) {
      const { tail: a, head: b } = arrowEnds(placed, arrowSpecs[index]);
      const vx = b[0] - a[0], vy = b[1] - a[1];
      const length = Math.hypot(vx, vy);
      if (length > 0.01) {
        const k = bend.offset * scale / length;
        const point = [a[0] + vx * bend.fraction - vy * k, a[1] + vy * bend.fraction + vx * k];
        const part = roadPart(spec.key, [a, point, b], lineWidth * scale, lineWidth * scale, true);
        placed = part.points;
        arrowSpecs[index] = { ...spec, line: part.line, curved: true, bendPoint: point, label: "曲線道路",
          headIndices: part.headIndices, tailIndices: part.tailIndices, headPointIndices: undefined,
          capDirections: { head: part.head, tail: part.tail } };
      }
    }
    if (spec.roadStyle === "overpass") {
      const rim = Number.isFinite(settings.overpassRim) ? Math.max(0, settings.overpassRim) : lineWidth * 0.35;
      arrowSpecs[index] = { ...arrowSpecs[index], overpassRim: rim * scale };
    }
    const drawing = arrowSpecs[index].bendPoint
      ? (roadArrows === "none" ? { d: curvedRoadPath(placed), points: placed } : roadArrowOutline(placed, roadArrows, true))
      : useLayoutOutline ? drawContours([spec.layoutOutline], transformPoint)
      : ends.outline ? { d: contourPath(ends.outline, transformPoint), points: placed }
      : ends.contourPaths ? drawContours(ends.contourPaths, transformPoint) : circular ? arcRoadOutline({
      ...circular, center: transformPoint(circular.center), radius: circular.radius * scale,
      width: circular.width * scale, start: circular.start + angle * radiansPerDegree,
      startExtension: circular.startExtension * scale, endExtension: circular.endExtension * scale,
    }, roadArrows) : roadArrows === "none" ? null : roadArrowOutline(placed, roadArrows, arrowSpecs[index].curved);
    if (drawing) arrowSpecs[index] = { ...arrowSpecs[index], roadArrows, arrowDrawing: drawing };
    arrowSpecs[index] = { ...arrowSpecs[index], endAdjustments };
    const frameAngle = spec.baseAngle === undefined ? 0 : angle;
    const corners = drawing ? rotatedCorners(drawing.points, frameAngle)
      : boxAnchors(pointBounds(resized)).slice(0, 4).map(transformPoint);
    const bends = !spec.curved && spec.line ? spec.line.slice(1, -1).map(transformPoint) : [];
    arrowPivots.push({ x: cx + dx, y: cy + dy, corners, bends });
    return placed;
  }) };
}
const currentFrame = () => frames[state.frame];
function currentItems() {
  const key = layoutKey(state.id, state.junction);
  return state.layouts[key] ??= starterItems(currentTemplate(), undefined, { randomPlaces: true });
}
function originalOffset(item) {
  const originals = templates[state.id].layouts[state.junction].items;
  const source = originals?.find(entry => entry.id === item.id && entry.kind === item.kind &&
    entry.x === item.x && entry.y === item.y);
  return { dx: source?.dx ?? 0, dy: source?.dy ?? 0 };
}
function movedFromOriginal(item) {
  const { dx, dy } = originalOffset(item);
  return item.dx !== dx || item.dy !== dy;
}
const selectedItem = () => currentItems().find(item => item.id === state.selected);
let font;
let distanceFont;
const japaneseFonts = new Map();
const japaneseFont = () => japaneseFonts.get(state.japaneseFont)?.face ?? font;
const bundledLatin = {};
let arial;
let fontsLoading = true;
const localLatin = new Map();
const latinFace = key => localLatin.get(key)?.face ?? (key === "arial" ? arial : null) ?? bundledLatin[key];
const activeLatinFont = () => latinFace(state.latinFont) ? state.latinFont : Object.keys(latinFontNames).find(latinFace);
const latinFont = () => latinFace(activeLatinFont());
const itemGeometry = (item, linkedLength, japanese = japaneseFont()) =>
  geometryFor(item, japanese, latinFace(item.latinFont) ?? latinFont() ?? japanese, linkedLength, distanceFont, latinFace);
const hasLatinFontSetting = kind => isPlainTextFigure(kind) || ["text", "distance", "route", "roadname", "expressway"].includes(kind);
let elements;
let artwork;
let drag;
let resetBackup;
let zoom = 100;
const history = { past: [], future: [], current: null, group: null, lastGroup: null };

function snapshot() {
  return { state: structuredClone(state), arial, reference: renderReference?.historyToken?.() ?? 0 };
}

function sameDocument(a, b) {
  if (!a || !b || a.arial !== b.arial || a.reference !== b.reference) return false;
  const { selected: ignoredA, ...documentA } = a.state;
  const { selected: ignoredB, ...documentB } = b.state;
  return JSON.stringify(documentA) === JSON.stringify(documentB);
}

function updateHistoryButtons() {
  byId("undo").disabled = !(drawingRoad ? drawingRoad.undo : history.past).length;
  byId("redo").disabled = !(drawingRoad ? drawingRoad.redo : history.future).length;
}

function recordHistory() {
  const next = snapshot();
  if (history.current && !sameDocument(history.current, next)) {
    if (!history.group || history.group !== history.lastGroup) {
      history.past.push(history.current);
      if (history.past.length > 100) history.past.shift();
    }
    history.future = [];
    history.lastGroup = history.group;
  }
  history.current = next;
  updateHistoryButtons();
}

function travelHistory(backward) {
  if (drawingRoad) {
    const from = backward ? drawingRoad.undo : drawingRoad.redo;
    const to = backward ? drawingRoad.redo : drawingRoad.undo;
    if (!drag && from.length) {
      to.push(draftLayerSnapshot());
      Object.assign(drawingRoad, from.pop());
      renderRoadDraft();
    }
    return;
  }
  const source = backward ? history.past : history.future;
  const destination = backward ? history.future : history.past;
  if (!source.length) return;
  endDrag();
  destination.push(snapshot());
  const target = source.pop();
  const { projectId, projectName } = state;
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, structuredClone(target.state));
  if (projectId) Object.assign(state, { projectId, projectName });
  selectedArrow = null;
  clearSelection();
  if (state.selected) selectedIds.add(state.selected);
  arial = target.arial;
  renderReference?.restoreHistory?.(target.reference);
  history.group = null;
  history.lastGroup = null;
  resetBackup = null;
  byId("undo-reset").hidden = true;
  syncBoard();
  render();
  persist();
  history.current = snapshot();
  updateHistoryButtons();
}

byId("undo").addEventListener("click", () => travelHistory(true));
byId("redo").addEventListener("click", () => travelHistory(false));
document.addEventListener("keydown", event => {
  if (event.target.closest?.("dialog, input[type=search]")) return;
  if (byId("editor-workspace").hidden || event.isComposing || !(event.ctrlKey || event.metaKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key !== "z" && key !== "y") return;
  event.preventDefault();
  travelHistory(key === "z" && !event.shiftKey);
});
document.addEventListener("input", event => {
  if (event.target.closest?.("dialog, input[type=search]")) return;
  if (["INPUT", "TEXTAREA"].includes(event.target?.tagName)) history.group = `input:${event.target.id}:${state.selected}`;
}, true);
document.addEventListener("focusout", () => { history.group = null; history.lastGroup = null; }, true);
document.addEventListener("pointerdown", () => { history.group = null; history.lastGroup = null; }, true);

function setViewPosition(x, y) {
  const { width, height } = svg.getBoundingClientRect();
  // Keep part of the sign visible so it can always be grabbed again.
  const maxX = Math.max(0, (viewport.clientWidth + width) / 2 - Math.min(40, width / 2));
  const maxY = Math.max(0, (viewport.clientHeight + height) / 2 - Math.min(40, height / 2));
  viewX = Math.max(-maxX, Math.min(maxX, x));
  viewY = Math.max(-maxY, Math.min(maxY, y));
  controls.stage.style.setProperty("--view-x", `${viewX}px`);
  controls.stage.style.setProperty("--view-y", `${viewY}px`);
}

function setZoom(value) {
  const previous = zoom;
  zoom = Math.max(25, Math.min(500, Math.round(value)));
  controls.stage.style.setProperty("--zoom", `${zoom / 100}`);
  byId("zoom-reset").textContent = `${zoom}%`;
  byId("zoom-out").disabled = zoom === 25;
  byId("zoom-in").disabled = zoom === 500;
  // The pan offsets are relative to the canvas center, so keep that point fixed.
  const scale = zoom / previous;
  setViewPosition(viewX * scale, viewY * scale);
}
function fitView() {
  setZoom(100);
  setViewPosition(0, 0);
}
byId("zoom-out").addEventListener("click", () => setZoom(zoom - 25));
byId("zoom-in").addEventListener("click", () => setZoom(zoom + 25));
byId("zoom-reset").addEventListener("click", fitView);
viewport.addEventListener("wheel", event => {
  if (drag || event.altKey || event.shiftKey || !event.deltaY) return;
  event.preventDefault();
  const delta = event.deltaY * (event.deltaMode ? 16 : 1);
  setZoom(zoom * Math.exp(-Math.max(-180, Math.min(180, delta)) / 650));
}, { passive: false });
viewport.addEventListener("pointerdown", event => {
  if (drag || panning || !(event.button === 1 || ((handMode || spaceHeld) && event.button === 0))) return;
  event.preventDefault();
  event.stopPropagation();
  viewport.setPointerCapture(event.pointerId);
  viewport.classList.add("panning");
  panning = { id: event.pointerId, x: event.clientX - viewX, y: event.clientY - viewY };
}, true);
viewport.addEventListener("pointermove", event => {
  if (panning?.id !== event.pointerId) return;
  setViewPosition(event.clientX - panning.x, event.clientY - panning.y);
});
viewport.addEventListener("lostpointercapture", event => {
  if (panning?.id !== event.pointerId) return;
  panning = null;
  viewport.classList.remove("panning");
});

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    // Storage can be disabled or full. Keep editing in memory.
    return false;
  }
}

function readStored(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

function showEditor(open) {
  byId("start-screen").hidden = open;
  byId("editor-workspace").hidden = !open;
  byId("editor-toolbar").hidden = !open;
  byId("project-tabs").hidden = open;
  byId("skip-to-content").href = open ? "#editor-workspace" : "#start-title";
  if (open) {
    ensureEditorFonts();
    render();
    fitView();
    svg.focus({ preventScroll: true });
  }
  else {
    renderStartProjects();
    byId("start-title").focus({ preventScroll: true });
  }
}

function filterProjects() {
  const query = searchKey(byId("saved-search").value);
  const list = byId("past-project-list");
  for (const card of list.children) card.hidden = !searchKey(card.textContent).includes(query);
  byId("no-matching-projects").hidden = !list.childElementCount || Boolean(list.querySelector("button:not([hidden])"));
}
byId("saved-search").addEventListener("input", filterProjects);

let projectPreviewCache = new WeakMap();
let sharedEntry;
function refreshFontPreviews() {
  projectPreviewCache = new WeakMap();
  if (sharedEntry) renderSharedPreview();
  if (!workspace.hidden) render();
  else if (!byId("saved-project-panel").hidden) renderSavedProjectPreviews();
}
onLanguageFontChange(refreshFontPreviews);

function projectPreview(entry, index) {
  let preview = projectPreviewCache.get(entry);
  if (!preview) {
    const previousState = { ...state };
    try {
      for (const key of Object.keys(state)) delete state[key];
      Object.assign(state, entry === sharedEntry ? entry.document : restoreEditor(entry.document));
      const template = currentTemplate();
      const items = currentItems();
      const localStatus = localLatinStatus(items.filter(item => !item.hidden));
      const sources = items.some(item => item.kind === "bridge") ? bridgeSources(template) : [];
      const elements = Object.fromEntries(items.map(item =>
        [item.id, itemGeometry(item, linkedBridgeSpan(item, sources))]));
      if (entry === sharedEntry) {
        const missing = items.some(item => !item.hidden && elements[item.id].unsupported.length);
        byId("shared-status").textContent = localStatus || (missing
          ? languageFontStatus() || "一部の文字を表示できません。編集画面で書体を確認してください。" : "");
      }
      const joined = previewRoadJoin(template);
      const artwork = drawSign(joined ?? template, items, elements, currentFrame(), `saved-${index}-`);
      preview = svgNode("svg", {
        viewBox: `0 0 ${template.width} ${template.height}`,
        width: template.width,
        height: template.height,
      }, [artwork.defs, artwork.painted]);
      projectPreviewCache.set(entry, preview);
    } finally {
      for (const key of Object.keys(state)) delete state[key];
      Object.assign(state, previousState);
    }
  }
  return preview.cloneNode(true);
}

function renderSavedProjectPreviews() {
  const list = byId("past-project-list");
  for (const card of list.children) {
    const index = Number(card.dataset.project);
    const entry = pastProjects[index];
    if (entry) card.querySelector(".saved-preview").replaceChildren(projectPreview(entry, index));
  }
}

function renderStartProjects() {
  byId("resume-project").hidden = !canResume;
  byId("no-saved-projects").hidden = pastProjects.length > 0;
  const date = new Intl.DateTimeFormat("ja-JP", { dateStyle: "short", timeStyle: "short" });
  byId("past-project-list").replaceChildren(...pastProjects.map(({ document: saved, savedAt }, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary";
    button.dataset.project = i;
    const preview = document.createElement("span");
    preview.className = "saved-preview";
    preview.setAttribute("aria-hidden", "true");
    preview.textContent = "プレビューを読み込み中";
    const title = document.createElement("strong");
    title.textContent = projectTitle(saved);
    const detail = document.createElement("span");
    const code = saved.junction === "blank" ? "白紙" : templates[saved.id]?.code;
    detail.textContent = [code, pastProjects[i].id ? "保存済み" : "自動退避", date.format(savedAt)].filter(Boolean).join(" ・ ");
    button.append(preview, title, detail);
    return button;
  }));
  filterProjects();
  if (pastProjects.length && !byId("saved-project-panel").hidden) {
    ensureEditorFonts().then(renderSavedProjectPreviews);
  }
}

function projectTitle(saved) {
  const template = templates[saved.id];
  return saved.projectName ?? (saved.junction === "blank" ? "白紙から作成"
    : template?.fixed ? `${template.code}・${template.name}`
    : `${template?.code ?? "看板"}・${junctions[saved.junction] ?? "十字路"}`);
}

const projectTabs = [byId("new-project-tab"), byId("saved-project-tab")];
function selectProjectTab(tab) {
  byId("showcase").hidden = tab !== projectTabs[0];
  byId("start-title").textContent = tab.textContent;
  byId("template-search").parentElement.hidden = tab !== projectTabs[0];
  byId("saved-search").parentElement.hidden = tab !== projectTabs[1];
  byId("start-screen").scrollTop = 0;
  for (const entry of projectTabs) {
    const active = entry === tab;
    entry.setAttribute("aria-selected", String(active));
    entry.tabIndex = active ? 0 : -1;
    byId(entry.getAttribute("aria-controls")).hidden = !active;
  }
  if (tab === projectTabs[1]) renderStartProjects();
  else if (matchMedia("(min-width: 781px)").matches) {
    byId("start-title").scrollIntoView({ block: "start", behavior: "instant" });
  }
}
for (const tab of projectTabs) {
  tab.addEventListener("click", () => selectProjectTab(tab));
  tab.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? projectTabs[0] : event.key === "End" ? projectTabs[1]
      : projectTabs.find(entry => entry !== tab);
    selectProjectTab(next);
    if (next === projectTabs[0] && matchMedia("(min-width: 781px)").matches) {
      byId("start-title").focus({ preventScroll: true });
    } else next.focus();
  });
}

const saveProjectDialog = byId("save-project-dialog");
byId("save-project").addEventListener("click", () => {
  byId("save-project-name").value = projectTitle(state).slice(0, 80);
  byId("save-project-error").textContent = "";
  saveProjectDialog.showModal();
  byId("save-project-name").select();
});
byId("save-project-form").addEventListener("submit", event => {
  event.preventDefault();
  const projectName = byId("save-project-name").value.trim();
  if (!projectName) {
    byId("save-project-error").textContent = "作品名を入力してください。";
    return;
  }
  const projectId = state.projectId ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, "0")).join("");
  const savedDocument = structuredClone({ ...state, projectId, projectName });
  const next = [{ id: projectId, document: savedDocument, savedAt: Date.now() }, ...pastProjects.filter(entry => entry.id !== projectId)];
  try {
    localStorage.setItem(archiveKey, JSON.stringify(next));
  } catch {
    byId("save-project-error").textContent = "ブラウザーに保存できませんでした。ストレージの設定や空き容量を確認してください。";
    return;
  }
  Object.assign(state, { projectId, projectName });
  byId("project-name").textContent = projectName;
  if (resetBackup) Object.assign(resetBackup, { projectId, projectName });
  pastProjects = next;
  byId("saved-search").value = "";
  persist();
  history.current = snapshot();
  selectProjectTab(projectTabs[1]);
  byId("project-feedback").textContent = `「${projectName}」を保存しました。`;
  saveProjectDialog.close();
});

function openProject(next, archiveIndex = -1) {
  const requested = pastProjects[archiveIndex];
  const archive = [...pastProjects];
  if (canResume) {
    const { projectId, ...current } = state;
    const { selected: ignored, ...content } = restoreEditor(current);
    const snapshot = JSON.stringify(content);
    const duplicate = pastProjects.some(({ document: saved }) => {
      const { projectId, selected, ...normalized } = restoreEditor(saved);
      return JSON.stringify(normalized) === snapshot;
    });
    if (!duplicate) archive.unshift({ document: structuredClone(current), savedAt: Date.now() });
  }
  if (archive.length || pastProjects.length) {
    try { localStorage.setItem(archiveKey, JSON.stringify(archive)); }
    catch {
      if (readStored(storageKey)) {
        byId("start-status").textContent = "現在の看板をブラウザーに退避できませんでした。前回の続きから編集できます。";
        return;
      }
    }
  }
  pastProjects = archive;
  canResume = true;
  byId("start-status").textContent = "";
  byId("project-feedback").textContent = "";
  setPlacement(null);
  setDrawingRoad(false);
  byId("reference-remove").click();
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, next);
  clearSelection();
  selectedArrow = null;
  if (state.selected) selectedIds.add(state.selected);
  resetBackup = null;
  byId("undo-reset").hidden = true;
  roadJoin = null;
  Object.assign(history, { past: [], future: [], current: null, group: null, lastGroup: null });
  syncBoard();
  const saved = refresh();
  if (saved && requested && !requested.id) {
    const remaining = archive.filter(entry => entry !== requested);
    try {
      localStorage.setItem(archiveKey, JSON.stringify(remaining));
      pastProjects = remaining;
    } catch {
      // The current and previous versions remain available.
    }
  }
  setEditorPage("board");
  setDock("none");
  showEditor(true);
  chooseMode("select");
}

function renderStartPreviews(cards) {
  for (const card of cards) {
    const id = card.dataset.startTemplate;
    const template = templateFor(id === "blank" ? "advance" : id, id === "blank" ? "blank" : "cross");
    const width = template.width ?? board.width;
    if (template.fixed && font) {
      card.querySelector(".start-preview").replaceChildren(templatePreviewSvg(template, `card-${id}-`));
      continue;
    }
    if (template.capsuleModule || template.rectangularLandmarkModule) {
      const { defs, painted } = drawSign({ ...template, blue: template.boardColor }, [], {}, frames.line, `card-${id}-`);
      const preview = svgNode("svg", { viewBox: `0 0 ${width} ${template.height}`, width, height: template.height }, [defs, painted]);
      card.querySelector(".start-preview").replaceChildren(preview);
      continue;
    }
    const preview = svgNode("svg", { viewBox: `0 0 ${width} ${template.height}`, width, height: template.height }, [
      svgNode("rect", { width, height: template.height, fill: template.boardColor ?? board.blue }),
      svgNode("rect", { x: 21, y: 21, width: width - 42, height: template.height - 42, rx: 38, fill: "none", stroke: "white", "stroke-width": 15 }),
      ...template.arrows.map((points, index) => {
        const { outline, contourPaths, layoutOutline } = template.arrowSpecs[index];
        if (layoutOutline) return svgNode("path", { d: contourPath(layoutOutline), fill: board.white });
        if (contourPaths) return svgNode("path", { d: drawContours(contourPaths).d, fill: template.capsuleModule ? board.blue : board.white, "fill-rule": "evenodd" });
        return outline ? svgNode("path", { d: contourPath(outline), fill: "white" })
          : svgNode("polygon", { points: points.map(point => point.join(",")).join(" "), fill: "white" });
      }),
    ]);
    card.querySelector(".start-preview").replaceChildren(preview);
  }
}

function templatePreviewSvg(template, prefix) {
  const items = starterItems(template);
  const geometry = Object.fromEntries(items.map(item => [item.id, itemGeometry(item, undefined, font)]));
  const { width, height } = template;
  const { defs, painted } = drawSign({ ...template, blue: template.boardColor }, items, geometry,
    template.innerFrame ? frames.edge : frames.line, prefix);
  return svgNode("svg", { viewBox: `0 0 ${width} ${height}`, width, height }, [defs, painted]);
}

const showcaseTemplates = ["drawing-junction-roadname", "drawing-advance-roadname", "drawing-direction-123", "drawing-direction-127"];
async function templateShowcaseSign(id) {
  await ensureEditorFonts();
  if (!font || !latinFont()) throw new Error("Preview fonts unavailable");
  const template = templateFor(id, "cross");
  const svg = templatePreviewSvg(template, "showcase-");
  return { template, svg, artwork: svg };
}

async function loadShowcaseSigns() {
  const directory = new URL("./assets/kanbans/", import.meta.url);
  async function loadFile(filename) {
    const url = new URL(encodeURIComponent(filename), directory);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Sign HTTP ${response.status}`);
    const svg = new DOMParser().parseFromString(await response.text(), "image/svg+xml").documentElement;
    const size = svg.viewBox?.baseVal;
    if (svg.localName !== "svg" || !size || size.width <= 0 || size.height <= 0) {
      throw new Error("The sign SVG needs a viewBox");
    }
    const artwork = new Image();
    artwork.alt = "";
    artwork.src = url.href;
    await artwork.decode();
    return { template: { width: size.width, height: size.height }, svg, artwork };
  }
  async function availableSigns(requests) {
    return (await Promise.allSettled(requests)).flatMap(result => result.status === "fulfilled" ? [result.value] : []);
  }
  try {
    const response = await fetch(new URL("index.json", directory));
    if (response.ok) {
      const filenames = await response.json();
      if (Array.isArray(filenames)) {
        const files = [...new Set(filenames)].filter(file => typeof file === "string" && /^[^/\\]+\.svg$/i.test(file));
        const signs = await availableSigns(files.map(loadFile));
        if (signs.length) return signs;
      }
    }
  } catch {
    // The built-in signs can fill the showcase when the catalogue is unavailable.
  }
  return availableSigns(showcaseTemplates.map(templateShowcaseSign));
}

const svg = svgNode("svg", { tabindex: "0", "aria-label": "標識プレビュー" });
controls.stage.append(svg);
new ResizeObserver(() => {
  if (!workspace.hidden && !drag) {
    setViewPosition(viewX, viewY);
    render();
  }
}).observe(svg);
const renderReference = setupReferenceImage(svg, () => {
  recordHistory();
  persist();
});
const removedStartPresets = new Set(["drawing-advance", "drawing-junction", "drawing-advance-panel", "drawing-junction-panel"]);
const selectableTemplates = new Map(Object.entries(templates).filter(([id, template]) =>
  id.startsWith("drawing-") && !removedStartPresets.has(id) && !template.archived && !template.hideInStart));
const staticCardIds = new Set([...byId("start-choices").querySelectorAll("[data-start-template]")]
  .map(card => card.dataset.startTemplate));
const extraCards = [...selectableTemplates].filter(([id]) => !staticCardIds.has(id)).map(([id, template]) => {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "start-card";
  card.dataset.startTemplate = id;
  const preview = document.createElement("span");
  preview.className = "start-preview";
  preview.setAttribute("aria-hidden", "true");
  const title = document.createElement("strong");
  title.textContent = template.name;
  const detail = document.createElement("span");
  const extent = `${template.width.toLocaleString("ja-JP")} × ${template.height.toLocaleString("ja-JP")} mm`;
  detail.textContent = template.directionLayout ? `${template.code} · 設計図と板面寸法を選択`
    : template.landmarkLayout ? "114-A · 行数と板面寸法を選択"
    : template.distanceLayout ? "106-A · 行数と板面幅を選択"
    : [template.code, extent, template.drawingPage ? `設計図 16-${template.drawingPage - 3}` : template.description].filter(Boolean).join(" · ");
  card.append(preview, title, detail);
  return card;
});
byId("start-choices").append(...extraCards);
const currentShowcaseSign = setupLibrary(loadShowcaseSigns);
byId("start-choices").addEventListener("click", event => {
  const selected = event.target.closest("[data-start-template]")?.dataset.startTemplate;
  if (selected !== "blank" && !selectableTemplates.has(selected)) return;
  const id = selected === "blank" ? "advance" : selected;
  openProject(restoreEditor({ id, junction: selected === "blank" ? "blank" : "cross",
    frame: templates[id]?.innerFrame ? "edge" : "line" }));
});
byId("open-start").addEventListener("click", () => showEditor(false));
byId("resume-project").addEventListener("click", () => { if (canResume) showEditor(true); });
const projectInput = byId("project-file");
byId("import-project").addEventListener("click", () => projectInput.click());
projectInput.addEventListener("change", async () => {
  const file = projectInput.files[0];
  if (!file) return;
  projectInput.value = "";
  try {
    const project = JSON.parse(await file.text());
    const saved = project?.document;
    if (project?.format !== "aokan-generator-project" || project.version !== 1 ||
        !Object.hasOwn(templates, saved?.id) || !saved.layouts || typeof saved.layouts !== "object") {
      throw new Error("Invalid project");
    }
    const next = restoreEditor(saved);
    delete next.projectId;
    openProject(next);
  } catch {
    byId("start-status").textContent = "作品を開けませんでした。道路看板工房から書き出したJSONを選んでください。";
  }
});
byId("past-project-list").addEventListener("click", event => {
  const index = Number(event.target.closest("[data-project]")?.dataset.project);
  if (pastProjects[index]) openProject(restoreEditor(pastProjects[index].document), index);
});
const openSignCatalog = setupSignCatalog((source, target) => {
  if (target === "add") {
    const { width, height } = currentTemplate();
    setDrawingRoad(false);
    setPlacement(null);
    const items = currentItems();
    const factor = Math.min(width / source.imageWidth, height / source.imageHeight, 1) * 0.75;
    const item = newItem("specimen", items, Math.round(width / 2), Math.round(height / 2),
      { ...source, figureScale: Math.max(minFigureScale, factor) });
    items.push(item);
    selectItem(item.id);
    return;
  }
  const fitted = 1200 / Math.max(source.imageWidth, source.imageHeight);
  const imageWidth = source.imageWidth * fitted, imageHeight = source.imageHeight * fitted;
  const width = Math.ceil(imageWidth / 100) * 100, height = Math.ceil(imageHeight / 100) * 100;
  const key = layoutKey("catalog", "blank");
  openProject(restoreEditor({ id: "catalog", junction: "blank", projectName: source.title, selected: "specimen-1",
    boardSizes: { [key]: { width, height } }, layouts: { [key]: [
      { ...source, imageWidth, imageHeight, id: "specimen-1", kind: "specimen", x: width / 2, y: height / 2 },
    ] },
  }));
});
byId("new-from-catalog").addEventListener("click", () => openSignCatalog("new"));
byId("add-from-catalog").addEventListener("click", () => openSignCatalog("add"));
const boardImageFile = byId("board-image-file");
byId("add-image").addEventListener("click", () => boardImageFile.click());
boardImageFile.addEventListener("change", () => {
  const file = boardImageFile.files[0];
  boardImageFile.value = "";
  if (file) void pasteBoardImage(file);
});

async function pasteBoardImage(file) {
  if (workspace.hidden || drag || drawingRoad) return;
  const items = currentItems();
  const feedback = byId("clipboard-status");
  feedback.textContent = "画像を読み込み中です。";
  let source;
  try {
    source = await readBoardImage(file);
  } catch (error) {
    if (!workspace.hidden && currentItems() === items) feedback.textContent = error.message;
    return;
  }
  if (workspace.hidden || currentItems() !== items || drag || drawingRoad) return;
  setPlacement(null);
  const { width, height } = currentTemplate();
  const scale = Math.min(width * 0.65 / source.imageWidth, height * 0.65 / source.imageHeight);
  const item = newItem("image", items, Math.round(width / 2), Math.round(height / 2), {
    ...source,
    imageWidth: source.imageWidth * scale,
    imageHeight: source.imageHeight * scale,
  });
  items.push(item);
  const saved = selectItem(item.id);
  feedback.textContent = saved ? "画像を板面に貼り付けました。" : "画像を貼り付けましたが、ブラウザーに保存できませんでした。";
}

const straightKindControls = [byId("arrow-figure-kind"), byId("bridge-figure-kind")];
for (const control of straightKindControls) {
  for (const [value, label] of Object.entries(straightFigureKinds)) control.add(new Option(label, value));
  control.addEventListener("change", () => changeStraightFigureKind(control.value));
}
for (const [key, { name, code }] of selectableTemplates) {
  controls.template.add(new Option(`${code}　${name}`, key));
}
for (let count = 2; count <= 12; count++) byId("landmark-count").add(new Option(`${count}文字`, String(count)));
for (const [id, { distanceLayout }] of Object.entries(templates).sort((a, b) => (a[1].drawingPage ?? 0) - (b[1].drawingPage ?? 0))) {
  if (!id.startsWith("drawing-106-a-") || !distanceLayout || id === "drawing-106-a-b22") continue;
  const { rows, width, model, legacy } = distanceLayout;
  if (legacy) continue;
  const label = `${rows}行・${width.toLocaleString("ja-JP")} mm`;
  const detail = `${model} · 16-${templates[id].drawingPage - 3}`;
  byId("distance-layout").add(new Option(detail ? `${label} · ${detail}` : label, id));
}
for (const [id, { landmarkLayout, width, height }] of Object.entries(templates)) {
  if (!landmarkLayout) continue;
  const { model, rows, counts } = landmarkLayout;
  byId("landmark-layout").add(new Option(
    `${model} · ${rows}行（${counts.join("・")}文字） · ${width.toLocaleString("ja-JP")} × ${height.toLocaleString("ja-JP")} mm`, id));
}
const directionOptions = new Map();
for (const [id, { directionLayout }] of Object.entries(templates)) {
  if (!directionLayout) continue;
  const { code, page, variant, model, width, height, fields } = directionLayout;
  const label = [`16-${page - 3}`, model, variant, `${width.toLocaleString("ja-JP")} × ${height.toLocaleString("ja-JP")} mm`,
    `${fields.map(field => field.ja.length).join("・")}文字`].filter(Boolean).join(" · ");
  if (!directionOptions.has(code)) directionOptions.set(code, []);
  directionOptions.get(code).push([label, id]);
}
for (const [key, { label }] of Object.entries(frames)) controls.frame.add(new Option(label, key));
for (const [key, { label }] of Object.entries(boardBlues)) controls.boardBlue.add(new Option(label, key));
const textPresetGroups = new Map();
for (const [key, { group, speed, height }] of Object.entries(guidanceTextPresets)) {
  if (!textPresetGroups.has(group)) {
    const options = document.createElement("optgroup");
    options.label = group;
    controls.textPreset.append(options);
    textPresetGroups.set(group, options);
  }
  textPresetGroups.get(group).append(new Option(`${speed}（漢字 ${height} mm）`, key));
}

function itemLabel(item) {
  if (item.kind === "specimen" || item.kind === "image") return item.title;
  if (item.kind === "noentry" || item.kind === "bridge" || item.kind === "enclosure" || Object.hasOwn(pictogramPaths, item.kind)) return kindLabel[item.kind];
  if (item.kind === "route") return `${item.route === "national" ? "国道" : "道道"}${item.number || "（番号未入力）"}`;
  const place = plainText(item.place), roman = plainText(item.roman);
  if (item.kind === "distance") return roman ? `距離表示 ${roman}` : kindLabel.distance;
  if (item.kind === "roadname" || item.kind === "expressway") return `${kindLabel[item.kind]} ${place}`;
  if (isPlainTextFigure(item.kind)) return [kindLabel[item.kind], place.trim().replace(/\s*\r?\n\s*/g, " ")].filter(Boolean).join(" ");
  return [place.trim(), roman.trim()].filter(Boolean).join(" / ") || "空のテキスト";
}

function syncPosition() {
  const item = selectedItem();
  if (!item) return;
  controls.dx.value = item.dx;
  controls.dy.value = item.dy;
}

const itemSizeFieldScale = item => item.kind === "route" ? 1 : (item.figureScale ?? 1);

function syncItemSize(item) {
  const part = selectedBadgeStyle(item);
  if (part) {
    Object.assign(controls.size, { min: 5, step: "any", value: roundTenth(part.size ?? 100) });
    controls.size.removeAttribute("max");
    return;
  }
  const [min, max] = sizeLimits[item.kind];
  const factor = itemSizeFieldScale(item);
  Object.assign(controls.size, {
    min: roundTenth(min * factor),
    step: factor === 1 ? "1" : "0.1", value: roundTenth(item.size * factor),
  });
  if (Number.isFinite(max)) controls.size.max = roundTenth(max * factor);
  else controls.size.removeAttribute("max");
  if (item.kind === "text") syncTextLineGap(item);
}

const figureSizeScale = item => (item.size / 100) * (item.figureScale ?? 1);
const textBoxFields = [
  { input: byId("text-box-width"), key: "boxWidth", initial: textBoxDefaults.width },
  { input: byId("text-box-height"), key: "boxHeight", initial: textBoxDefaults.height },
  { input: byId("text-box-padding-x"), key: "boxPaddingX", initial: textBoxDefaults.paddingX },
  { input: byId("text-box-padding-y"), key: "boxPaddingY", initial: textBoxDefaults.paddingY },
  { input: byId("text-box-border-width"), key: "boxBorderWidth", initial: textBoxDefaults.borderWidth },
  { input: byId("text-box-outer-width"), key: "boxOuterWidth", initial: textBoxDefaults.outerWidth },
  { input: byId("text-box-outer-gap"), key: "boxOuterGap", initial: textBoxDefaults.outerGap },
];
const textBoxFillMode = byId("text-box-fill-mode");
const textBoxColors = [
  { input: byId("text-box-fill-color"), key: "boxFillColor" },
  { input: byId("text-box-border-color"), key: "boxBorderColor" },
  { input: byId("text-box-outer-color"), key: "boxOuterColor" },
];

function badgePartStyle(item, key, writable = false) {
  if (!writable) return item.badgeParts?.[key] ?? {};
  return ((item.badgeParts ??= {})[key] ??= {});
}

function selectedBadgeStyle(item, writable = false) {
  if (item?.kind !== "expressway" || !selectedBadgePart || item.badgeParts?.[selectedBadgePart]?.hidden) return null;
  return badgePartStyle(item, selectedBadgePart, writable);
}

const itemTextColorInput = byId("item-text-color");
const resetItemTextColor = byId("reset-item-text-color");

function itemTextColorEditor(item, writable = false) {
  if (!item || !hasLatinFontSetting(item.kind)) return null;
  if (item.kind === "expressway") {
    const style = selectedBadgeStyle(item, writable);
    return style ? { style, key: "boxTextColor" } : null;
  }
  return { style: item, key: item.kind === "textbox" ? "boxTextColor" : "textColor" };
}

function syncItemTextColor(item) {
  const editor = itemTextColorEditor(item);
  byId("item-text-color-field").hidden = !editor;
  if (!editor) return;
  const color = editor.style[editor.key];
  itemTextColorInput.value = color ?? defaultItemTextColor(item.kind, currentBlue(), Boolean(templates[state.id].roadnameBase));
  resetItemTextColor.disabled = !color;
}

const imageCropInputs = ["left", "right", "top", "bottom"].map(edge => [edge, byId(`image-crop-${edge}`)]);
const oppositeCropEdge = { left: "right", right: "left", top: "bottom", bottom: "top" };

function canCropImage(item) {
  return item?.kind === "image" || item?.kind === "specimen";
}

function syncImageCrop(item) {
  byId("image-crop-fields").hidden = !canCropImage(item);
  if (!canCropImage(item)) return;
  const crop = normalizeImageCrop(item.imageCrop);
  for (const [edge, input] of imageCropInputs) {
    input.value = crop[edge];
    input.max = roundTenth(95 - crop[oppositeCropEdge[edge]]);
  }
  byId("reset-image-crop").disabled = !item.imageCrop;
}

for (const [edge, input] of imageCropInputs) {
  input.addEventListener("change", () => {
    const item = selectedItem();
    if (!canCropImage(item)) return;
    const crop = normalizeImageCrop(item.imageCrop);
    if (!Number.isFinite(input.valueAsNumber)) {
      syncImageCrop(item);
      return;
    }
    crop[edge] = Math.max(0, Math.min(Number(input.max), roundTenth(input.valueAsNumber)));
    if (Object.values(crop).some(Boolean)) item.imageCrop = crop;
    else delete item.imageCrop;
    syncImageCrop(item);
    refresh();
  });
}
byId("reset-image-crop").addEventListener("click", () => {
  const item = selectedItem();
  if (!canCropImage(item) || !item.imageCrop) return;
  delete item.imageCrop;
  syncImageCrop(item);
  refresh();
});

function textBoxEditor(item, writable = false) {
  if (item?.kind === "textbox" || item?.kind === "enclosure") return { style: item, defaults: {}, scale: figureSizeScale(item), background: currentBlue() };
  const style = selectedBadgeStyle(item, writable);
  if (!style) return null;
  return { style, defaults: expresswayPanel.parts[selectedBadgePart].style,
    scale: figureSizeScale(item) * (style.size ?? 100) / 100, background: item.badgeBackground ?? expresswayPanel.color };
}

function syncTextBoxStyle({ style, defaults, scale, background }) {
  const kind = selectedItem()?.kind;
  byId("text-box-auto-fit-label").hidden = kind !== "textbox";
  byId("text-box-auto-fit").checked = style.boxAutoFit !== false;
  byId("text-box-width-label").textContent = kind === "enclosure" ? "囲いの幅"
    : style.boxAutoFit === false ? "枠の幅" : "枠の最小幅";
  byId("text-box-height-label").textContent = kind === "enclosure" ? "囲いの高さ"
    : style.boxAutoFit === false ? "枠の高さ" : "枠の最小高さ";
  for (const { input, key, initial } of textBoxFields) input.value = roundTenth((style[key] ?? defaults[key] ?? initial) * scale);
  textBoxFillMode.value = style.boxFillMode ?? defaults.boxFillMode ?? "board";
  for (const { input, key } of textBoxColors) {
    const fill = key === "boxFillColor";
    input.disabled = fill && textBoxFillMode.value !== "custom";
    const color = (input.disabled ? undefined : style[key]) ?? (fill ? background : board.white);
    if (input.value !== color) input.value = color;
  }
}

const badgeDimensions = [["expressway-width", "badgeWidth"], ["expressway-height", "badgeHeight"]];

function syncExpressway(item, { box }) {
  byId("expressway-width").value = roundTenth(box.x2 - box.x1);
  byId("expressway-height").value = roundTenth(box.y2 - box.y1);
  const part = selectedBadgeStyle(item);
  if (!part) return;
  const profile = expresswayPanel.parts[selectedBadgePart];
  byId("expressway-x").value = roundTenth((part.x ?? profile.x) * figureSizeScale(item));
  byId("expressway-y").value = roundTenth((part.y ?? profile.y) * figureSizeScale(item));
}

function syncTextLineGap(item) {
  controls.lineGap.value = roundTenth((item.lineGap ?? defaultLineGap) * figureSizeScale(item));
}

function syncRoadNameMargin(item) {
  const visible = item.kind === "roadname" && Boolean(item.roadTips);
  byId("roadname-margin-label").hidden = !visible;
  if (visible) byId("roadname-margin").value = roundTenth((item.roadFlatMargin ?? defaultRoadFlatMargin) * figureSizeScale(item));
}

const bridgeFields = [
  { id: "bridge-length", key: "bridgeLength", min: bridgeDefaults.minLength, initial: bridgeDefaults.length },
  { id: "bridge-width", key: "bridgeWidth", min: bridgeDefaults.minWidth, initial: bridgeDefaults.width },
];
function bridgeSources(template) {
  return template.arrowSpecs.flatMap((spec, index) => {
    if (!spec.head || !spec.tail || template.deletedArrows[index]) return [];
    const { head, tail } = arrowEnds(template.arrows[index], spec);
    const length = Math.hypot(head[0] - tail[0], head[1] - tail[1]);
    return Number.isFinite(length) && length > 0.001 ? [{ key: spec.key, label: arrowLabel(spec), length }] : [];
  });
}

function linkedBridgeSpan(item, sources) {
  if (item.bridgeRoad?.layout !== layoutKey(state.id, state.junction)) return undefined;
  return sources.find(source => source.key === item.bridgeRoad.key)?.length;
}

const bridgeBaseLength = (item, span) => Math.max(bridgeDefaults.minLength, span / figureSizeScale(item));

function syncBridgeDimensions(item, sources = bridgeSources(currentTemplate())) {
  syncStraightKind(byId("bridge-figure-kind"), "bridge", 0, 0);
  const scale = figureSizeScale(item);
  const length = linkedBridgeSpan(item, sources);
  const select = byId("bridge-road");
  const key = item.bridgeRoad?.key ?? "";
  const options = [["", "連動なし"], ...sources.map(source => [source.key, source.label])];
  if (key && length === undefined && !options.some(([value]) => value === key)) options.push([key, "連動先の道路線がありません"]);
  if (options.length !== select.options.length ||
      options.some(([value, label], index) => value !== select.options[index].value || label !== select.options[index].text)) {
    select.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
  }
  select.value = item.bridgeRoad?.layout === layoutKey(state.id, state.junction) ? key : "";
  for (const { id, key, min, initial } of bridgeFields) {
    const input = byId(id);
    const linked = key === "bridgeLength" && length !== undefined;
    input.disabled = linked;
    input.min = roundTenth(Math.min(min, item[key] ?? initial) * scale);
    input.value = roundTenth(linked ? length : (item[key] ?? initial) * scale);
  }
}

const editorPanel = byId("editor-title").closest(".editor-panel");
const editorPages = editorPanel.querySelector(".editor-pages");
const editorPageButtons = [...byId("editor-pages-nav").querySelectorAll("button")];
const dockButtons = [...workspace.querySelectorAll("[data-dock]")];
function setDock(name) {
  workspace.dataset.dock = name;
  for (const button of dockButtons) button.setAttribute("aria-pressed", String(button.dataset.dock === name));
  if (name !== "tools" && name !== "none") setEditorPage(name);
}
function showSelectionPanel() {
  if (smallScreen.matches) setDock("item");
  else setEditorPage("item");
}
for (const button of dockButtons) button.addEventListener("click", () => {
  const name = button.dataset.dock;
  setDock(workspace.dataset.dock === name ? "none" : name);
});
for (const side of ["tools", "inspector"]) {
  const button = byId("toggle-" + side);
  button.addEventListener("click", () => {
    const closed = workspace.classList.toggle("hide-" + side);
    button.setAttribute("aria-expanded", String(!closed));
  });
}
setDock("none");
smallScreen.addEventListener("change", () => setDock("none"));
let inspectedSelection = "";
function setEditorPage(page) {
  if (editorPanel.dataset.page === page) return;
  editorPanel.dataset.page = page;
  for (const button of editorPageButtons) button.setAttribute("aria-pressed", String(button.dataset.editorPage === page));
  editorPages.scrollTop = 0;
}
for (const button of editorPageButtons) button.addEventListener("click", () => setEditorPage(button.dataset.editorPage));
setEditorPage("board");

byId("open-board-fonts").addEventListener("click", () => {
  if (smallScreen.matches) setDock("board");
  else setEditorPage("board");
  const details = byId("board-fonts");
  details.open = true;
  details.querySelector("summary").focus({ preventScroll: true });
  details.scrollIntoView({ block: "start" });
});

// Keep the empty value for inheritance. The closed selector shows the resolved
// face, while the menu explains which setting will be followed.
function syncFontChoice(select, source, value, inherited, link) {
  const option = select.options[0];
  const face = latinFontNames[inherited] ?? localFontLabel(inherited, localLatin.get(inherited)?.name);
  const title = `${link}（${face}）`;
  if (option.text !== title) {
    option.text = title;
    option.dataset.face = face;
  }
  select.value = value ?? "";
  const hint = !value ? link : value === "regular" ? "細字" : value === "bold" || value === "arial" ? "太字" : "個別指定";
  if (source.textContent !== hint) source.textContent = hint;
}

function syncInspector() {
  normalizeSelection();
  const multiple = selectionCount() > 1;
  const item = selectedItem();
  const inspection = [...selectedIds, ...[...selectedArrows].map(index => `arrow:${index}`)].join("|");
  if (inspection !== inspectedSelection) {
    const fromLayers = editorPanel.dataset.page === "layers" && byId("layers").contains(document.activeElement);
    // Opening the mobile drawer during pointerdown changes the SVG coordinate system.
    if (!fromLayers && !(smallScreen.matches && document.activeElement === svg)) {
      const page = inspection ? "item" : "board";
      if (smallScreen.matches) setDock(inspection && !placement ? page : "none");
      else setEditorPage(page);
      editorPages.scrollTop = 0;
    }
  }
  inspectedSelection = inspection;
  if (multiple || item?.kind !== "expressway") selectedBadgePart = "";
  controls.inspector.hidden = !item || multiple;
  byId("multi-inspector").hidden = !multiple;
  byId("multi-title").textContent = `${selectionCount()}項目を選択中`;
  byId("selection-hint").hidden = Boolean(item) || multiple || Number.isInteger(selectedArrow);
  if (!item || multiple) return;
  const { kind } = item;
  const badgePart = selectedBadgeStyle(item);
  const deletedPart = kind === "expressway" && Boolean(item.badgeParts?.[selectedBadgePart]?.hidden);
  const remove = byId("remove");
  remove.textContent = selectedBadgePart ? `${expresswayPanel.parts[selectedBadgePart].label}を削除` : "項目を削除";
  remove.disabled = deletedPart;
  byId("item-latin-font-field").hidden = deletedPart || !hasLatinFontSetting(kind);
  byId("place-latin-field").hidden = kind !== "text";
  byId("item-font-label").textContent = kind !== "text" ? "英数字" : item.verticalPlace ? "基本の英数字" : "ローマ字";
  byId("item-language-field").hidden = !hasJapaneseSpacing(kind) && kind !== "expressway";
  byId("item-language").value = item.language ?? "";
  syncItemTextColor(item);
  syncImageCrop(item);
  byId("item-title").textContent = kindLabel[kind];
  byId("text-fields").hidden = kind !== "text";
  for (const input of [controls.roman, controls.lineGap, controls.japaneseWidth, controls.romanWidth]) {
    input.closest("label").hidden = kind !== "text" || Boolean(item.verticalPlace && input !== controls.japaneseWidth);
  }
  byId("single-text-field").hidden = kind !== "label";
  const oldJapaneseOnlyAddress = kind === "label" &&
    /^drawing-sapporo-address(?:-locality)?\//.test(item.drawingTextPreset ?? "");
  const oldSignalAddress = oldJapaneseOnlyAddress &&
    /^[\u5317\u5357\u6771\u897f0-9０-９\uff0d-]+$/u.test(plainText(item.place));
  byId("address-kanji-weight-field").hidden = !oldSignalAddress ||
    !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(plainText(item.place).replace(/[\u5317\u5357\u6771\u897f]/gu, ""));
  controls.addressKanjiWeight.value = item.addressKanjiWeight ?? 100;
  byId("address-kanji-weight-value").value = `${controls.addressKanjiWeight.value}%`;
  byId("text-weight-field").hidden = !hasTextWeight(kind);
  controls.textWeight.value = item.textWeight ?? (oldJapaneseOnlyAddress ? 140 : 100);
  byId("text-weight-value").value = `${controls.textWeight.value}%`;
  byId("box-text-field").hidden = kind !== "textbox";
  const badgeName = badgePart && selectedBadgePart === "name";
  byId("letter-spacing-field").hidden = !hasJapaneseSpacing(kind) && !badgeName;
  byId("text-markup-help").hidden = !["text", "label", "textbox", "roadname", "expressway", "distance"].includes(kind);
  controls.spacing.value = (badgeName ? badgePart.spacing ?? item.spacing : item.spacing) ?? "";
  byId("text-box-fields").hidden = !textBoxEditor(item);
  byId("text-box-width-label").textContent = kind === "enclosure" ? "囲いの幅" : "枠の最小幅";
  byId("text-box-height-label").textContent = kind === "enclosure" ? "囲いの高さ" : "枠の最小高さ";
  for (const input of controls.inspector.querySelectorAll("#text-box-fields input, .box-style-details input, .box-style-details select")) {
    input.closest("label").hidden = kind === "enclosure" &&
      !["text-box-width", "text-box-height", "text-box-border-width", "text-box-border-color"].includes(input.id);
  }
  byId("expressway-fields").hidden = kind !== "expressway";
  byId("expressway-part-fields").hidden = !badgePart;
  byId("restore-expressway-part").hidden = !deletedPart;
  const partSelect = byId("expressway-part");
  const interchange = item.badgeRole === "ic";
  const numberLabel = interchange ? "IC番号" : "路線番号";
  const nameLabel = interchange ? "IC名" : "道路名";
  controls.badgeName.closest("label").firstChild.textContent = nameLabel;
  byId("badge-code-label").firstChild.textContent = interchange ? "IC番号" : "高速道路番号";
  partSelect.options[0].textContent = item.badgeRole ? "外枠" : "緑の外枠";
  partSelect.value = selectedBadgePart;
  if (kind === "expressway") {
    for (const option of partSelect.options) {
      if (!option.value) continue;
      const label = { code: numberLabel, name: nameLabel, subtitle: "英語表記" }[option.value];
      option.textContent = item.badgeParts?.[option.value]?.hidden ? `${label}（削除済み）` : label;
    }
  }
  byId("distance-field").hidden = kind !== "distance";
  byId("distance-digit-style-field").hidden = !hasDistanceDigitStyle(kind);
  controls.distanceDigitStyle.value = item.distanceDigitStyle ?? "";
  byId("route-fields").hidden = kind !== "route";
  byId("badge-fields").hidden = kind !== "roadname" && kind !== "expressway";
  controls.badgeName.closest("label").hidden = kind === "expressway" && Boolean(item.badgeParts?.name?.hidden);
  byId("badge-code-label").hidden = kind !== "expressway" || Boolean(item.badgeParts?.code?.hidden);
  byId("badge-subtitle-label").hidden = kind !== "expressway" || Boolean(item.badgeParts?.subtitle?.hidden);
  const roadnameProfile = kind === "roadname" && /^119-[abc]$/.test(item.roadnameDrawing ?? "") ? item.roadnameDrawing : "";
  byId("roadname-tips-label").hidden = kind !== "roadname" || Boolean(roadnameProfile);
  byId("roadname-roman-field").hidden = !["119-a", "119-b"].includes(roadnameProfile);
  byId("roadname-roman").value = roadnameProfile ? item.roman : "";
  syncRoadNameMargin(item);
  if (roadnameProfile) byId("roadname-margin-label").hidden = true;
  byId("bridge-fields").hidden = kind !== "bridge";
  byId("size-control").hidden = deletedPart;
  byId("size-label").textContent = kind === "route" ? "番号の大きさ" : kind === "expressway" && !badgePart ? "札全体の大きさ"
    : kind === "enclosure" ? "囲い全体の大きさ" : kind === "specimen" || kind === "image" ? "画像の大きさ"
    : kind === "noentry" || kind === "bridge" || Object.hasOwn(pictogramPaths, kind) ? "マークの大きさ" : "文字の大きさ";
  byId("width-control").hidden = !badgePart && !hasTextWidth(kind);
  byId("width-label").textContent = badgePart ? "文字の横幅" : "全体の横幅";
  if (badgePart || hasTextWidth(kind)) controls.textWidth.value = (badgePart ?? item).widthScale ?? 100;
  byId("height-control").hidden = !badgePart;
  if (badgePart) controls.textHeight.value = badgePart.heightScale ?? 100;
  const matchWidth = byId("match-text-width");
  matchWidth.hidden = deletedPart || (!badgePart && !hasTextWidth(kind) && kind !== "textbox");
  syncItemSize(item);
  if (kind === "route") {
    controls.route.value = item.route;
    controls.number.value = item.number;
    byId("route-drawing").value = item.routeDrawing ?? "standard";
    byId("route-border").value = item.routeBorder ?? (byId("route-drawing").value === "standard" ? "inset" : "outer");
    controls.routeScale.value = roundTenth((item.figureScale ?? 1) * 100);
  } else if (kind === "distance") {
    controls.distance.value = item.roman;
  } else if (kind === "roadname" || kind === "expressway") {
    controls.badgeName.value = item.place;
    controls.badgeCode.value = item.roman;
    controls.badgeSubtitle.value = item.subtitle;
    if (kind === "roadname") byId("roadname-tips").value = item.roadTips ?? "both";
  } else if (kind === "text") {
    controls.place.value = item.place;
    controls.roman.value = item.roman;
    controls.japaneseWidth.value = item.japaneseWidthScale ?? 100;
    controls.romanWidth.value = item.romanWidthScale ?? "";
  } else if (kind === "textbox") {
    controls.boxText.value = item.place;
  } else if (kind === "label") {
    controls.singleText.value = item.place;
  }
  syncPosition();
}

function syncBoard() {
  syncJapaneseFonts();
  const template = currentTemplate();
  const choice = template.directionLayout ? directionLayoutDefaults[template.code]
    : template.capsuleModule ? "drawing-114-b-100-5"
    : template.landmarkLayout ? landmarkPanelDefault
    : template.distanceLayout ? "drawing-106-a-2r-2200" : state.id;
  controls.template.querySelector("[data-current-only]")?.remove();
  if (selectableTemplates.has(choice)) {
    controls.template.value = choice;
  } else {
    const label = state.junction === "blank" && state.id === "advance" ? "白紙" : `${template.name}（保存済み）`;
    const current = new Option(label, "", false, true);
    current.disabled = true;
    current.dataset.currentOnly = "";
    controls.template.prepend(current);
    controls.template.value = "";
  }
  byId("distance-layout-control").hidden = !template.distanceLayout;
  if (template.distanceLayout) {
    const { rows, width, legacy } = template.distanceLayout;
    const select = byId("distance-layout");
    select.querySelector("[data-legacy-distance]")?.remove();
    if (legacy && state.id.startsWith("drawing-106-a-") && state.id !== "drawing-106-a-b22") {
      const option = new Option(`${rows}行・${width.toLocaleString("ja-JP")} mm · 旧プリセット`, state.id);
      option.dataset.legacyDistance = "";
      select.add(option);
    }
    select.value = [...select.options].some(option => option.value === state.id) ? state.id : `drawing-106-a-${rows}r-${width}`;
  }
  byId("landmark-count-control").hidden = !template.capsuleModule;
  byId("landmark-layout-control").hidden = !template.landmarkLayout;
  if (template.landmarkLayout) byId("landmark-layout").value = state.id;
  byId("direction-layout-control").hidden = !template.directionLayout;
  const directionSelect = byId("direction-layout");
  if (template.directionLayout) {
    if (directionSelect.dataset.code !== template.code) {
      directionSelect.replaceChildren(...directionOptions.get(template.code).map(([label, id]) => new Option(label, id)));
      directionSelect.dataset.code = template.code;
    }
    directionSelect.value = state.id;
  }
  if (template.capsuleModule) byId("landmark-count").value = String(/-(\d+)$/.exec(state.id)?.[1] ?? 5);
  for (const select of document.querySelectorAll("#layout-heading ~ label select")) {
    select.title = select.selectedOptions[0]?.text ?? "";
  }
  controls.frame.value = state.frame;
  controls.frame.closest("label").hidden = Boolean(templates[state.id].transparent);
  if ((template.capsuleModule || template.rectangularLandmarkModule || template.landmarkFrame) && state.junction !== "blank") {
    controls.frame.closest("label").hidden = true;
  }
  controls.boardBlue.closest("label").hidden = Boolean(template.plateArtwork);
  controls.boardWidth.closest("label").hidden = Boolean(template.plateArtwork || template.roadnameBase);
  controls.boardHeight.closest("label").hidden = Boolean(template.plateArtwork || template.roadnameBase);
  byId("plate-color-field").hidden = !template.plateArtwork;
  if (template.plateArtwork) byId("plate-color").value = template.plateColor;
  controls.boardBlue.value = state.boardBlue;
  controls.boardWidth.value = template.width;
  controls.boardWidth.min = boardMinimum(templates[state.id], "width");
  controls.boardHeight.value = template.height;
  controls.boardHeight.min = boardMinimum(templates[state.id], "height");
  controls.textPreset.value = state.textPresets[layoutKey(state.id, state.junction)] ?? "";
  syncTextPresetExample();
  syncInspector();
}

byId("plate-color").addEventListener("change", event => {
  if (!currentTemplate().plateArtwork) return;
  const saved = state.boardSizes[layoutKey(state.id, state.junction)] ??= {};
  saved.plateColor = event.target.value;
  refresh();
});
byId("roadname-roman").addEventListener("input", event => {
  const item = selectedItem();
  if (item?.kind !== "roadname" || !["119-a", "119-b"].includes(item.roadnameDrawing)) return;
  item.roman = event.target.value;
  refresh();
});

function syncTextPresetExample(applied = null) {
  const preset = guidanceTextPresets[controls.textPreset.value];
  byId("apply-text-size-preset").disabled = !preset;
  byId("apply-text-size-preset").hidden = !preset;
  const result = applied === null ? "" : applied ? ` · 地名${applied}件に適用` : " · 新しく置く地名に適用";
  byId("text-size-example").textContent = preset ? `基準字高　漢字 ${preset.height} mm ／ ローマ字大文字 ${preset.height / 2} mm${result}` : "";
}

function applyGuidanceTextHeight(item, preset) {
  if (item.kind !== "text" || !preset) return;
  item.size = 100 * preset.height / guidanceTextHeight;
  delete item.figureScale;
}

const arrowLabel = spec => spec.label ?? arrowLabels[spec.key];
function syncOptions(items, template) {
  const arrowOptions = template.arrowSpecs.flatMap((spec, index) => template.hiddenArrows[index] ? [] : [[`arrow-${index}`, arrowLabel(spec)]]);
  const options = [["", "選択してください"], ...items.map(item => [item.id, itemLabel(item)]), ...arrowOptions];
  if (options.length !== controls.selection.options.length ||
      options.some(([id, label], i) => controls.selection.options[i].value !== id || controls.selection.options[i].text !== label)) {
    controls.selection.replaceChildren(...options.map(([id, label]) => new Option(label, id)));
  }
  controls.selection.value = selectedItem()?.id ?? (selectedArrow === null ? "" : `arrow-${selectedArrow}`);
}

function renderLayerRows(layers, active) {
  const list = byId("layers");
  const focused = list.contains(document.activeElement) ? document.activeElement.dataset : {};
  let nextFocus;
  const rows = [...layers].reverse().map(({ id, label, hidden, selected }) => {
    const row = document.createElement("div");
    row.className = "layer-row";
    row.classList.toggle("layer-hidden", Boolean(hidden));
    const select = document.createElement("button");
    select.type = "button";
    select.className = "secondary layer-select";
    select.dataset.layer = id;
    select.textContent = label;
    select.title = label;
    select.setAttribute("aria-pressed", String(Boolean(selected)));
    const visibility = document.createElement("button");
    visibility.type = "button";
    visibility.className = "secondary layer-visibility";
    visibility.dataset.visibility = id;
    visibility.textContent = hidden ? "表示" : "非表示";
    visibility.setAttribute("aria-label", `${label}を${hidden ? "表示" : "非表示"}`);
    if (focused.layer === id) nextFocus = select;
    if (focused.visibility === id) nextFocus = visibility;
    row.append(select, visibility);
    return row;
  });
  list.replaceChildren(...rows);
  nextFocus?.focus({ preventScroll: true });
  const index = layers.findIndex(layer => layer.id === active);
  byId("layers-empty").hidden = layers.length > 0;
  byId("layer-up").disabled = index < 0 || index === layers.length - 1;
  byId("layer-down").disabled = index <= 0;
}

const arrowLayerIndex = id => id?.startsWith("arrow-") ? Number(id.slice(6)) : null;
const activeLayer = () => Number.isInteger(selectedArrow) && !state.selected ? `arrow-${selectedArrow}` : state.selected;

function renderLayers(items, template) {
  const itemsById = new Map(items.map(item => [item.id, item]));
  const layers = signLayerOrder(template, items).map(id => {
    const item = itemsById.get(id);
    if (item) return { id, label: itemLabel(item), hidden: item.hidden, selected: selectedIds.has(id) || id === state.selected };
    const index = arrowLayerIndex(id);
    return { id, label: arrowLabel(template.arrowSpecs[index]), hidden: template.hiddenArrows[index], selected: selectedArrows.has(index) };
  });
  renderLayerRows(layers, selectionCount() > 1 ? "" : activeLayer());
}

function selectItem(id, additive = false, badgePart = "") {
  const item = currentItems().find(entry => entry.id === id);
  if (item) item.hidden = false;
  if (!additive) clearSelection();
  if (item) {
    if (additive && selectedIds.has(id)) selectedIds.delete(id);
    else selectedIds.add(id);
  }
  selectedArrow = [...selectedArrows].at(-1) ?? null;
  selectedBadgePart = !additive && item?.kind === "expressway" ? badgePart : "";
  state.selected = selectedIds.has(id) ? id : [...selectedIds].at(-1) ?? "";
  syncInspector();
  return refresh();
}

function selectArrow(index, additive = false) {
  if (!additive) clearSelection();
  if (additive && selectedArrows.has(index)) selectedArrows.delete(index);
  else selectedArrows.add(index);
  selectedArrow = selectedArrows.has(index) ? index : [...selectedArrows].at(-1) ?? null;
  selectedBadgePart = "";
  state.selected = [...selectedIds].at(-1) ?? "";
  syncInspector();
  refresh();
}

function boxRect(box, padding, attributes) {
  return svgNode("rect", {
    x: box.x1 - padding, y: box.y1 - padding,
    width: box.x2 - box.x1 + padding * 2, height: box.y2 - box.y1 + padding * 2,
    ...attributes,
  });
}

function itemTarget(item, geometry) {
  const body = boxRect(geometry.box, 12, { fill: "transparent", class: "text-target", "data-item": item.id });
  if (!geometry.expresswayWorld) return body;
  const { interior, parts } = geometry.expresswayWorld;
  const children = Object.entries(parts).flatMap(([key, box]) => {
    const bounds = { x1: Math.max(box.x1 - 8, interior.x1), y1: Math.max(box.y1 - 8, interior.y1),
      x2: Math.min(box.x2 + 8, interior.x2), y2: Math.min(box.y2 + 8, interior.y2) };
    return bounds.x1 < bounds.x2 && bounds.y1 < bounds.y2 ? [boxRect(bounds, 0, {
      fill: "transparent", class: "text-target", "data-expressway-part": key, "data-expressway-owner": item.id,
    })] : [];
  });
  return svgNode("g", {}, [body, ...children]);
}

function svgUiLength(pixels) {
  const scale = svg.getScreenCTM()?.a;
  return pixels / (Number.isFinite(scale) && scale > 0 ? scale : 1);
}

function scaleHandles(corners) {
  const size = svgUiLength(14);
  const outward = end => {
    const vector = corners[end].map((value, i) => value - corners[0][i]);
    const length = Math.hypot(...vector);
    return length ? vector.map(value => value / length * Math.max(0, (size * 1.5 - length) / 2)) : [0, 0];
  };
  const horizontal = outward(1), vertical = outward(2);
  return corners.map(([x, y], index) => {
    const offset = i => (index % 2 ? 1 : -1) * horizontal[i] + (index >= 2 ? 1 : -1) * vertical[i];
    const [ax, ay] = corners[3 - index];
    return svgNode("rect", {
      x: x + offset(0) - size / 2, y: y + offset(1) - size / 2, width: size, height: size, rx: size * 0.14,
      class: "scale-handle", "data-scale-corner": index, "data-scale-cursor": (x - ax) * (y - ay) >= 0 ? "nwse" : "nesw",
    }, [svgNode("title", {}, ["拡大・縮小"])]);
  });
}

function syncArrowMeasurement(input, value, min, scale, max) {
  Object.assign(input, { value: roundTenth(value * scale), min: roundTenth(min * scale) });
  if (Number.isFinite(max)) input.max = roundTenth(max * scale);
  else input.removeAttribute("max");
}

function distanceLayoutGuide(template) {
  const { width, height, items } = template;
  const rectangles = (items ?? []).flatMap(item => {
    if (item.kind === "text" && item.landmarkWidth) {
      const x = item.x - item.landmarkWidth / 2;
      return [[x, item.y, item.landmarkWidth, 300], [x, item.y + 300 + item.lineGap, item.landmarkWidth, 150]];
    }
    if (item.distanceUnitRight) {
      return template.textLayouts?.[item.id]?.ja ??
        [[item.x - 240 - 30 - 345, item.y - 150, 345, 300], [item.x - 240, item.y, 240, 150]];
    }
    return [];
  });
  const rects = [[1, 1, width - 2, height - 2], ...rectangles].map(([x, y, w, h]) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join("");
  const guide = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><g fill="none" stroke="#ffab35" stroke-width="4">${rects}</g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(guide)}`;
}

function landmarkPanelGuide(template) {
  const { drawingWidth: width, drawingHeight: height, landmarkFrame: margin, landmarkLayout, textLayouts } = template;
  const guide = svgNode("svg", { xmlns: "http://www.w3.org/2000/svg", viewBox: `0 0 ${width} ${height}` });
  const outlines = svgNode("g", { fill: "none", stroke: "#ffab35", "stroke-width": margin / 8 });
  const rect = (x, y, width, height, rx = 0) => svgNode("rect", { x, y, width, height, rx });
  for (const inset of [0, margin, 1.5 * margin]) {
    outlines.append(rect(inset, inset, width - 2 * inset, height - 2 * inset, inset ? 2.25 * margin - inset : 0));
  }
  for (const [id, { ja, roman = [] }] of Object.entries(textLayouts)) {
    if (id.startsWith("landmark-distance-")) continue;
    for (const [left, top, width, height, count = 1, pitch = width] of [...ja, ...roman]) {
      for (let i = 0; i < count; i++) outlines.append(rect(left + i * pitch, top, width, height));
    }
  }
  for (const [x, y, width, height] of landmarkLayout.symbolBoxes) outlines.append(rect(x, y, width, height, margin));
  for (const { contourPaths } of template.layouts.cross.arrowSpecs) {
    outlines.append(svgNode("path", { d: drawContours(contourPaths).d }));
  }
  guide.append(outlines);
  return `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(guide))}`;
}

let recentDirectionGuide;
function directionPanelGuide(template) {
  const { width, height, directionLayout: source } = template;
  if (recentDirectionGuide?.source === source && recentDirectionGuide.width === width && recentDirectionGuide.height === height) {
    return recentDirectionGuide.url;
  }
  const guide = svgNode("svg", { xmlns: "http://www.w3.org/2000/svg", viewBox: `0 0 ${width} ${height}` });
  const outlines = svgNode("g", { fill: "none", stroke: "#ffab35", "stroke-width": 4 });
  const rect = ([x, y, width, height]) => svgNode("rect", { x, y, width, height });
  outlines.append(rect([0, 0, source.width, source.height]));
  for (const { ja, roman } of source.fields) outlines.append(...[...ja, ...(roman ? [roman] : [])].map(rect));
  outlines.append(...source.distances.map(rect));
  if (source.enclosure) {
    const [left, top, right, bottom] = source.enclosure;
    outlines.append(rect([left, top, right - left, bottom - top]));
  }
  if (source.roadName) outlines.append(svgNode("path", { d: contourPath(source.roadName) }));
  for (const path of [source.frame, ...source.routes.map(route => route.outline), ...source.roads.map(road => road.outline)]) {
    outlines.append(svgNode("path", { d: contourPath(path) }));
  }
  guide.append(outlines);
  const url = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(guide))}`;
  recentDirectionGuide = { source, width, height, url };
  return url;
}

function render() {
  if (drawingRoad) { renderRoadDraft(); return; }
  const template = currentTemplate();
  const name = projectTitle(state);
  if (byId("project-name").textContent !== name) byId("project-name").textContent = name;
  byId("duplicate-selection").disabled = !selectionCount();
  byId("delete-selection").disabled = !selectionCount() ||
    Boolean(selectedBadgePart && selectedItem()?.badgeParts?.[selectedBadgePart]?.hidden);
  const frame = currentFrame();
  const items = currentItems();
  const sources = items.some(item => item.kind === "bridge") ? bridgeSources(template) : [];
  elements = Object.fromEntries(items.map(item => [item.id, itemGeometry(item, linkedBridgeSpan(item, sources))]));
  const layers = items.filter(item => !item.hidden);
  const loadingStatus = languageFontStatus();
  const localStatus = localLatinStatus(layers);
  artwork = drawSign(template, items, elements, frame);
  const joined = previewRoadJoin(template);
  svg.setAttribute("viewBox", `0 0 ${template.width} ${template.height}`);
  svg.setAttribute("width", template.width);
  svg.setAttribute("height", template.height);
  svg.style.aspectRatio = `${template.width} / ${template.height}`;
  svg.style.setProperty("--board-ratio", template.width / template.height);
  const selected = selectedItem();
  byId("roman-fit-hint").hidden = !elements[selected?.id]?.romanWidthLimited;
  if (selected?.kind === "bridge" && selectionCount() <= 1) syncBridgeDimensions(selected, sources);
  const badgePartBox = selected && elements[selected.id].expresswayWorld?.parts[selectedBadgePart];
  if (selected && selectionCount() <= 1) {
    if (selected.kind === "expressway") syncExpressway(selected, elements[selected.id]);
    const editor = textBoxEditor(selected);
    if (editor) syncTextBoxStyle(editor);
  }
  const chosenArrow = Number.isInteger(selectedArrow) && !template.hiddenArrows[selectedArrow] ? template.arrows[selectedArrow] : null;
  const lengths = state.arrowLengths[layoutKey(state.id, state.junction)] ?? {};
  const arrowInspector = byId("arrow-inspector");
  arrowInspector.hidden = !chosenArrow || selectionCount() > 1;
  if (chosenArrow) {
    const settings = arrowSettings(selectedArrow);
    const scale = arrowScale(settings);
    const spec = template.arrowSpecs[selectedArrow];
    const straightKind = straightArrowKind(spec);
    const { head, tail } = straightKind ? arrowEnds(chosenArrow, spec) : {};
    syncStraightKind(byId("arrow-figure-kind"), straightKind, head && tail ? Math.hypot(head[0] - tail[0], head[1] - tail[1]) : 0,
      arrowRoadWidth(settings, spec) * scale);
    byId("arrowhead-fields").hidden = !spec.line || spec.road || spec.landmarkArrow;
    for (const [id, key, minimum] of arrowheadFields) byId(id).value = roundTenth(100 * arrowheadFactor(settings, key, minimum));
    const ends = spec.endAdjustments;
    byId("arrow-title").textContent = arrowLabel(spec);
    byId("arrow-reset").textContent = spec.road ? "道路線を戻す" : "矢印を戻す";
    byId("remove-arrow").textContent = spec.road ? "道路線を削除" : "矢印を削除";
    byId("arrow-x").value = roundTenth(settings.dx ?? 0);
    byId("arrow-y").value = roundTenth(settings.dy ?? 0);
    byId("arrow-angle").value = rotationAngle(arrowRotation(spec, settings));
    byId("arrow-size").value = roundTenth(arrowSize(settings.size));
    byId("arrow-head-label").textContent = spec.circular ? "終点側の直線延長" : "終点側の伸縮";
    byId("arrow-tail-label").textContent = spec.circular ? "始点側の直線延長" : "始点側の伸縮";
    byId("arrow-head").closest("label").hidden = !spec.head;
    syncArrowMeasurement(byId("arrow-head"), ends.head, ends.headMin, scale);
    syncArrowMeasurement(byId("arrow-tail"), ends.tail, ends.tailMin, scale);
    byId("arrow-tail").closest("label").hidden = !spec.tail;
    byId("road-width-field").hidden = !(spec.line || spec.ringCenter);
    const maxWidth = spec.circular ? Math.min(600, spec.circular.radius * 1.9) : arrowMaxWidth(spec);
    syncArrowMeasurement(byId("road-width"), spec.circular?.width ?? arrowRoadWidth(settings, spec),
      Math.min(arrowMinWidth(spec), maxWidth), scale, maxWidth);
    byId("toggle-bend").hidden = straightKind !== "line" && !spec.bendPoint;
    byId("toggle-bend").textContent = spec.bendPoint ? "中間点を削除して直線に戻す" : "中間点を追加";
    byId("bend-hint").hidden = !spec.bendPoint;
    byId("road-arrows-field").hidden = !supportsRoadArrows(spec);
    byId("road-arrows").value = roadArrowMode(spec, settings);
    byId("overpass-rim-field").hidden = spec.roadStyle !== "overpass";
    byId("overpass-rim").value = roundTenth(spec.overpassRim ?? 0);
  }
  const arrowHandles = [], activeHeadHandles = [];
  for (const direction of headDirections) {
    const input = byId(`arrow-${direction}`);
    const index = template.arrowSpecs.findIndex(spec => spec.key === direction && spec.head);
    input.disabled = index < 0 || template.hiddenArrows[index];
    input.closest("label").hidden = input.disabled;
    const spec = template.arrowSpecs[index];
    syncArrowMeasurement(input, spec?.endAdjustments.head ?? 0, spec?.endAdjustments.headMin ?? -200,
      spec ? arrowScale(arrowSettings(index)) : 1);
    if (index >= 0 && !template.hiddenArrows[index]) {
      const [x, y] = template.arrows[index][0];
      const handles = index === selectedArrow && selectionCount() === 1 ? activeHeadHandles : arrowHandles;
      handles.push(svgNode("circle", { cx: x, cy: y, r: svgUiLength(8), class: "arrow-handle", "data-arrow": direction }));
    }
  }
  const selectedSpec = chosenArrow && template.arrowSpecs[selectedArrow];
  byId("board-arrow-details").hidden = !byId("arrow-controls").querySelector("label:not([hidden])");
  if (selectedSpec?.head && !headDirections.includes(selectedSpec.key) && selectionCount() === 1) {
    const [x, y] = arrowEnds(chosenArrow, selectedSpec).head;
    activeHeadHandles.push(svgNode("circle", { cx: x, cy: y, r: svgUiLength(8), class: "arrow-handle", "data-arrow": selectedSpec.key }));
  }
  svg.setAttribute("aria-label", selected
    ? `標識プレビュー。${itemLabel(selected)}を矢印キーで移動`
    : "標識プレビュー。文字または路線番号を選択");
  const itemTargets = new Map(layers.map(item => [item.id, itemTarget(item, elements[item.id])]));
  const hitTargets = signLayerOrder(template, items).flatMap(id => {
    if (itemTargets.has(id)) return [itemTargets.get(id)];
    const index = arrowLayerIndex(id);
    if (index === null || template.hiddenArrows[index]) return [];
    const points = template.arrows[index];
    const attrs = { fill: "transparent", class: "text-target", "data-arrow-item": index,
      stroke: !joined && selectedArrows.has(index) ? "#8ee8ff" : "transparent", "stroke-width": 12 };
    const drawing = template.arrowSpecs[index].arrowDrawing;
    if (drawing) return [svgNode("path", { ...attrs, d: drawing.d })];
    return [template.arrowSpecs[index].ringCenter
      ? svgNode("path", { ...attrs, d: ringPath(points), "fill-rule": "evenodd" })
      : svgNode("polygon", { ...attrs, points: points.map(point => point.join(",")).join(" ") })];
  });
  hitTargets.push(...arrowHandles, ...activeHeadHandles);
  if (selectedSpec?.bendPoint && selectionCount() === 1) {
    const [cx, cy] = selectedSpec.bendPoint;
    hitTargets.push(svgNode("circle", { cx, cy, r: svgUiLength(9), class: "arrow-handle",
      "data-bend": selectedArrow, style: "fill:#ffcf57;stroke:#18375c;stroke-width:2" }));
  }
  if (selectedSpec?.tail && selectionCount() === 1) {
    const [x, y] = arrowEnds(chosenArrow, selectedSpec).tail;
    hitTargets.push(svgNode("circle", { cx: x, cy: y, r: svgUiLength(8), class: "arrow-handle", "data-arrow-tail": selectedArrow }));
  }
  if (chosenArrow && selectionCount() === 1) {
    const pivot = template.arrowPivots[selectedArrow];
    hitTargets.push(svgNode("polygon", { points: [0, 1, 3, 2].map(i => pivot.corners[i].join(",")).join(" "), class: "scale-outline" }));
  }
  for (const id of selectedIds) if (elements[id] && (!selectedBadgePart || badgePartBox)) hitTargets.push(boxRect(badgePartBox ?? elements[id].box, selectionCount() === 1 ? 0 : 19, {
    fill: "none", stroke: "#8ee8ff", "stroke-width": 2, "vector-effect": "non-scaling-stroke",
    "stroke-dasharray": "5 4", "pointer-events": "none", rx: 12,
  }));
  if (selected && selectionCount() <= 1 && (badgePartBox || hasTextWidth(selected.kind) || selected.kind === "textbox")) {
    const box = badgePartBox ?? elements[selected.id].box;
    for (const [side, x] of [["left", box.x1], ["right", box.x2]]) {
      const handleWidth = svgUiLength(14), handleHeight = svgUiLength(20);
      hitTargets.push(svgNode("rect", { x: x - handleWidth / 2, y: (box.y1 + box.y2) / 2 - handleHeight / 2,
        width: handleWidth, height: handleHeight, rx: svgUiLength(2), class: "width-handle", "data-width-handle": side }));
    }
  }
  if (selectionCount() === 1 && (chosenArrow || (selected && (!selectedBadgePart || badgePartBox)))) {
    const corners = chosenArrow ? template.arrowPivots[selectedArrow].corners : boxAnchors(badgePartBox ?? elements[selected.id].box).slice(0, 4);
    hitTargets.push(...scaleHandles(corners));
    const ends = selected && elements[selected.id].endShape?.ends;
    if (ends) {
      hitTargets.push(...ends.map(([x, y], index) => svgNode("circle", {
        cx: x, cy: y, r: svgUiLength(8), class: "arrow-handle", [`data-${selected.kind}-end`]: index,
      })));
    }
  } else if (selectionCount() > 1 && !joined) {
    const box = selectionBounds(template);
    hitTargets.push(boxRect(box, 0, { class: "scale-outline" }), ...scaleHandles(boxAnchors(box).slice(0, 4)));
  }
  const overlay = svgNode("g", { "clip-path": "url(#board-clip)", "aria-hidden": "true" }, hitTargets);
  if (placement?.linear) {
    overlay.append(...placementVertices(template).map(({ point: [cx, cy] }) =>
      svgNode("circle", { cx, cy, r: 15, fill: template.blue, class: "placement-vertex" })));
  }
  if (drag?.placement?.guide) overlay.append(drag.placement.guide);
  if (drag?.marquee && drag.box) {
    overlay.append(boxRect(drag.box, 0, { class: "selection-marquee" }));
  }
  if (drag?.guides?.length) {
    overlay.prepend(...drag.guides.map(guide => svgNode("line", { ...guide, class: "snap-guide" })));
  }
  const shown = joined ? drawSign(joined, items, elements, frame) : artwork;
  svg.replaceChildren(shown.defs, shown.painted, overlay);
  const referenceName = state.junction !== "blank" && template.layoutReference;
  const landmark = template.referenceCharacterCount && layers.find(item => item.id === "text-landmark");
  const matchingReference = referenceName && (!template.referenceCharacterCount ||
    cellText(landmark?.place ?? "").length === template.referenceCharacterCount);
  const distanceVariant = state.junction !== "blank" && template.distanceLayout;
  const customDistanceSize = distanceVariant && (template.width !== template.drawingWidth || template.height !== template.drawingHeight);
  const useGuide = distanceVariant && (!matchingReference || customDistanceSize);
  const landmarkGuide = state.junction !== "blank" && template.landmarkLayout;
  const directionGuide = state.junction !== "blank" && template.directionLayout;
  const layoutUrl = directionGuide ? directionPanelGuide(template)
    : landmarkGuide ? landmarkPanelGuide(template)
    : useGuide ? distanceLayoutGuide(template)
    : matchingReference ? new URL(`./assets/sign-references/${referenceName}.${template.referenceFormat ?? "png"}`, import.meta.url).href : undefined;
  byId("reference-layout").textContent = useGuide || landmarkGuide ? "文字の配置ガイドを重ねる" : "レイアウト図を重ねる";
  const page = template.referencePage ?? template.drawingPage;
  const sheetUrl = state.junction !== "blank" && page &&
    (!template.referenceCharacterCount || matchingReference)
    ? new URL(`./zushu_16_1-16.pdf#page=${page}`, import.meta.url).href : undefined;
  if (matchingReference && template.referencePage) {
    byId("reference-layout").textContent = "比較図 B-45 を重ねる（交点合わせ）";
    byId("reference-layout-sheet").textContent = "比較用の寸法図を開く（16-113）";
  } else {
    byId("reference-layout-sheet").textContent = "寸法入りの図面を開く";
  }
  renderReference(template.width, template.height, overlay, layoutUrl, sheetUrl);
  syncOptions(items, template);
  renderLayers(items, template);
  byId("sign-code").textContent = template.code;
  byId("dimensions").textContent = `${template.width.toLocaleString("ja-JP")} × ${template.height.toLocaleString("ja-JP")} mm`;
  const invalid = layers.filter(({ id }) => {
    const { box, unsupported, visible } = elements[id];
    return unsupported.length || (visible && !onBoard(box, template.height, template.width));
  });
  const importedJapanese = japaneseFonts.get(state.japaneseFont);
  const missingJapanese = !japaneseFont() || (state.japaneseFont && !importedJapanese?.face);
  const missingLatin = !latinFace(state.latinFont) && usesLatinFont(layers);
  const missingChars = [...new Set(invalid.flatMap(item => elements[item.id].unsupported))];
  const languageStatus = missingChars.length ? loadingStatus : "";
  const fontsUnavailable = Boolean(missingJapanese || missingLatin || localStatus || languageStatus || missingChars.length);
  setOutputDisabled(fontsUnavailable || invalid.length > 0, fontsUnavailable);
  byId("save-project").disabled = false;
  const activeFont = activeLatinFont();
  for (const select of [controls.latinFont, controls.itemLatinFont, controls.placeLatin]) {
    for (const option of select.options) if (option.value) {
      option.disabled = !latinFace(option.value) && !localLatin.get(option.value)?.file;
    }
  }
  controls.latinFont.disabled = !activeFont;
  controls.latinFont.value = state.latinFont;
  if (selected && hasLatinFontSetting(selected.kind)) {
    const part = selectedBadgeStyle(selected);
    syncFontChoice(controls.itemLatinFont, byId("item-font-source"), (part ?? selected).latinFont,
      (part && selected.latinFont) || state.latinFont, part ? "札全体と連動" : "板面と連動");
    if (selected.kind === "text") {
      syncFontChoice(controls.placeLatin, byId("place-font-source"), selected.placeLatinFont,
        selected.latinFont ?? state.latinFont, selected.verticalPlace ? "基本と連動" : "ローマ字と連動");
    }
  }
  controls.itemLatinFont.disabled = !activeFont;
  controls.placeLatin.disabled = !activeFont;
  controls.distanceDigitStyle.querySelector('[value="thin"]').disabled = !distanceFont;
  controls.reset.disabled = !selected || !movedFromOriginal(selected);
  const transforms = state.arrowTransforms[layoutKey(state.id, state.junction)] ?? {};
  controls.resetLayout.disabled = !items.some(movedFromOriginal) && !Object.values(lengths).some(value => Number.isFinite(value) && value !== 0)
    && !Object.entries(transforms).some(([index, entry]) => {
      const spec = template.arrowSpecs[index];
      if (spec?.label && entry.hidden) return false;
      return entry.dx || entry.dy || entry.tail || rotationAngle(entry.angle) || entry.hidden || Number.isFinite(entry.overpassRim) ||
        arrowSize(entry.size) !== 100 || arrowRoadWidth(entry, spec) !== arrowDefaultWidth(spec) || roadArrowMode(spec, entry) !== "none" ||
        arrowheadFields.some(([, key, minimum]) => arrowheadFactor(entry, key, minimum) !== defaultArrowheadFactor);
    });
  const visibleElements = Object.fromEntries(layers.map(item => [item.id, elements[item.id]]));
  controls.selectionStatus.textContent = selected && japaneseFont() && selectionCount() <= 1 ? warningsFor(selected.id, template, visibleElements, frame) : "";
  if (localStatus || languageStatus) {
    controls.fontStatus.textContent = localStatus || languageStatus;
  } else if (state.japaneseFont && !importedJapanese?.face) {
    controls.fontStatus.textContent = importedJapanese?.failed
      ? "保存した日本語書体を読み込めませんでした。板面の書体設定で読み込み直すか、標準の書体を選んでください。"
      : "保存した日本語書体を読み込んでいます。";
  } else if (missingJapanese || missingLatin) {
    controls.fontStatus.textContent = fontsLoading
      ? "書体を読み込んでいます。"
      : `${missingJapanese ? "日本語" : "英数字"}の書体を読み込めませんでした。ページを再読み込みしてください。`;
  } else if (missingChars.length) {
    controls.fontStatus.textContent = "選択した書体にない文字：" + missingChars.join(" ");
  } else {
    controls.fontStatus.textContent = invalid.length
      ? `${invalid.map(itemLabel).join("、")}の位置や文字を調整すると、画像を書き出せます。`
      : "";
  }
}

function refresh() {
  render();
  if (drag) return;
  const saved = persist();
  recordHistory();
  return saved;
}

byId("layers").addEventListener("click", event => {
  const target = event.target.closest("button");
  if (!target) return;
  const id = target.dataset.layer ?? target.dataset.visibility;
  const visibility = Boolean(target.dataset.visibility);
  if (drawingRoad) { editDraftLayer(id, visibility); return; }
  const index = arrowLayerIndex(id);
  if (Number.isInteger(index)) {
    const template = currentTemplate();
    if (!template.arrows[index] || template.deletedArrows[index]) return;
    const hidden = template.hiddenArrows[index];
    if (visibility && !hidden) {
      selectedArrows.delete(index);
      selectedArrow = [...selectedArrows].at(-1) ?? null;
      syncInspector();
      updateArrow(index, { layerHidden: true });
    } else {
      if (hidden) arrowSettings(index).layerHidden = false;
      if (visibility) refresh();
      else selectArrow(index, event.shiftKey || multiSelectMode);
    }
    return;
  }
  const item = currentItems().find(entry => entry.id === id);
  if (!item) return;
  if (target.dataset.visibility) {
    item.hidden = !item.hidden;
    if (item.hidden) selectedIds.delete(id);
    if (item.hidden && state.selected === id) state.selected = [...selectedIds].at(-1) ?? "";
    syncInspector();
    refresh();
  } else {
    if (item.hidden) item.hidden = false;
    selectItem(id, event.shiftKey || multiSelectMode);
  }
});
for (const [id, step] of [["layer-up", 1], ["layer-down", -1]]) {
  byId(id).addEventListener("click", () => {
    if (drawingRoad) { moveDraftLayer(step); return; }
    if (selectionCount() > 1) return;
    const items = currentItems();
    const order = signLayerOrder(currentTemplate(), items);
    const index = order.indexOf(activeLayer());
    const next = index + step;
    if (index < 0 || next < 0 || next >= order.length) return;
    [order[index], order[next]] = [order[next], order[index]];
    state.layerOrders[layoutKey(state.id, state.junction)] = order;
    const position = new Map(order.map((key, i) => [key, i]));
    items.sort((a, b) => position.get(a.id) - position.get(b.id));
    history.group = null;
    refresh();
  });
}
byId("reset-all").addEventListener("click", () => {
  resetBackup = structuredClone(state);
  state.layouts = {};
  state.addedArrows = {};
  state.layerOrders = {};
  state.arrowLengths = {};
  state.arrowTransforms = {};
  state.boardSizes = {};
  state.textPresets = {};
  state.frame = templates[state.id].innerFrame ? "edge" : "line";
  state.boardBlue = defaultBoardBlue;
  state.selected = "";
  selectedArrow = null;
  clearSelection();
  endDrag();
  byId("undo-reset").hidden = false;
  syncBoard();
  refresh();
});
byId("undo-reset").addEventListener("click", () => {
  if (!resetBackup) return;
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, resetBackup);
  selectedArrow = null;
  clearSelection();
  if (state.selected) selectedIds.add(state.selected);
  resetBackup = null;
  byId("undo-reset").hidden = true;
  endDrag();
  syncBoard();
  refresh();
});

function switchTemplate(id, junction = state.junction) {
  if (templates[id].directionLayout && templates[state.id].code !== templates[id].code) state.frame = "edge";
  state.id = id;
  state.junction = templateJunction(id, junction);
  state.selected = "";
  selectedArrow = null;
  clearSelection();
  endDrag();
  syncBoard();
  refresh();
}
controls.template.addEventListener("change", () => {
  const id = controls.template.value;
  if (selectableTemplates.has(id)) switchTemplate(id, "cross");
});
byId("distance-layout").addEventListener("change", event => switchTemplate(event.target.value, "cross"));
byId("landmark-layout").addEventListener("change", event => switchTemplate(event.target.value, "cross"));
byId("direction-layout").addEventListener("change", event => {
  const id = event.target.value;
  if (templates[id]?.directionLayout?.code === templates[state.id].code) switchTemplate(id, "cross");
});
byId("landmark-count").addEventListener("change", () => {
  const count = Number(byId("landmark-count").value);
  if (!Number.isInteger(count) || count < 2 || count > 12) return;
  switchTemplate(`drawing-114-b-100-${count}`, "cross");
});
controls.frame.addEventListener("change", () => {
  state.frame = controls.frame.value;
  refresh();
});
function applyTextSizePreset() {
  const preset = guidanceTextPresets[controls.textPreset.value];
  if (!preset) return;
  state.textPresets[layoutKey(state.id, state.junction)] = controls.textPreset.value;
  const items = currentItems().filter(item => item.kind === "text");
  for (const item of items) applyGuidanceTextHeight(item, preset);
  history.group = null;
  syncInspector();
  refresh();
  syncTextPresetExample(items.length);
}
controls.textPreset.addEventListener("change", applyTextSizePreset);
byId("apply-text-size-preset").addEventListener("click", applyTextSizePreset);
controls.boardBlue.addEventListener("change", () => {
  if (!Object.hasOwn(boardBlues, controls.boardBlue.value)) return;
  state.boardBlue = controls.boardBlue.value;
  refresh();
});
for (const [key, input] of [["width", controls.boardWidth], ["height", controls.boardHeight]]) {
  input.addEventListener("change", () => {
    if (!Number.isFinite(input.valueAsNumber)) { syncBoard(); return; }
    const min = boardMinimum(templates[state.id], key);
    const size = state.boardSizes[layoutKey(state.id, state.junction)] ??= {};
    size[key] = boardExtent(input.valueAsNumber, min);
    syncBoard();
    refresh();
  });
}
controls.selection.addEventListener("change", () => {
  const value = controls.selection.value;
  if (value.startsWith("arrow-")) selectArrow(Number(value.slice(6)));
  else selectItem(value);
});
function setArrowLength(direction, value) {
  const specs = activeArrowLayout().arrowSpecs;
  const index = specs.findIndex(spec => spec.key === direction);
  const spec = specs[index];
  if (!spec?.head) return;
  const key = layoutKey(state.id, state.junction);
  const lengths = state.arrowLengths[key] ??= {};
  lengths[direction] = arrowEndAdjustments(spec, value, arrowSettings(index).tail).head;
  refresh();
}
function updateArrow(index, changes) {
  const key = layoutKey(state.id, state.junction);
  if (Number.isFinite(changes.tail)) {
    const spec = activeArrowLayout().arrowSpecs[index];
    changes.tail = arrowEndAdjustments(spec, state.arrowLengths[key]?.[spec.key], changes.tail, "tail").tail;
  }
  const entries = state.arrowTransforms[key] ??= {};
  const entry = entries[index] ??= {};
  Object.assign(entry, changes);
  refresh();
}
function rotateArrow(index, value) {
  const spec = activeArrowLayout().arrowSpecs[index];
  const angle = rotationAngle(value);
  if (angle !== rotationAngle(arrowRotation(spec, arrowSettings(index)))) updateArrow(index, { angle: angle - (spec.baseAngle ?? 0) });
  else byId("arrow-angle").value = angle;
}
byId("arrow-angle").addEventListener("change", event => {
  const angle = event.target.valueAsNumber;
  if (Number.isInteger(selectedArrow) && Number.isFinite(angle)) rotateArrow(selectedArrow, angle);
});
byId("arrow-size").addEventListener("change", event => {
  if (!Number.isInteger(selectedArrow)) return;
  const input = event.target;
  if (Number.isFinite(input.valueAsNumber)) updateArrow(selectedArrow, { size: arrowSize(input.valueAsNumber) });
  else input.value = roundTenth(arrowSize(arrowSettings(selectedArrow).size));
});
byId("arrow-head").addEventListener("change", event => {
  if (!Number.isInteger(selectedArrow) || !Number.isFinite(event.target.valueAsNumber)) return;
  setArrowLength(activeArrowLayout().arrowSpecs[selectedArrow].key, event.target.valueAsNumber / arrowScale(arrowSettings(selectedArrow)));
});
for (const [id, key, minimum] of arrowheadFields) {
  byId(id).addEventListener("change", event => {
    if (!Number.isInteger(selectedArrow)) return;
    const spec = activeArrowLayout().arrowSpecs[selectedArrow];
    const value = event.target.valueAsNumber;
    if (spec?.line && !spec.road && Number.isFinite(value)) updateArrow(selectedArrow, { [key]: Math.max(minimum, value / 100) });
  });
}
for (const [id, key] of [["arrow-x", "dx"], ["arrow-y", "dy"], ["arrow-tail", "tail"]]) {
  const input = byId(id);
  input.addEventListener("change", () => {
    if (!Number.isInteger(selectedArrow) || !Number.isFinite(input.valueAsNumber)) return;
    const scale = key === "tail" ? arrowScale(arrowSettings(selectedArrow)) : 1;
    updateArrow(selectedArrow, { [key]: input.valueAsNumber / scale });
  });
}
byId("road-width").addEventListener("change", event => {
  if (!Number.isInteger(selectedArrow)) return;
  const input = event.target;
  const settings = arrowSettings(selectedArrow);
  const spec = activeArrowLayout().arrowSpecs[selectedArrow];
  if (!(spec.line || spec.ringCenter)) return;
  const scale = arrowScale(settings);
  if (Number.isFinite(input.valueAsNumber)) {
    updateArrow(selectedArrow, { roadWidth: arrowRoadWidth({ roadWidth: input.valueAsNumber / scale }, spec) });
  } else render();
});
byId("toggle-bend").addEventListener("click", () => {
  const spec = currentTemplate().arrowSpecs[selectedArrow];
  if (selectionCount() !== 1 || (!spec?.bendPoint && straightArrowKind(spec) !== "line")) return;
  history.group = null;
  updateArrow(selectedArrow, { bend: spec.bendPoint ? null : { fraction: 0.5, offset: 0 } });
  svg.focus({ preventScroll: true });
});

byId("road-arrows").addEventListener("change", event => {
  if (!Number.isInteger(selectedArrow)) return;
  const spec = activeArrowLayout().arrowSpecs[selectedArrow];
  if (!supportsRoadArrows(spec)) return;
  history.group = null;
  updateArrow(selectedArrow, { roadArrows: roadArrowMode(spec, { roadArrows: event.target.value }) });
});
byId("overpass-rim").addEventListener("change", event => {
  const spec = activeArrowLayout().arrowSpecs[selectedArrow];
  const value = event.target.valueAsNumber;
  if (spec?.roadStyle === "overpass" && Number.isFinite(value)) {
    updateArrow(selectedArrow, { overpassRim: Math.max(0, value) / arrowScale(arrowSettings(selectedArrow)) });
  }
});

byId("roadname-tips").addEventListener("change", event => {
  const item = selectedItem();
  if (item?.kind !== "roadname") return;
  const tips = event.target.value;
  if (tips === "left" || tips === "right") item.roadTips = tips;
  else delete item.roadTips;
  syncRoadNameMargin(item);
  refresh();
});
byId("roadname-margin").addEventListener("change", event => {
  const item = selectedItem();
  const value = event.target.valueAsNumber;
  if (item?.kind !== "roadname" || !item.roadTips) return;
  if (Number.isFinite(value)) {
    history.group = null;
    const margin = Math.max(0, value) / figureSizeScale(item);
    if (margin === defaultRoadFlatMargin) delete item.roadFlatMargin;
    else item.roadFlatMargin = margin;
    refresh();
  }
  syncRoadNameMargin(item);
});
for (const { id, key, min, initial } of bridgeFields) {
  byId(id).addEventListener("change", event => {
    const item = selectedItem();
    const value = event.target.valueAsNumber;
    if (item?.kind !== "bridge" || event.target.disabled) return;
    if (Number.isFinite(value)) {
      history.group = null;
      const dimension = Math.max(Math.min(min, item[key] ?? initial), value / figureSizeScale(item));
      if (dimension === initial) delete item[key];
      else item[key] = dimension;
      refresh();
    } else syncBridgeDimensions(item);
  });
}
byId("bridge-road").addEventListener("change", event => {
  const item = selectedItem();
  if (item?.kind !== "bridge") return;
  const sources = bridgeSources(currentTemplate());
  const source = sources.find(entry => entry.key === event.target.value);
  const span = linkedBridgeSpan(item, sources);
  if (span !== undefined) item.bridgeLength = bridgeBaseLength(item, span);
  if (source) item.bridgeRoad = { layout: layoutKey(state.id, state.junction), key: source.key };
  else delete item.bridgeRoad;
  history.group = null;
  refresh();
});
byId("arrow-reset").addEventListener("click", () => {
  if (!Number.isInteger(selectedArrow)) return;
  const key = layoutKey(state.id, state.junction);
  const direction = currentTemplate().arrowSpecs[selectedArrow].key;
  delete state.arrowTransforms[key]?.[selectedArrow];
  if (state.arrowLengths[key]) delete state.arrowLengths[key][direction];
  refresh();
});
for (const direction of headDirections) {
  const input = byId(`arrow-${direction}`);
  input.addEventListener("input", () => {
    if (!Number.isFinite(input.valueAsNumber)) return;
    const index = activeArrowLayout().arrowSpecs.findIndex(spec => spec.key === direction && spec.head);
    if (index >= 0) setArrowLength(direction, input.valueAsNumber / arrowScale(arrowSettings(index)));
  });
}

function addItem(kind, [x, y], end, width) {
  const items = currentItems();
  if (kind === "interchange" || kind === "ic") {
    const rows = kind === "ic" ? interchangeRows.slice(1) : interchangeRows;
    const { width, height } = currentTemplate();
    const scale = Math.min(1, width * 0.9 / 1740, height * 0.9 / (520 * rows.length));
    clearSelection();
    for (const [index, row] of rows.entries()) {
      const center = y + (index - (rows.length - 1) / 2) * 520 * scale;
      const { id, ...style } = row;
      const part = newItem("expressway", items, Math.round(x), Math.round(center + 130 * scale),
        { ...style, x: Math.round(x), y: Math.round(center + 130 * scale), size: 200 * scale });
      items.push(part);
      selectedIds.add(part.id);
      state.selected = part.id;
    }
    syncInspector();
    refresh();
    return;
  }
  const properties = kind === "roadside" ? { size: 70 }
    : kind === "bridge" && width !== undefined ? { bridgeWidth: width } : {};
  const item = newItem(kind, items, Math.round(x), Math.round(y), properties);
  applyGuidanceTextHeight(item, guidanceTextPresets[state.textPresets[layoutKey(state.id, state.junction)]]);
  if (end) {
    const [dx, dy] = [end[0] - x, end[1] - y];
    item.bridgeLength = Math.hypot(dx, dy);
    item.roadAngle = rotationAngle(vectorAngle([dx, dy]));
    item.x = Math.round(x + dx / 2);
    item.y = Math.round(y + dy / 2);
    item.dx = x + dx / 2 - item.x;
    item.dy = y + dy / 2 - item.y;
  } else {
    const [cx, cy] = boxCenter(itemGeometry(item).box);
    item.x += Math.round(x - cx);
    item.y += Math.round(y - cy);
  }
  items.push(item);
  selectItem(item.id);
}

function appendRoad(road, index = currentTemplate().arrows.length) {
  const key = layoutKey(state.id, state.junction);
  (state.addedArrows[key] ??= []).push(road);
  selectArrow(index);
  svg.focus({ preventScroll: true });
}

function setPlacement(next) {
  if (placement === next) return;
  if (drag?.placement) endDrag();
  placement?.button.setAttribute("aria-pressed", "false");
  placement = next;
  if (next) {
    handMode = multiSelectMode = false;
    if (smallScreen.matches) setDock("none");
  }
  syncModes();
  byId("active-tool").hidden = !next;
  byId("tool-name").textContent = next?.button.dataset.label ?? "";
  placement?.button.setAttribute("aria-pressed", "true");
  controls.stage.classList.toggle("drawing-road", Boolean(placement) || Boolean(drawingRoad));
  controls.stage.classList.toggle("placing-figure", Boolean(placement));
  controls.stage.classList.toggle("cutting-road", placement?.kind === "split");
  byId("placement-hint").textContent = !placement ? "" : placement.kind === "split" ? "分割したい位置を選択" : placement.linear
    ? "始点から終点までドラッグ" : "板面をクリックして配置";
  render();
}

for (const [id, kind, linear] of [
  ["split-road", "split"],
  ["add-text", "text"], ["add-label", "label"], ["add-textbox", "textbox"], ["add-enclosure", "enclosure"], ["add-distance", "distance"],
  ["add-route", "route"], ["add-roadname", "roadname"], ["add-expressway", "expressway"],
  ["add-interchange", "interchange"], ["add-ic", "ic"],
  ["add-noentry", "noentry"], ["add-train", "train"], ["add-bus", "bus"], ["add-roadside-icon", "roadside"],
  ["add-tunnel-icon", "tunnel"], ["add-car-icon", "car"], ["add-radio-icon", "radio"],
  ["add-landmark-arrow", "landmark-arrow", true],
  ["add-bridge", "bridge", true], ["add-roundabout", "ring"],
  ["add-arrow", "arrow", true], ["add-road", "line", true], ["add-striped-road", "striped", true], ["add-overpass", "overpass", true],
]) {
  const button = byId(id);
  button.setAttribute("aria-pressed", "false");
  button.addEventListener("click", () => {
    setDrawingRoad(false);
    roadJoin = null;
    setPlacement(placement?.button === button ? null : { button, kind, linear });
    svg.focus({ preventScroll: true });
  });
}

function setDrawingRoad(active) {
  if (Boolean(drawingRoad) === active) return;
  if (active) {
    setPlacement(null);
    endDrag();
    const { width, height } = currentTemplate();
    const key = layoutKey(state.id, "blank");
    const blank = state.boardSizes[key];
    const visited = state.layouts[key] || state.addedArrows[key];
    const template = templates[state.id];
    drawingRoad = {
      width: boardExtent(blank?.width, boardMinimum(template, "width", true), visited ? defaultBoardExtent(template, "width") : width),
      height: boardExtent(blank?.height, boardMinimum(template, "height", true), visited ? defaultBoardExtent(template, "height") : height),
      strokes: [], selected: "", nextStroke: 1, undo: [], redo: [],
    };
  } else {
    if (drag?.sketch) endDrag();
    drawingRoad = null;
  }
  byId("draw-road").setAttribute("aria-pressed", String(active));
  handMode = multiSelectMode = false;
  syncModes();
  if (smallScreen.matches) setDock("none");
  for (const button of dockButtons) button.disabled = active && !["none", "layers"].includes(button.dataset.dock);
  for (const id of ["select-mode", "multi-select-mode", "pan-mode", "toggle-tools"]) byId(id).disabled = active;
  if (active) byId("duplicate-selection").disabled = byId("delete-selection").disabled = true;
  byId("draw-draft-controls").hidden = !active;
  controls.template.disabled = active;
  document.querySelector(".workspace").classList.toggle("drawing-draft", active);
  controls.stage.classList.toggle("drawing-road", active);
  render();
  updateHistoryButtons();
  svg.focus({ preventScroll: true });
}

function draftLayerSnapshot() {
  const { width, height, strokes, selected } = drawingRoad;
  return { width, height, strokes: [...strokes], selected };
}

function recordDraftLayerChange() {
  drawingRoad.undo.push(draftLayerSnapshot());
  drawingRoad.redo.length = 0;
}

function editDraftLayer(id, visibility) {
  const index = drawingRoad.strokes.findIndex(stroke => stroke.id === id);
  if (index < 0 || drag) return;
  if (visibility) {
    recordDraftLayerChange();
    const stroke = drawingRoad.strokes[index];
    drawingRoad.strokes[index] = { ...stroke, hidden: !stroke.hidden };
  } else drawingRoad.selected = id;
  renderRoadDraft();
}

function moveDraftLayer(step) {
  const { strokes, selected } = drawingRoad;
  const index = strokes.findIndex(stroke => stroke.id === selected);
  const next = index + step;
  if (drag || index < 0 || next < 0 || next >= strokes.length) return;
  recordDraftLayerChange();
  [strokes[index], strokes[next]] = [strokes[next], strokes[index]];
  renderRoadDraft();
}

for (const axis of ["width", "height"]) {
  const input = byId(`draft-board-${axis}`);
  input.addEventListener("change", () => {
    if (!drawingRoad) return;
    const before = drawingRoad[axis];
    const next = boardExtent(input.valueAsNumber, boardMinimum(templates[state.id], axis, true), before);
    if (drag || before === next) { input.value = before; return; }
    recordDraftLayerChange();
    const scale = next / before;
    const coordinate = axis === "width" ? 0 : 1;
    drawingRoad[axis] = next;
    drawingRoad.strokes = drawingRoad.strokes.map(stroke => ({
      ...stroke,
      points: stroke.points.map(point => point.map((value, i) => i === coordinate ? value * scale : value)),
    }));
    renderRoadDraft();
  });
}

function renderRoadDraft() {
  const { width, height, strokes, selected } = drawingRoad;
  const panel = { width, height };
  for (const axis of ["width", "height"]) {
    const input = byId(`draft-board-${axis}`);
    input.value = panel[axis];
    input.min = boardMinimum(templates[state.id], axis, true);
  }
  const defs = svgNode("defs", {}, [svgNode("clipPath", { id: "draft-clip" }, [svgNode("rect", panel)])]);
  const overlay = svgNode("g", { "clip-path": "url(#draft-clip)", style: `--draft-road-width: ${draftRoadWidth(panel)}` }, strokes.filter(stroke => !stroke.hidden).map(({ id, points }) => svgNode("polyline", {
    class: "road-sketch", "aria-current": id === selected ? "true" : "false", points: points.map(point => point.join(",")).join(" "),
  })));
  if (drag?.sketch) overlay.append(drag.sketch.preview);
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.setAttribute("aria-label", "自由描画の下書き");
  svg.style.aspectRatio = `${width} / ${height}`;
  svg.style.setProperty("--board-ratio", width / height);
  svg.replaceChildren(defs, svgNode("rect", { ...panel, fill: currentBlue() }), overlay);
  renderReference(width, height, overlay);
  byId("sign-code").textContent = "自由描画・下書き";
  byId("dimensions").textContent = `${width.toLocaleString("ja-JP")} × ${height.toLocaleString("ja-JP")} mm`;
  setOutputDisabled(true);
  byId("save-project").disabled = true;
  byId("confirm-road-draft").disabled = !strokes.length || Boolean(drag?.sketch);
  renderLayerRows(strokes.map(({ id, hidden, number }) => ({ id, hidden, label: `下書き線 ${number}`, selected: id === selected })), selected);
  updateHistoryButtons();
}

function confirmRoadDraft() {
  if (!drawingRoad || drag) return;
  const { width, height, strokes } = drawingRoad;
  const roads = recognizeRoadNetwork(strokes, { width, height });
  if (!roads.length) return;
  setDrawingRoad(false);
  state.junction = "blank";
  const key = layoutKey(state.id, state.junction);
  state.boardSizes[key] = { ...state.boardSizes[key], width, height };
  const added = state.addedArrows[key] ??= [];
  const roadWidth = draftRoadWidth({ width, height });
  let selected = null;
  for (const { hidden, ...road } of roads) {
    const index = added.push({ ...road, width: road.width ?? roadWidth }) - 1;
    if (hidden) (state.arrowTransforms[key] ??= {})[index] = { layerHidden: true };
    else selected = index;
  }
  history.group = null;
  syncBoard();
  if (selected === null) selectItem("");
  else selectArrow(selected);
}

byId("draw-road").addEventListener("click", () => setDrawingRoad(!drawingRoad));
byId("confirm-road-draft").addEventListener("click", confirmRoadDraft);
byId("cancel-road-draft").addEventListener("click", () => setDrawingRoad(false));
document.addEventListener("keydown", event => {
  if (event.target.closest?.("dialog, input[type=search]") || workspace.hidden || event.key !== "Escape" || event.isComposing) return;
  if (drawingRoad) setDrawingRoad(false);
  else if (placement) setPlacement(null);
  else if (roadJoin) { roadJoin = null; render(); }
  else if (handMode || multiSelectMode) chooseMode("select");
  else if (!drag) selectItem("");
});

function selectedStraightRoads(template) {
  if (selectedArrows.size !== 2 || selectedIds.size) return [];
  const indices = [...selectedArrows];
  return indices.every(index => {
    const spec = template.arrowSpecs[index];
    return spec?.road && spec.line?.length === 2 && !spec.roadStyle && !template.hiddenArrows[index];
  }) ? indices : [];
}

function roadJoinPlan(template, indices) {
  const roads = indices.map(index => {
    const spec = template.arrowSpecs[index], settings = arrowSettings(index);
    const { head, tail } = arrowEnds(template.arrows[index], spec);
    const mode = roadArrowMode(spec, settings);
    return { points: [tail, head], width: arrowRoadWidth(settings, spec) * arrowScale(settings),
      arrows: [mode === "start" || mode === "both", mode === "end" || mode === "both"] };
  });
  const [first, second] = roads;
  const sameWidth = Math.abs(first.width - second.width) <= Math.max(first.width, second.width) * 1e-10;
  const geometry = straightRoadJoin(roads, template.width, template.height);
  if (!geometry) return { sameWidth };
  const ends = geometry.ends.map(index => ({ width: roads[index >> 1].width, arrow: roads[index >> 1].arrows[index % 2] }));
  return { ...geometry, ends, sameWidth };
}

function roadJoinFigures(plan, radius) {
  const [start, end] = plan.ends;
  if (radius > 0 && !plan.sameWidth) return null;
  const points = joinedRoadParts(plan, radius);
  if (points.length === 1) {
    const arrows = start.arrow && end.arrow ? "both" : start.arrow ? "start" : end.arrow ? "end" : "none";
    return [{ road: { kind: "corner", points: points[0], width: start.width, endWidth: end.width }, arrows }];
  }
  return points.map((line, index) => {
    const curved = line.length === 3;
    if (curved) return { road: { kind: "sketch", points: line, curved, arc: true, width: start.width }, arrows: "none" };
    const first = index === 0;
    const { arrow } = first ? start : end;
    const width = radius > 0 ? start.width : first ? start.width : end.width;
    return { road: { kind: "sketch", points: line, curved, width }, arrows: arrow ? (first ? "start" : "end") : "none" };
  });
}

function syncRoadJoin(template, indices) {
  const button = byId("join-roads"), mode = byId("join-road-mode"), slider = byId("join-radius");
  const key = `${state.id}/${state.junction}:${indices.join(",")}`;
  if (roadJoin?.key !== key) roadJoin = null;
  button.hidden = !indices.length;
  button.setAttribute("aria-expanded", String(Boolean(roadJoin)));
  byId("join-road-options").hidden = !roadJoin;
  if (!roadJoin) return null;
  const plan = roadJoinPlan(template, indices);
  const rounded = mode.value === "round";
  const canRound = Boolean(plan.sameWidth && plan.rays && plan.minRadius <= plan.maxRadius);
  byId("join-radius-field").hidden = !rounded || !canRound;
  if (rounded && canRound) {
    slider.min = plan.minRadius;
    slider.max = plan.maxRadius;
    slider.value = Math.max(plan.minRadius, Math.min(plan.maxRadius, roadJoin.radius ?? 200));
    byId("join-radius-value").value = `${slider.value} mm`;
  }
  let message = "";
  if (!plan.sameWidth) message = "2本の道路の幅が異なるため、円弧を作成できません。両方の幅をそろえてください。";
  else if (!plan.ends) message = "板面内で接続できる端が見つかりません。";
  else if (rounded && !canRound) message = "この位置に道路幅を維持した円弧を入れるには、接続する直線に角度と十分な長さが必要です。";
  const canApply = Boolean(plan.ends && (!rounded || canRound));
  const status = byId("join-road-status");
  if (status.textContent !== message) status.textContent = message;
  byId("apply-road-join").disabled = !canApply;
  return canApply ? roadJoinFigures(plan, rounded ? slider.valueAsNumber : 0) : null;
}

function previewRoadJoin(template) {
  const indices = selectedStraightRoads(template);
  const figures = syncRoadJoin(template, indices);
  if (!figures) return null;
  const hiddenArrows = template.hiddenArrows.map((hidden, index) => hidden || indices.includes(index));
  const arrows = [...template.arrows], arrowSpecs = [...template.arrowSpecs];
  for (const { road, arrows: roadArrows } of figures) {
    const key = `preview-join-${arrows.length}`;
    const { points, ...spec } = road.kind === "corner" ? cornerRoadPart(key, road.points, road.width, road.endWidth)
      : road.arc ? arcRoadPart(key, road.points, road.width) : roadPart(key, road.points, road.width, road.width);
    const arrowDrawing = spec.circular ? arcRoadOutline(spec.circular, roadArrows)
      : roadArrows === "none" ? null : roadArrowOutline(points, roadArrows, false);
    arrows.push(points);
    arrowSpecs.push({ ...spec, roadArrows, arrowDrawing });
  }
  return { ...template, arrows, arrowSpecs, hiddenArrows };
}

byId("join-roads").addEventListener("click", () => {
  const indices = selectedStraightRoads(currentTemplate());
  if (!indices.length) return;
  roadJoin = { key: `${state.id}/${state.junction}:${indices.join(",")}` };
  byId("join-road-mode").value = "sharp";
  render();
  byId("join-road-mode").focus();
});
byId("join-road-mode").addEventListener("change", render);
byId("join-radius").addEventListener("input", event => {
  if (roadJoin) roadJoin.radius = event.target.valueAsNumber;
  render();
});
byId("cancel-road-join").addEventListener("click", () => {
  roadJoin = null;
  render();
  byId("join-roads").focus();
});
byId("apply-road-join").addEventListener("click", () => {
  const template = currentTemplate();
  const indices = selectedStraightRoads(template);
  const figures = syncRoadJoin(template, indices);
  if (!figures) return;
  const key = layoutKey(state.id, state.junction);
  const added = state.addedArrows[key] ??= [];
  const firstIndex = template.arrows.length;
  for (const index of indices) hideArrow(index);
  figures.forEach(({ road, arrows }, i) => {
    added.push(road);
    if (arrows !== "none") (state.arrowTransforms[key] ??= {})[firstIndex + i] = { roadArrows: arrows };
  });
  roadJoin = null;
  history.group = null;
  selectArrow(firstIndex + (figures.length === 3 ? 1 : 0));
  svg.focus({ preventScroll: true });
});

function hideArrow(index) {
  const key = layoutKey(state.id, state.junction);
  const entries = state.arrowTransforms[key] ??= {};
  const spec = activeArrowLayout().arrowSpecs[index];
  const linked = currentItems().filter(item => item.bridgeRoad?.layout === key && item.bridgeRoad.key === spec.key);
  if (linked.length) {
    const sources = bridgeSources(currentTemplate());
    for (const item of linked) {
      const span = linkedBridgeSpan(item, sources);
      if (span !== undefined) item.bridgeLength = bridgeBaseLength(item, span);
    }
  }
  if (spec.label) {
    delete state.arrowLengths[key]?.[spec.key];
    entries[index] = { hidden: true };
  } else (entries[index] ??= {}).hidden = true;
}
function deleteSelection({ wholeBadge = false } = {}) {
  const items = currentItems();
  if (selectionCount() > 1) {
    for (let i = items.length - 1; i >= 0; i--) if (selectedIds.has(items[i].id)) items.splice(i, 1);
    for (const index of selectedArrows) hideArrow(index);
    clearSelection();
    state.selected = "";
    selectedArrow = null;
    syncInspector();
    refresh();
    return;
  }
  const index = items.findIndex(item => item.id === state.selected);
  if (index >= 0) {
    if (!wholeBadge && selectedBadgePart && items[index].kind === "expressway") {
      const part = selectedBadgeStyle(items[index], true);
      if (!part) return;
      part.hidden = true;
      history.group = null;
      syncInspector();
      refresh();
      return;
    }
    items.splice(index, 1);
    selectItem("");
  } else if (Number.isInteger(selectedArrow)) {
    const arrow = selectedArrow;
    selectedArrow = null;
    selectedArrows.delete(arrow);
    hideArrow(arrow);
    syncInspector();
    refresh();
  }
}
byId("remove").addEventListener("click", () => {
  deleteSelection();
  svg.focus({ preventScroll: true });
});
byId("remove-selected").addEventListener("click", deleteSelection);
byId("remove-arrow").addEventListener("click", deleteSelection);
byId("delete-selection").addEventListener("click", () => {
  if (drawingRoad || drag || !selectionCount()) return;
  deleteSelection();
  svg.focus({ preventScroll: true });
});
function duplicateSelection() {
  if (!selectionCount() || drag || drawingRoad) return;
  const previous = clipboard;
  try {
    copySelection(false);
    if (clipboard !== previous) pasteSelection();
  } finally {
    clipboard = previous;
  }
}
byId("duplicate-selection").addEventListener("click", duplicateSelection);
document.addEventListener("keydown", event => {
  if (workspace.hidden || drag || drawingRoad || event.isComposing || event.altKey || event.shiftKey ||
      event.target.closest("dialog, input, textarea, select, [contenteditable]")) return;
  const key = event.key.toLowerCase();
  if (event.ctrlKey || event.metaKey) {
    if (key === "d" && selectionCount()) {
      event.preventDefault();
      if (!event.repeat) duplicateSelection();
    }
    return;
  }
  if (event.code === "Space" && !event.target.closest("button, summary, a")) {
    event.preventDefault();
    spaceHeld = true;
    syncModes();
  } else if (key === "v" || key === "h") {
    chooseMode(key === "h" ? "pan" : "select");
  }
});
function releaseSpace() {
  spaceHeld = false;
  syncModes();
}
window.addEventListener("blur", releaseSpace);
document.addEventListener("keyup", event => {
  if (event.code === "Space") releaseSpace();
});

svg.addEventListener("dblclick", event => {
  if (drawingRoad || placement || handMode || selectionCount() !== 1) return;
  const item = selectedItem();
  if (!item) return;
  const targetId = event.target.dataset.item ?? event.target.dataset.expresswayOwner;
  if (targetId !== item.id) {
    // Pointer capture can deliver the click to the SVG root instead of the label.
    if (event.target !== svg) return;
    const { x, y } = pointerPosition(event);
    const box = elements[item.id]?.box;
    if (!box || x < box.x1 || x > box.x2 || y < box.y1 || y > box.y2) return;
  }
  const fields = { text: controls.place, label: controls.singleText, textbox: controls.boxText,
    roadname: controls.badgeName, expressway: controls.badgeName, distance: controls.distance, route: controls.number };
  const badgeFields = { name: controls.badgeName, code: controls.badgeCode, subtitle: controls.badgeSubtitle };
  const field = item.kind === "expressway" && selectedBadgePart ? badgeFields[selectedBadgePart] : fields[item.kind];
  if (!field) return;
  workspace.classList.remove("hide-inspector");
  byId("toggle-inspector").setAttribute("aria-expanded", "true");
  showSelectionPanel();
  field.focus({ preventScroll: true });
  field.select();
  field.scrollIntoView({ block: "nearest" });
});

function copySelection(cut) {
  const key = layoutKey(state.id, state.junction);
  const preset = templateFor(state.id, state.junction);
  const template = currentTemplate();
  const sources = bridgeSources(template);
  const items = currentItems().filter(item => selectedIds.has(item.id) && !item.hidden).map(item => {
    const span = linkedBridgeSpan(item, sources);
    return span === undefined ? item : { ...item, bridgeLength: bridgeBaseLength(item, span) };
  });
  const indices = [...selectedArrows].filter(index => !template.hiddenArrows[index]).sort((a, b) => a - b);
  const arrows = indices.map(index => ({
    road: index < preset.arrows.length ? { kind: "preset", source: { template: state.id, junction: state.junction, index } }
      : state.addedArrows[key][index - preset.arrows.length],
    settings: arrowSettings(index),
    sourceKey: template.arrowSpecs[index].key,
    length: state.arrowLengths[key]?.[template.arrowSpecs[index].key],
  }));
  const boxes = [...items.map(item => elements[item.id].box), ...indices.map(index => arrowFigureBounds(template, index))];
  if (!boxes.length) return;
  const bounds = pointBounds(boxes.flatMap(({ x1, y1, x2, y2 }) => [[x1, y1], [x2, y2]]));
  clipboard = { ...structuredClone({ items, arrows, bounds }), nextOffset: cut ? 0 : 55 };
  if (cut) {
    history.group = null;
    deleteSelection({ wholeBadge: true });
  }
  byId("clipboard-status").textContent = `${boxes.length}項目を${cut ? "切り取り" : "コピー"}ました。`;
}

function pasteSelection() {
  const template = currentTemplate();
  const key = layoutKey(state.id, state.junction);
  const { items, arrows, bounds, nextOffset } = clipboard;
  const offset = (min, max, extent) => {
    const low = -min, high = extent - max;
    return low <= high ? Math.max(low, Math.min(high, nextOffset)) : (low + high) / 2;
  };
  const x = offset(bounds.x1, bounds.x2, template.width), y = offset(bounds.y1, bounds.y2, template.height);
  const destination = currentItems();
  clearSelection();
  const pastedArrows = new Map();
  if (arrows.length) {
    const added = state.addedArrows[key] ??= [];
    const transforms = state.arrowTransforms[key] ??= {};
    arrows.forEach(({ road, settings, length, sourceKey }, i) => {
      const index = template.arrows.length + i;
      const spec = customArrow(added.length, road);
      added.push(road);
      transforms[index] = { ...settings, dx: (settings.dx ?? 0) + x, dy: (settings.dy ?? 0) + y, hidden: false };
      if (Number.isFinite(length)) (state.arrowLengths[key] ??= {})[spec.key] = length;
      selectedArrows.add(index);
      pastedArrows.set(sourceKey, spec.key);
    });
  }
  for (const item of items) {
    const { image, imageWidth, imageHeight } = item;
    const { id } = newItem(item.kind, destination, item.x, item.y, { image, imageWidth, imageHeight });
    const copy = { ...structuredClone(item), id, dx: item.dx + x, dy: item.dy + y };
    if (copy.bridgeRoad) {
      const road = pastedArrows.get(copy.bridgeRoad.key);
      if (road) copy.bridgeRoad = { layout: key, key: road };
      else if (copy.bridgeRoad.layout !== key) delete copy.bridgeRoad;
    }
    destination.push(copy);
    selectedIds.add(id);
  }
  clipboard.nextOffset += 55;
  state.selected = [...selectedIds].at(-1) ?? "";
  selectedArrow = [...selectedArrows].at(-1) ?? null;
  history.group = null;
  syncInspector();
  refresh();
  svg.focus({ preventScroll: true });
  byId("clipboard-status").textContent = `${items.length + arrows.length}項目を貼り付けました。`;
}

function handlesBoardClipboard(event) {
  const target = event.target;
  return !workspace.hidden && !drag && !drawingRoad &&
    !target.closest?.("dialog, input, textarea, select") && !target.isContentEditable;
}

for (const type of ["copy", "cut"]) {
  document.addEventListener(type, event => {
    if (!handlesBoardClipboard(event) || !selectionCount() || window.getSelection()?.isCollapsed === false) return;
    event.preventDefault();
    event.clipboardData?.setData("text/plain", "");
    copySelection(type === "cut");
  });
}

document.addEventListener("paste", event => {
  if (!handlesBoardClipboard(event)) return;
  const image = [...(event.clipboardData?.files ?? [])].find(file => file.type.startsWith("image/"));
  if (image) {
    event.preventDefault();
    void pasteBoardImage(image);
  } else if (clipboard) {
    event.preventDefault();
    pasteSelection();
  }
});

document.addEventListener("keydown", event => {
  if (event.target.closest?.("dialog")) return;
  if (byId("editor-workspace").hidden || event.key !== "Delete" || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || drawingRoad || drag) return;
  const target = event.target;
  if (target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName)) return;
  if (!selectionCount() && !selectedItem() && !Number.isInteger(selectedArrow)) return;
  event.preventDefault();
  deleteSelection();
});

for (const [field, property] of [["place", "place"], ["roman", "roman"], ["singleText", "place"], ["boxText", "place"], ["distance", "roman"], ["badgeName", "place"], ["badgeCode", "roman"], ["badgeSubtitle", "subtitle"]]) {
  controls[field].addEventListener("input", () => {
    const item = selectedItem();
    if (!item) return;
    item[property] = controls[field].value;
    refresh();
  });
}

for (const { input, key } of textBoxFields) {
  input.addEventListener("change", () => {
    const item = selectedItem();
    const editor = textBoxEditor(item);
    if (!editor) return;
    const value = input.valueAsNumber;
    if (Number.isFinite(value) && value >= Number(input.min)) {
      textBoxEditor(item, true).style[key] = value / editor.scale;
      history.group = null;
      refresh();
    } else syncTextBoxStyle(editor);
  });
}

textBoxFillMode.addEventListener("change", () => {
  if (!["board", "custom", "transparent"].includes(textBoxFillMode.value)) return;
  const editor = textBoxEditor(selectedItem(), true);
  if (!editor) return;
  editor.style.boxFillMode = textBoxFillMode.value;
  if (editor.style.boxFillMode === "custom") editor.style.boxFillColor ??= editor.background;
  history.group = null;
  refresh();
});

byId("text-box-auto-fit").addEventListener("change", event => {
  const item = selectedItem();
  if (item?.kind !== "textbox") return;
  item.boxAutoFit = event.target.checked;
  refresh();
});

for (const { input, key } of textBoxColors) {
  const update = () => {
    const item = selectedItem();
    const editor = textBoxEditor(item);
    if (!editor || input.disabled || input.value === editor.style[key]) return;
    textBoxEditor(item, true).style[key] = input.value;
    refresh();
  };
  input.addEventListener("input", update);
  input.addEventListener("change", () => {
    history.group = null;
    history.lastGroup = null;
    update();
  });
}

function changeItemTextColor() {
  const item = selectedItem();
  const editor = itemTextColorEditor(item, true);
  if (!editor || !/^#[0-9a-f]{6}$/i.test(itemTextColorInput.value) ||
      editor.style[editor.key] === itemTextColorInput.value) return;
  editor.style[editor.key] = itemTextColorInput.value;
  resetItemTextColor.disabled = false;
  refresh();
}
itemTextColorInput.addEventListener("input", changeItemTextColor);
itemTextColorInput.addEventListener("change", () => {
  changeItemTextColor();
  history.group = history.lastGroup = null;
});
resetItemTextColor.addEventListener("click", () => {
  const item = selectedItem();
  const editor = itemTextColorEditor(item);
  if (!editor || editor.style[editor.key] == null) return;
  delete editor.style[editor.key];
  history.group = history.lastGroup = null;
  syncItemTextColor(item);
  refresh();
});

byId("expressway-part").addEventListener("change", event => {
  const item = selectedItem();
  if (item?.kind !== "expressway") return;
  const key = event.target.value;
  selectedBadgePart = Object.hasOwn(expresswayPanel.parts, key) ? key : "";
  syncInspector();
  render();
});

byId("restore-expressway-part").addEventListener("click", () => {
  const item = selectedItem();
  const part = item?.badgeParts?.[selectedBadgePart];
  if (item?.kind !== "expressway" || !part?.hidden) return;
  delete part.hidden;
  history.group = null;
  syncInspector();
  refresh();
  byId("expressway-part").focus({ preventScroll: true });
});

for (const [id, key] of badgeDimensions) {
  byId(id).addEventListener("change", event => {
    const item = selectedItem();
    const value = event.target.valueAsNumber;
    if (item?.kind !== "expressway") return;
    if (value >= 1 && Number.isFinite(value)) {
      item[key] = value / figureSizeScale(item);
      history.group = null;
      refresh();
    } else syncExpressway(item, elements[item.id]);
  });
}

for (const axis of ["x", "y"]) {
  byId(`expressway-${axis}`).addEventListener("change", event => {
    const item = selectedItem();
    const value = event.target.valueAsNumber;
    if (!selectedBadgeStyle(item)) return;
    if (!Number.isFinite(value)) { syncExpressway(item, elements[item.id]); return; }
    const part = badgePartStyle(item, selectedBadgePart), profile = expresswayPanel.parts[selectedBadgePart];
    const delta = value - (part[axis] ?? profile[axis]) * figureSizeScale(item);
    history.group = null;
    nudgeBadgePart(item, selectedBadgePart, axis === "x" ? delta : 0, axis === "y" ? delta : 0);
  });
}

controls.route.addEventListener("change", () => {
  const item = selectedItem();
  if (item?.kind !== "route") return;
  item.route = controls.route.value;
  item.number = normalizeNumber(item.number, item.route);
  if (item.autoSize) item.size = item.number.length === 1 ? 120 : 100;
  controls.number.value = item.number;
  syncItemSize(item);
  refresh();
});

for (const [id, property] of [["route-border", "routeBorder"], ["route-drawing", "routeDrawing"]]) {
  byId(id).addEventListener("change", event => {
    const item = selectedItem();
    if (item?.kind !== "route") return;
    item[property] = event.target.value;
    syncInspector();
    refresh();
  });
}

function updateNumber() {
  const item = selectedItem();
  if (item?.kind !== "route") return;
  const input = controls.number;
  const position = input.selectionStart;
  const raw = input.value;
  item.number = normalizeNumber(raw, item.route);
  if (item.autoSize) {
    item.size = item.number.length === 1 ? 120 : 100;
    syncItemSize(item);
  }
  if (raw !== item.number) {
    input.value = item.number;
    const caret = normalizeNumber(raw.slice(0, position), item.route).length;
    input.setSelectionRange(caret, caret);
  }
  refresh();
}

controls.number.addEventListener("input", event => {
  if (!event.isComposing) updateNumber();
});
controls.number.addEventListener("compositionend", updateNumber);
controls.routeScale.addEventListener("input", () => {
  const item = selectedItem();
  const value = controls.routeScale.valueAsNumber;
  if (item?.kind !== "route" || !Number.isFinite(value)) return;
  const scale = Math.max(minFigureScale, value / 100);
  if (scale === 1) delete item.figureScale;
  else item.figureScale = scale;
  refresh();
});
controls.routeScale.addEventListener("blur", () => {
  const item = selectedItem();
  if (item?.kind === "route") controls.routeScale.value = roundTenth((item.figureScale ?? 1) * 100);
});
controls.size.addEventListener("input", () => {
  const item = selectedItem();
  const value = controls.size.valueAsNumber;
  if (!item || !Number.isFinite(value)) return;
  if (selectedBadgePart) {
    const part = selectedBadgeStyle(item, true);
    if (!part) return;
    part.size = Math.max(5, value);
    nudgeBadgePart(item, selectedBadgePart, 0, 0, true);
    return;
  }
  const factor = itemSizeFieldScale(item);
  item.size = normalizeSize(item.kind, factor === 1 ? Math.round(value) : value / factor);
  if (item.kind === "route") item.autoSize = false;
  if (item.kind === "text") syncTextLineGap(item);
  if (item.kind === "roadname") syncRoadNameMargin(item);
  refresh();
});
controls.addressKanjiWeight.addEventListener("input", () => {
  const item = selectedItem();
  if (!item || !controls.addressKanjiWeight.valueAsNumber) return;
  item.addressKanjiWeight = controls.addressKanjiWeight.valueAsNumber;
  byId("address-kanji-weight-value").value = `${item.addressKanjiWeight}%`;
  refresh();
});
controls.textWeight.addEventListener("input", () => {
  const item = selectedItem();
  if (!item || !controls.textWeight.valueAsNumber) return;
  item.textWeight = controls.textWeight.valueAsNumber;
  byId("text-weight-value").value = `${item.textWeight}%`;
  refresh();
});
controls.size.addEventListener("blur", () => {
  const item = selectedItem();
  if (item) syncItemSize(item);
});
controls.spacing.addEventListener("input", () => {
  const item = selectedItem();
  const value = controls.spacing.valueAsNumber;
  const spacing = Number.isFinite(value) ? Math.max(-100, Math.min(400, value)) : null;
  if (hasJapaneseSpacing(item?.kind)) item.spacing = spacing;
  else if (selectedBadgePart === "name" && selectedBadgeStyle(item)) {
    const part = selectedBadgeStyle(item, true);
    if (spacing === null) delete part.spacing;
    else part.spacing = spacing;
  } else return;
  refresh();
});
controls.spacing.addEventListener("blur", () => {
  const item = selectedItem();
  if (hasJapaneseSpacing(item?.kind)) controls.spacing.value = item.spacing ?? "";
  else if (selectedBadgePart === "name" && selectedBadgeStyle(item)) {
    controls.spacing.value = selectedBadgeStyle(item).spacing ?? item.spacing ?? "";
  }
});
controls.lineGap.addEventListener("input", () => {
  const item = selectedItem();
  if (item?.kind !== "text") return;
  const value = controls.lineGap.valueAsNumber;
  if (Number.isFinite(value)) item.lineGap = value / figureSizeScale(item);
  else delete item.lineGap;
  refresh();
});
controls.lineGap.addEventListener("blur", () => {
  const item = selectedItem();
  if (item?.kind === "text") syncTextLineGap(item);
});
for (const [input, key] of [[controls.japaneseWidth, "japaneseWidthScale"], [controls.romanWidth, "romanWidthScale"]]) {
  const isRoman = input === controls.romanWidth;
  input.addEventListener("input", () => {
    const item = selectedItem();
    if (item?.kind !== "text") return;
    const requested = input.valueAsNumber;
    if (!Number.isFinite(requested) || (!isRoman && requested === 100)) delete item[key];
    else item[key] = normalizeTextWidth(requested);
    refresh();
  });
  input.addEventListener("blur", () => {
    const item = selectedItem();
    if (item?.kind === "text") input.value = item[key] ?? (isRoman ? "" : 100);
  });
}
for (const [input, key] of [[controls.textWidth, "widthScale"], [controls.textHeight, "heightScale"]]) {
  const selectedTextStyle = (item, writable = false) => selectedBadgePart
    ? selectedBadgeStyle(item, writable)
    : key === "widthScale" && hasTextWidth(item?.kind) ? item : null;
  input.addEventListener("input", () => {
    const value = input.valueAsNumber;
    if (!Number.isFinite(value)) return;
    const style = selectedTextStyle(selectedItem(), true);
    if (!style) return;
    style[key] = normalizeTextWidth(value);
    refresh();
  });
  input.addEventListener("blur", () => {
    const style = selectedTextStyle(selectedItem());
    if (style) input.value = style[key] ?? 100;
  });
}

byId("match-text-width").addEventListener("click", () => {
  const item = selectedItem();
  if (!item) return;
  if (selectedBadgePart) {
    const part = selectedBadgeStyle(item, true);
    if (!part) return;
    part.widthScale = part.heightScale ?? 100;
  } else if (item.kind === "textbox") {
    const { textBox, lines } = itemGeometry({ ...item, boxWidth: 1, boxAutoFit: true });
    if (!lines.length) return;
    item.boxWidth = (textBox.bounds.x2 - textBox.bounds.x1) / (item.size / 100);
  } else {
    if (!hasTextWidth(item.kind)) return;
    item.widthScale = 100;
    if (item.drawingTextPreset) item.naturalTextWidth = true;
    if (item.kind === "text") {
      delete item.japaneseWidthScale;
      delete item.romanWidthScale;
    }
  }
  history.group = null;
  syncInspector();
  refresh();
});

function move(item, dx, dy, updateFields = true) {
  Object.assign(item, constrain(elements[item.id].bounds, currentTemplate().height, dx, dy, currentTemplate().width));
  if (drag?.item === item && drag.snapTargets) {
    const bounds = elements[item.id].bounds;
    const moved = { x1: bounds.x1 + item.dx, x2: bounds.x2 + item.dx, y1: bounds.y1 + item.dy, y2: bounds.y2 + item.dy };
    drag.guides = alignmentGuides(moved, drag.snapTargets);
  }
  if (updateFields) syncPosition();
  refresh();
}

for (const key of ["dx", "dy"]) {
  controls[key].addEventListener("input", () => {
    const item = selectedItem();
    const value = controls[key].valueAsNumber;
    if (!item || !Number.isFinite(value)) return;
    const position = { dx: item.dx, dy: item.dy, [key]: value };
    move(item, position.dx, position.dy, false);
  });
  controls[key].addEventListener("change", syncPosition);
  controls[key].addEventListener("blur", syncPosition);
}
controls.reset.addEventListener("click", () => {
  const item = selectedItem();
  if (item) {
    Object.assign(item, originalOffset(item));
    syncPosition();
    refresh();
  }
});
controls.resetLayout.addEventListener("click", () => {
  for (const item of currentItems()) Object.assign(item, originalOffset(item));
  const key = layoutKey(state.id, state.junction);
  const template = activeArrowLayout();
  const visibility = Object.entries(state.arrowTransforms[key] ?? {}).flatMap(([index, settings]) => {
    if (template.arrowSpecs[index]?.label && settings.hidden) return [[index, { hidden: true }]];
    return settings.layerHidden ? [[index, { layerHidden: true }]] : [];
  });
  delete state.arrowLengths[key];
  delete state.arrowTransforms[key];
  if (visibility.length) state.arrowTransforms[key] = Object.fromEntries(visibility);
  syncPosition();
  refresh();
});

function pointerPosition(event) {
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
}

function endDrag(cancel = false) {
  const hadGuides = Boolean(drag?.guides?.length);
  const hadMarquee = Boolean(drag?.marquee && drag.box);
  if (drag?.sketch) {
    const pointer = drag.pointer;
    drag = null;
    if (svg.hasPointerCapture?.(pointer)) svg.releasePointerCapture(pointer);
    if (drawingRoad) renderRoadDraft();
    return;
  }
  if (drag?.placement) {
    const { pointer, placement } = drag;
    drag = null;
    placement.guide?.remove();
    if (svg.hasPointerCapture?.(pointer)) svg.releasePointerCapture(pointer);
    return;
  }
  if (drag) drag.guides = [];
  if (drag?.marquee) drag.box = null;
  if (cancel && drag?.initialState) {
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, drag.initialState);
    syncBoard();
    render();
  } else if (drag) {
    persist();
    recordHistory();
  }
  drag = null;
  if (hadGuides || hadMarquee) render();
  controls.stage.classList.remove("dragging");
  controls.stage.classList.remove("selecting");
  history.group = null;
  history.lastGroup = null;
}

function alignmentGuides(box, targets) {
  const guides = [];
  const values = (min, max) => [min, (min + max) / 2, max];
  for (const target of targets) {
    for (const x of values(box.x1, box.x2)) {
      if (values(target.x1, target.x2).some(value => Math.abs(value - x) < 0.11)) {
        guides.push({ x1: x, y1: Math.min(box.y1, target.y1), x2: x, y2: Math.max(box.y2, target.y2) });
      }
    }
    for (const y of values(box.y1, box.y2)) {
      if (values(target.y1, target.y2).some(value => Math.abs(value - y) < 0.11)) {
        guides.push({ x1: Math.min(box.x1, target.x1), y1: y, x2: Math.max(box.x2, target.x2), y2: y });
      }
    }
  }
  return guides;
}

function dragDelta(dx, dy, constrained) {
  if (!constrained || (!dx && !dy)) return [dx, dy];
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
  const ux = Math.cos(angle), uy = Math.sin(angle);
  const distance = dx * ux + dy * uy;
  return [distance * ux, distance * uy];
}

function snapTolerance() {
  const matrix = svg.getScreenCTM();
  return Math.min(100, 8 / (Math.hypot(matrix.a, matrix.b) || 1));
}

function pointBounds(points) {
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
  return { x1: Math.min(...xs), x2: Math.max(...xs), y1: Math.min(...ys), y2: Math.max(...ys) };
}

function rotatedCorners(points, angle) {
  const local = angle ? points.map(point => rotateVector(point, -angle)) : points;
  const corners = boxAnchors(pointBounds(local)).slice(0, 4);
  return angle ? corners.map(point => rotateVector(point, angle)) : corners;
}

const boxCenter = ({ x1, x2, y1, y2 }) => [(x1 + x2) / 2, (y1 + y2) / 2];
const arrowFigureBounds = (template, index) =>
  pointBounds(template.arrowSpecs[index].arrowDrawing?.points ?? template.arrows[index]);

function selectionBounds(template) {
  const boxes = [...selectedIds].map(id => elements[id].box)
    .concat([...selectedArrows].map(index => arrowFigureBounds(template, index)));
  return pointBounds(boxes.flatMap(({ x1, y1, x2, y2 }) => [[x1, y1], [x2, y2]]));
}

function arrowDragTargets(template, excludeArrows, excludeItems = []) {
  const frame = currentFrame();
  const inner = frame.inset + (frame.strokeWidth ?? 0) / 2;
  const figures = currentItems().filter(item => !item.hidden && !excludeItems.includes(item.id)).map(item => elements[item.id]);
  const roadEnds = figures.flatMap(figure => figure.endShape?.ends ?? []);
  const boxes = [{ x1: inner, y1: inner, x2: template.width - inner, y2: template.height - inner },
    ...figures.map(figure => figure.box)];
  const boxPoints = [...roadEnds, ...boxes.flatMap(boxAnchors)];
  const targets = template.arrows.flatMap((points, index) => template.hiddenArrows[index] || excludeArrows.includes(index)
    ? [] : [arrowAnchors(points, template.arrowSpecs[index], arrowFigureBounds(template, index))]);
  return {
    anchors: [...targets.flatMap(target => target.anchors), ...boxPoints],
    ends: [...targets.flatMap(target => target.ends), ...boxPoints],
  };
}

function snapArrowDrag(delta, event) {
  const length = Math.hypot(...delta);
  if (!length || event.ctrlKey || event.metaKey) return { delta, matches: [] };
  const direction = event.shiftKey ? delta.map(value => value / length) : undefined;
  return snapArrow(drag.sources, drag.targets, delta, snapTolerance(), direction);
}

function snapMovement(box, dx, dy, event) {
  drag.snapTargets = null;
  drag.guides = [];
  if (event.ctrlKey || event.metaKey) return [dx, dy];
  const matrix = svg.getScreenCTM();
  const tolerance = Math.min(100, 8 / Math.max(0.0001, Math.hypot(matrix.a, matrix.b)));
  const corners = b => [[b.x1, b.y1], [b.x2, b.y1], [b.x1, b.y2], [b.x2, b.y2]];
  const targets = currentItems().filter(item => item.id !== drag.item.id && !item.hidden)
    .map(item => elements[item.id].box);
  const template = currentTemplate();
  const frame = currentFrame();
  const inner = frame.inset + (frame.strokeWidth ?? 0) / 2;
  targets.push({ x1: inner, y1: inner, x2: template.width - inner, y2: template.height - inner });
  const shifted = { x1: box.x1 + dx, x2: box.x2 + dx, y1: box.y1 + dy, y2: box.y2 + dy };
  const source = corners(shifted);
  let vertex;
  for (const target of targets) for (const [tx, ty] of corners(target)) for (const [sx, sy] of source) {
    const cx = tx - sx, cy = ty - sy, distance = Math.hypot(cx, cy);
    if (distance <= tolerance && (!vertex || distance < vertex.distance)) vertex = { cx, cy, distance };
  }
  const xs = [shifted.x1, (shifted.x1 + shifted.x2) / 2, shifted.x2];
  const ys = [shifted.y1, (shifted.y1 + shifted.y2) / 2, shifted.y2];
  let bestX = tolerance + 1, bestY = tolerance + 1, adjustX = 0, adjustY = 0;
  for (const target of targets) {
    for (const a of xs) for (const b of [target.x1, (target.x1 + target.x2) / 2, target.x2]) {
      if (Math.abs(b - a) < bestX) { bestX = Math.abs(b - a); adjustX = b - a; }
    }
    for (const a of ys) for (const b of [target.y1, (target.y1 + target.y2) / 2, target.y2]) {
      if (Math.abs(b - a) < bestY) { bestY = Math.abs(b - a); adjustY = b - a; }
    }
  }
  const cx = vertex?.cx ?? (bestX <= tolerance ? adjustX : 0);
  const cy = vertex?.cy ?? (bestY <= tolerance ? adjustY : 0);
  if (vertex || bestX <= tolerance || bestY <= tolerance) drag.snapTargets = targets;
  if (!event.shiftKey) return [dx + cx, dy + cy];
  const length = Math.hypot(dx, dy);
  if (!length) return [dx, dy];
  const ux = dx / length, uy = dy / length;
  const candidates = vertex ? [cx * ux + cy * uy]
    : [Math.abs(ux) > 0.001 && bestX <= tolerance ? cx / ux : Infinity,
      Math.abs(uy) > 0.001 && bestY <= tolerance ? cy / uy : Infinity];
  const correction = candidates.filter(Number.isFinite).sort((a, b) => Math.abs(a) - Math.abs(b))[0] ?? 0;
  return Math.abs(correction) <= tolerance ? [dx + correction * ux, dy + correction * uy] : [dx, dy];
}

function routeSnapLines() {
  const template = currentTemplate();
  const base = activeArrowLayout();
  const lines = template.arrowSpecs.flatMap((spec, index) => {
    if (template.hiddenArrows[index]) return [];
    const settings = arrowSettings(index);
    if (spec.bendPoint) return [roadCenterline(spec, 0, 0)];
    const [cx, cy] = boxCenter(pointBounds(base.arrows[index]));
    const angle = arrowRotation(spec, settings), scale = arrowScale(settings);
    const { tail, head } = spec.endAdjustments;
    const points = spec.ringCenter ? Array.from({ length: 73 }, (_, i) => {
      const a = i * Math.PI / 36;
      const r = roundaboutDefaults.radius - arrowRoadWidth(settings, spec) / 2;
      return [spec.ringCenter[0] + r * Math.cos(a), spec.ringCenter[1] + r * Math.sin(a)];
    }) : roadCenterline(base.arrowSpecs[index], tail, head);
    if (points.length < 2) return [];
    return [points.map(([x, y]) => {
      const [rx, ry] = rotateVector([(x - cx) * scale, (y - cy) * scale], angle);
      return [cx + (settings.dx ?? 0) + rx, cy + (settings.dy ?? 0) + ry];
    })];
  });
  return lines.concat(currentItems().filter(item => item.kind === "bridge" && !item.hidden)
    .map(item => elements[item.id].endShape.ends));
}

function snapRouteToRoad(box, dx, dy, event) {
  if (!drag.roadLines || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  const [cx, cy] = boxCenter(box);
  const center = [cx + dx, cy + dy];
  const tolerance = snapTolerance();
  let nearest;
  for (const placed of drag.roadLines) {
    for (let i = 1; i < placed.length; i++) {
      const [a, b] = [placed[i - 1], placed[i]];
      const vx = b[0] - a[0], vy = b[1] - a[1];
      const ratio = Math.max(0, Math.min(1, ((center[0] - a[0]) * vx + (center[1] - a[1]) * vy) / (vx * vx + vy * vy || 1)));
      const point = [a[0] + ratio * vx, a[1] + ratio * vy];
      const distance = Math.hypot(center[0] - point[0], center[1] - point[1]);
      if (distance <= tolerance && (!nearest || distance < nearest.distance)) nearest = { point, distance, a, b };
    }
  }
  if (!nearest) return null;
  drag.snapTargets = null;
  const { a, b } = nearest;
  drag.guides = [{ x1: a[0], y1: a[1], x2: b[0], y2: b[1] }];
  return [dx + nearest.point[0] - center[0], dy + nearest.point[1] - center[1]];
}

function beginGroupDrag(event, initialState) {
  if (selectionCount() < 2) return false;
  const template = currentTemplate();
  const members = currentItems().filter(item => selectedIds.has(item.id))
    .map(item => ({ item, dx: item.dx, dy: item.dy, box: { ...elements[item.id].box } }));
  for (const index of selectedArrows) {
    const settings = arrowSettings(index);
    members.push({ index, dx: settings.dx ?? 0, dy: settings.dy ?? 0, box: arrowFigureBounds(template, index) });
  }
  const anchors = boxAnchors(selectionBounds(template));
  drag = { group: members, pointer: event.pointerId, start: pointerPosition(event), initialState,
    sources: { anchors, ends: anchors.slice(0, 4) },
    targets: arrowDragTargets(template, [...selectedArrows], [...selectedIds]) };
  history.group = "group-drag";
  svg.setPointerCapture(event.pointerId);
  controls.stage.classList.add("dragging");
  return true;
}

function moveGroup(members, dx, dy, matches) {
  const template = currentTemplate();
  const bounds = members.map(({ item, box }) => item
    ? [[-box.x1, template.width - box.x2], [-box.y1, template.height - box.y2]]
    : arrowMoveRange(box, template));
  const lowX = Math.max(...bounds.map(([x]) => x[0]));
  const highX = Math.min(...bounds.map(([x]) => x[1]));
  const lowY = Math.max(...bounds.map(([, y]) => y[0]));
  const highY = Math.min(...bounds.map(([, y]) => y[1]));
  const x = Math.round(Math.max(lowX, Math.min(highX, dx)) * 10) / 10;
  const y = Math.round(Math.max(lowY, Math.min(highY, dy)) * 10) / 10;
  if (matches) drag.guides = arrowSnapGuides(matches, x, y);
  const key = layoutKey(state.id, state.junction);
  for (const member of members) {
    if (member.item) Object.assign(member.item, { dx: member.dx + x, dy: member.dy + y });
    else {
      const entries = state.arrowTransforms[key] ??= {};
      Object.assign(entries[member.index] ??= {}, { dx: member.dx + x, dy: member.dy + y });
    }
  }
  refresh();
}

function arrowMoveRange({ x1, x2, y1, y2 }, { width, height }) {
  const range = (start, end, extent) => start >= 0 && end <= extent
    ? [-start, extent - end]
    : [1 - end, extent - start - 1];
  return [range(x1, x2, width), range(y1, y2, height)];
}

function startArrowEndDrag(index, end, event, initialState) {
  if (selectedArrow !== index || selectionCount() !== 1) {
    selectArrow(index);
    initialState.selected = state.selected;
  }
  const template = currentTemplate();
  const spec = template.arrowSpecs[index], points = template.arrows[index];
  const settings = arrowSettings(index);
  const isTail = end === "tail";
  const angle = arrowRotation(spec, settings);
  const axis = rotateVector(spec[end], angle);
  const { head, tail } = arrowEnds(points, spec);
  const point = isTail ? tail : head, fixed = isTail ? head : tail;
  drag = {
    arrowEnd: { index, end, spec, point, fixed, axis, angle, pivot: template.arrowPivots[index],
      dx: settings.dx ?? 0, dy: settings.dy ?? 0, scale: arrowScale(settings),
      length: spec.endAdjustments[end], minLength: spec.endAdjustments[`${end}Min`] },
    start: pointerPosition(event), pointer: event.pointerId, initialState,
    sources: { ends: [point], anchors: [point] }, targets: arrowDragTargets(template, [index]),
  };
  history.group = `arrow-${end}:${index}`;
  svg.setPointerCapture(event.pointerId);
  controls.stage.classList.add("dragging");
}

function moveArrowEnd(delta, event) {
  const { index, end, spec, point, fixed, axis: [ux, uy], angle, pivot, dx, dy, length, minLength, scale } = drag.arrowEnd;
  const key = layoutKey(state.id, state.junction);
  if (!delta[0] && !delta[1]) {
    if (!drag.moved) return;
    for (const name of ["arrowLengths", "arrowTransforms"]) {
      const original = drag.initialState[name][key];
      if (original) state[name][key] = structuredClone(original);
      else delete state[name][key];
    }
    drag.moved = false;
    drag.guides = [];
    refresh();
    return;
  }
  drag.moved = true;
  const { delta: correction, matches } = event.ctrlKey || event.metaKey ? { delta, matches: [] }
    : snapArrow(drag.sources, drag.targets, delta, snapTolerance());
  const span = point.map((value, i) => value - fixed[i]);
  const target = span.map((value, i) => value + correction[i]);
  const distance = Math.hypot(...target);
  const parallel = span[0] * ux + span[1] * uy;
  const normal = span[0] * uy - span[1] * ux;
  // An end extends along its own axis before the figure turns about the opposite end.
  const projected = spec.circular ? target[0] * ux + target[1] * uy : parallel;
  const along = (projected < 0 ? -1 : 1) * Math.sqrt(Math.max(0, distance * distance - normal * normal));
  const newLength = Math.max(minLength, length + (along - parallel) / scale);
  const travel = (newLength - length) * scale;
  const stretched = [span[0] + ux * travel, span[1] + uy * travel];
  const desiredAngle = distance < 0.01 ? angle : angle + vectorAngle(target) - vectorAngle(stretched);
  const nextAngle = rotationAngle(event.shiftKey ? snapRotation(desiredAngle) : desiredAngle);
  const turn = nextAngle - angle;
  const [px, py] = rotateVector([pivot.x - fixed[0], pivot.y - fixed[1]], turn);
  const [ex, ey] = rotateVector(stretched, turn);
  drag.guides = arrowSnapGuides(matches, ex - span[0], ey - span[1]);
  const changes = { angle: nextAngle - (spec.baseAngle ?? 0), dx: dx + fixed[0] + px - pivot.x, dy: dy + fixed[1] + py - pivot.y };
  if (end === "tail") changes.tail = newLength;
  else (state.arrowLengths[key] ??= {})[spec.key] = newLength;
  updateArrow(index, changes);
}

function startFigureEnd(side, event, initialState) {
  const item = selectedItem();
  const { ends, minLength, scale, lengthKey, defaultAngle } = elements[item.id].endShape;
  const point = ends[side], fixed = ends[1 - side];
  const fixedLength = item.kind === "bridge" ? linkedBridgeSpan(item, bridgeSources(currentTemplate())) : undefined;
  drag = { figureEnd: { item, side, point, fixed, minLength, scale, lengthKey, defaultAngle, fixedLength, base: { ...item } },
    start: pointerPosition(event), pointer: event.pointerId, initialState,
    sources: { ends: [point], anchors: [point] }, targets: arrowDragTargets(currentTemplate(), [], [item.id]) };
  history.group = `figure-end:${item.id}`;
  svg.setPointerCapture(event.pointerId);
  controls.stage.classList.add("dragging");
}

function moveFigureEnd(delta, event) {
  const { item, side, point, fixed, minLength, scale, lengthKey, defaultAngle, fixedLength, base } = drag.figureEnd;
  const setShape = ({ roadAngle, [lengthKey]: length, dx, dy }) => {
    Object.assign(item, { dx, dy });
    if (roadAngle !== undefined && roadAngle !== defaultAngle) item.roadAngle = roadAngle;
    else delete item.roadAngle;
    if (length !== undefined) item[lengthKey] = length;
    else delete item[lengthKey];
    syncPosition();
    refresh();
  };
  if (!delta[0] && !delta[1]) {
    if (drag.moved) {
      drag.moved = false;
      drag.guides = [];
      setShape(base);
    }
    return;
  }
  drag.moved = true;
  const { delta: corrected, matches } = event.ctrlKey || event.metaKey ? { delta, matches: [] }
    : snapArrow(drag.sources, drag.targets, delta, snapTolerance());
  const span = point.map((value, i) => value - fixed[i]);
  const target = span.map((value, i) => value + corrected[i]);
  const distance = Math.hypot(...target);
  const length = fixedLength ?? Math.max(minLength, distance);
  const flip = side === 0 ? 180 : 0;
  const rawAngle = distance < 0.01 ? (base.roadAngle ?? defaultAngle) : vectorAngle(target) - flip;
  const roadAngle = rotationAngle(event.shiftKey ? snapRotation(rawAngle) : rawAngle);
  const [x, y] = rotateVector([length, 0], roadAngle + flip);
  drag.guides = arrowSnapGuides(matches, x - span[0], y - span[1]);
  setShape({
    roadAngle, [lengthKey]: fixedLength !== undefined || Math.abs(length - Math.hypot(...span)) < 0.00001
      ? base[lengthKey] : length / scale,
    dx: base.dx + (x - span[0]) / 2, dy: base.dy + (y - span[1]) / 2,
  });
}

function badgePartOffset(box, panel, [dx, dy]) {
  const limit = (value, min, max) => min <= max ? Math.max(min, Math.min(max, value)) : (min + max) / 2;
  return [limit(dx, panel.x1 - box.x1, panel.x2 - box.x2), limit(dy, panel.y1 - box.y1, panel.y2 - box.y2)];
}

function setBadgePartOffset(item, key, base, [dx, dy]) {
  const part = badgePartStyle(item, key, true);
  const profile = expresswayPanel.parts[key];
  const scale = figureSizeScale(item);
  part.x = (base.x ?? profile.x) + dx / scale;
  part.y = (base.y ?? profile.y) + dy / scale;
}

function nudgeBadgePart(item, key, dx, dy, measure = false) {
  const info = measure ? itemGeometry(item) : elements[item.id];
  const { interior, parts } = info.expresswayWorld;
  if (!parts[key]) return;
  const offset = badgePartOffset(parts[key], interior, [dx, dy]);
  if (offset.some(Boolean)) setBadgePartOffset(item, key, badgePartStyle(item, key), offset);
  refresh();
}

function startBadgeEdit(item, key, corner, event, initialState, widthHandle) {
  const geometry = elements[item.id];
  const { interior, parts } = geometry.expresswayWorld;
  const box = key ? parts[key] : geometry.box;
  const corners = boxAnchors(box);
  drag = {
    pointer: event.pointerId, initialState, start: pointerPosition(event),
    badgeEdit: { item, key, box, interior, widthHandle, base: key ? { ...badgePartStyle(item, key) } : { ...item },
      anchor: corner === null ? null : corners[3 - corner], handle: corners[corner],
      targets: [...boxAnchors(interior), ...Object.entries(parts).filter(([id]) => id !== key).flatMap(([, bounds]) => boxAnchors(bounds))] },
  };
  history.group = `expressway:${item.id}:${key || "panel"}`;
  svg.setPointerCapture(event.pointerId);
  controls.stage.classList.add("dragging");
}

function moveBadgeEdit(dx, dy, event) {
  const { item, key, box, interior, widthHandle, base, anchor, handle, targets } = drag.badgeEdit;
  if (!dx && !dy) {
    if (!drag.moved) return;
    const original = drag.initialState.layouts[layoutKey(state.id, state.junction)].find(({ id }) => id === item.id);
    for (const property of ["badgeWidth", "badgeHeight", "badgeParts", "dx", "dy"]) {
      if (original[property] === undefined) delete item[property];
      else item[property] = structuredClone(original[property]);
    }
    drag.moved = false;
    drag.guides = [];
  } else if (widthHandle) {
    const sign = widthHandle === "right" ? 1 : -1;
    const width = box.x2 - box.x1;
    const widthScale = normalizeTextWidth((base.widthScale ?? 100) * (1 + sign * dx / Math.max(1, width)));
    const part = badgePartStyle(item, key, true);
    part.widthScale = widthScale;
    setBadgePartOffset(item, key, base, [0, 0]);
    const next = itemGeometry(item).expresswayWorld;
    const updated = next.parts[key];
    const shift = widthHandle === "right" ? box.x1 - updated.x1 : box.x2 - updated.x2;
    setBadgePartOffset(item, key, base, badgePartOffset(updated, next.interior, [shift, 0]));
    drag.moved = true;
  } else if (!anchor) {
    drag.moved = true;
    const input = dragDelta(dx, dy, event.shiftKey);
    const tolerance = snapTolerance();
    const bypass = event.ctrlKey || event.metaKey;
    const { delta, matches } = bypass ? { delta: input, matches: [] }
      : snapArrow({ anchors: boxAnchors(box), ends: [] }, { anchors: targets, ends: [] }, input, tolerance);
    const source = boxCenter(box), target = boxCenter(interior);
    if (!bypass) for (const coord of [0, 1]) {
      const centered = target[coord] - source[coord];
      if (Math.abs(centered - input[coord]) > tolerance) continue;
      delta[coord] = centered;
      matches.push({ source, target, coord });
    }
    const offset = badgePartOffset(box, interior, delta);
    setBadgePartOffset(item, key, base, offset);
    drag.guides = arrowSnapGuides(matches, ...offset);
  } else {
    drag.moved = true;
    const [vx, vy] = handle.map((value, i) => value - anchor[i]);
    const ratio = 1 + (dx * vx + dy * vy) / (vx * vx + vy * vy);
    const [cx, cy] = boxCenter(box);
    if (key) {
      const initialSize = base.size ?? 100;
      const size = Math.max(5, initialSize * ratio);
      const scale = size / initialSize;
      const left = anchor[0] + (box.x1 - anchor[0]) * scale, right = anchor[0] + (box.x2 - anchor[0]) * scale;
      const top = anchor[1] + (box.y1 - anchor[1]) * scale, bottom = anchor[1] + (box.y2 - anchor[1]) * scale;
      const [adjustX, adjustY] = badgePartOffset({ x1: left, x2: right, y1: top, y2: bottom }, interior, [0, 0]);
      setBadgePartOffset(item, key, base, [(left + right) / 2 - cx + adjustX, (top + bottom) / 2 - cy + adjustY]);
      badgePartStyle(item, key, true).size = size;
    } else {
      const [w, h] = [Math.max(1, event.shiftKey ? Math.abs(vx) * ratio : (vx + dx) * Math.sign(vx)),
        Math.max(1, event.shiftKey ? Math.abs(vy) * ratio : (vy + dy) * Math.sign(vy))];
      const scale = figureSizeScale(item);
      item.badgeWidth = w / scale;
      item.badgeHeight = h / scale;
      item.dx = base.dx + anchor[0] + Math.sign(vx) * w / 2 - cx;
      item.dy = base.dy + anchor[1] + Math.sign(vy) * h / 2 - cy;
    }
  }
  if (key && (widthHandle || anchor)) {
    controls.textWidth.value = badgePartStyle(item, key).widthScale ?? 100;
    syncItemSize(item);
  }
  syncPosition();
  refresh();
}

function startScaling(corner, event, initialState) {
  const template = currentTemplate();
  const { width, height, arrowPivots } = template;
  const multiple = selectionCount() > 1;
  const item = selectedItem();
  if (!multiple && item?.kind === "expressway") {
    startBadgeEdit(item, selectedBadgePart, corner, event, initialState);
    return;
  }
  const index = selectedArrow;
  const pivot = arrowPivots[index];
  const corners = multiple ? boxAnchors(selectionBounds(template))
    : item ? boxAnchors(elements[item.id].box) : pivot.corners;
  const anchor = corners[3 - corner];
  const vector = corners[corner].map((value, i) => value - anchor[i]);
  const settings = item ?? arrowSettings(index);
  const scaling = { item, index, pivot, anchor, vector, width, height, base: { ...settings } };
  if (multiple || item?.kind === "route") {
    const items = currentItems().filter(entry => selectedIds.has(entry.id)).map(entry => {
      const { box } = elements[entry.id];
      return { item: entry, dx: entry.dx, dy: entry.dy, scale: entry.figureScale ?? 1, box, center: boxCenter(box) };
    });
    const arrows = [...selectedArrows].map(index => ({
      index, pivot: arrowPivots[index], base: { ...arrowSettings(index) }, center: boxCenter(arrowFigureBounds(template, index)),
    }));
    scaling.group = {
      items, arrows, ratio: 1, requested: 1, centered: false,
      limits: groupScaleLimits(items, arrows, anchor, width, height),
      centeredLimits: multiple ? groupScaleLimits(items, arrows, null, width, height) : null,
    };
  }
  drag = { scaling,
    start: pointerPosition(event), initialState, pointer: event.pointerId };
  history.group = multiple ? "scale-selection" : `scale:${item?.id ?? index}`;
  svg.setPointerCapture(event.pointerId);
  controls.stage.classList.add("dragging");
}

function groupScaleLimits(items, arrows, anchor, width, height) {
  let min = Math.max(0, ...items.map(member => minFigureScale / member.scale), ...arrows.map(member => 25 / arrowSize(member.base.size)));
  let max = Infinity;
  for (const { box, center } of items) {
    const [x, y] = anchor ?? center;
    for (const [at, start, end, extent] of [[x, box.x1, box.x2, width], [y, box.y1, box.y2, height]]) {
      for (const edge of [start, end]) {
        const distance = edge - at;
        if (distance < 0) {
          min = Math.max(min, (extent - at) / distance);
          max = Math.min(max, -at / distance);
        } else if (distance > 0) {
          min = Math.max(min, -at / distance);
          max = Math.min(max, (extent - at) / distance);
        }
      }
    }
  }
  // A selection that already overlaps a board edge can still return to its initial size.
  return [Math.min(1, min), Math.max(1, max)];
}

function scaleSelection({ group, anchor }, requested, useCenters) {
  const centered = Boolean(useCenters && group.centeredLimits);
  const [min, max] = centered ? group.centeredLimits : group.limits;
  const ratio = Math.max(min, Math.min(max, requested));
  if (!Number.isFinite(ratio)) return;
  const changed = ratio !== group.ratio || (ratio !== 1 && centered !== group.centered);
  group.requested = requested;
  group.centered = centered;
  if (!changed) return;
  group.ratio = ratio;
  for (const { item, dx, dy, scale, center } of group.items) {
    const [x, y] = centered ? center : anchor;
    item.dx = dx + (item.x + dx - x) * (ratio - 1);
    item.dy = dy + (item.y + dy - y) * (ratio - 1);
    item.figureScale = Math.max(minFigureScale, scale * ratio);
    if (item.figureScale === 1) delete item.figureScale;
  }
  if (group.arrows.length) {
    const key = layoutKey(state.id, state.junction);
    if (ratio === 1) {
      const initial = drag.initialState.arrowTransforms[key];
      if (initial) state.arrowTransforms[key] = structuredClone(initial);
      else delete state.arrowTransforms[key];
    } else {
      const entries = state.arrowTransforms[key] ??= {};
      for (const { index, pivot, base, center } of group.arrows) {
        const [x, y] = centered ? center : anchor;
        entries[index] = { ...base, size: arrowSize(base.size) * ratio,
          dx: (base.dx ?? 0) + (pivot.x - x) * (ratio - 1),
          dy: (base.dy ?? 0) + (pivot.y - y) * (ratio - 1) };
      }
    }
  }
  if (selectionCount() === 1 && group.items[0]?.item.kind === "route") {
    controls.routeScale.value = roundTenth((group.items[0].item.figureScale ?? 1) * 100);
    syncPosition();
  }
  refresh();
}

for (const type of ["keydown", "keyup"]) {
  document.addEventListener(type, event => {
    if (drag?.placement?.guide && ["Shift", "Control", "Meta"].includes(event.key)) {
      updatePlacementGuide(drag.placement, event);
    }
    if (event.key !== "Shift") return;
    const shift = type === "keydown" || event.shiftKey;
    const scaling = drag?.scaling;
    if (scaling?.group?.centeredLimits) {
      scaleSelection(scaling, scaling.group.requested, shift);
    }
  });
}

function scaleItem({ item, base, anchor, vector, width, height }, ratio) {
  const linkedLength = item.kind === "bridge" ? linkedBridgeSpan(item, bridgeSources(currentTemplate())) : undefined;
  const placeAtSize = size => {
    const bounds = itemGeometry({ ...item, size }, linkedLength).bounds;
    const dx = anchor[0] - (vector[0] > 0 ? bounds.x1 : bounds.x2);
    const dy = anchor[1] - (vector[1] > 0 ? bounds.y1 : bounds.y2);
    return { size, dx, dy, box: { x1: bounds.x1 + dx, x2: bounds.x2 + dx, y1: bounds.y1 + dy, y2: bounds.y2 + dy } };
  };
  let size = ratio === 1 ? base.size : normalizeSize(item.kind, Math.round(base.size * ratio));
  let next = placeAtSize(size);
  if (size > base.size && !onBoard(next.box, height, width)) {
    let lo = base.size, hi = size;
    while (lo + 1 < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (onBoard(placeAtSize(mid).box, height, width)) lo = mid;
      else hi = mid;
    }
    size = lo;
    next = placeAtSize(size);
  }
  if (item.size === size) return;
  Object.assign(item, { size, dx: size === base.size ? base.dx : next.dx, dy: size === base.size ? base.dy : next.dy });
  syncItemSize(item);
  if (item.kind === "roadname") syncRoadNameMargin(item);
  syncPosition();
  refresh();
}

function scaleEnclosure({ item, anchor, vector, width, height }, delta) {
  const scale = figureSizeScale(item);
  const border = (item.boxBorderWidth ?? textBoxDefaults.borderWidth) * scale;
  const minimum = Math.max(1, 2 * border);
  const dimensions = [width, height].map((extent, i) => {
    const sign = Math.sign(vector[i]);
    const available = sign > 0 ? extent - anchor[i] : anchor[i];
    return Math.max(Math.min(minimum, Math.abs(vector[i])), Math.min(Math.max(available, Math.abs(vector[i])),
      Math.abs(vector[i]) + sign * delta[i]));
  });
  const [newWidth, newHeight] = dimensions;
  item.boxWidth = newWidth / scale;
  item.boxHeight = newHeight / scale;
  item.dx = anchor[0] + Math.sign(vector[0]) * newWidth / 2 - item.x;
  item.dy = anchor[1] + Math.sign(vector[1]) * newHeight / 2 - item.y;
  syncPosition();
  refresh();
}

function scaleArrow({ index, pivot, anchor, base }, ratio) {
  const [x, y] = anchor;
  const initialSize = arrowSize(base.size);
  const size = arrowSize(initialSize * ratio);
  if (size === arrowSize(arrowSettings(index).size)) return;
  if (size === initialSize) {
    const key = layoutKey(state.id, state.junction);
    const entries = state.arrowTransforms[key];
    if (Object.keys(base).length) entries[index] = base;
    else delete entries[index];
    if (!Object.keys(entries).length) delete state.arrowTransforms[key];
    refresh();
    return;
  }
  const adjustment = 1 - size / initialSize;
  updateArrow(index, { size, dx: (base.dx ?? 0) + (x - pivot.x) * adjustment,
    dy: (base.dy ?? 0) + (y - pivot.y) * adjustment });
}

function sampleRoad(event, force = false) {
  const { points, preview } = drag.sketch;
  const point = placementPoint(event, drag.sketch);
  if (!point.every(Number.isFinite)) return;
  const previous = points.at(-1);
  const gap = previous ? Math.hypot(point[0] - previous[0], point[1] - previous[1]) : Infinity;
  if (gap === 0 || (!force && gap < 6)) return;
  if (points.length >= 1200) drag.sketch.points = points.filter((_, index) => index % 2 === 0 || index === points.length - 1);
  drag.sketch.points.push(point);
  preview.setAttribute("points", drag.sketch.points.map(pair => pair.join(",")).join(" "));
}

function placementPoint(event, { width, height }) {
  const { x, y } = pointerPosition(event);
  return [Math.max(0, Math.min(width, x)), Math.max(0, Math.min(height, y))];
}

function placementVertices(template) {
  const vertices = new Map();
  const add = (point, width) => {
    if (!point) return;
    const [x, y] = point;
    if (!(x >= 0 && y >= 0 && x <= template.width && y <= template.height)) return;
    const key = `${Math.round(x * 1e6)},${Math.round(y * 1e6)}`;
    const usableWidth = Number.isFinite(width) && width > 0 ? width : undefined;
    if (!vertices.has(key) || usableWidth !== undefined) vertices.set(key, { point, width: usableWidth });
  };
  const items = currentItems();
  const byLayer = new Map(items.map(item => [item.id, item]));
  for (const id of signLayerOrder(template, items)) {
    const item = byLayer.get(id);
    if (item) {
      if (item.kind === "bridge" && !item.hidden) {
        for (const cap of elements[id]?.roadCaps ?? []) add(cap.center, cap.width);
      }
      continue;
    }
    const index = arrowLayerIndex(id);
    if (template.hiddenArrows[index]) continue;
    const spec = template.arrowSpecs[index];
    const points = template.arrows[index];
    const { head, tail } = arrowEnds(points, spec);
    const settings = arrowSettings(index);
    const shaftWidth = arrowRoadWidth(settings, spec) * arrowScale(settings);
    const capWidth = (indices, fallback) => {
      const a = points[indices?.[0]], b = points[indices?.[1]];
      return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) || fallback : fallback;
    };
    const tailWidth = spec.landmarkArrow ? undefined : capWidth(spec.tailIndices, shaftWidth);
    const headFallback = spec.endWidth ? shaftWidth * spec.endWidth / spec.baseWidth : shaftWidth;
    const headWidth = spec.landmarkArrow ? undefined : spec.road
      ? capWidth(spec.headPointIndices ?? spec.headIndices?.slice(1), headFallback) : shaftWidth;
    add(tail, tailWidth);
    add(head, headWidth);
    for (const point of template.arrowPivots[index].bends) add(point, spec.landmarkArrow ? undefined : shaftWidth);
  }
  return [...vertices.values()];
}

function closestPlacementVertex([x, y], vertices, matches = () => true) {
  let limit = snapTolerance(), chosen;
  for (const vertex of vertices) {
    const { point } = vertex;
    const distance = Math.hypot(point[0] - x, point[1] - y);
    if (distance <= limit && matches(point)) {
      chosen = vertex;
      limit = distance;
    }
  }
  return chosen;
}

function constrainedPlacementEnd(start, panel, delta, axis) {
  const limits = [panel.width, panel.height].map((extent, i) => {
    const component = axis[i];
    if (Math.abs(component) < 1e-12) return Infinity;
    return ((component > 0 ? extent : 0) - start[i]) / component;
  });
  const length = Math.min(delta[0] * axis[0] + delta[1] * axis[1], ...limits);
  return [panel.width, panel.height].map((extent, i) => Math.max(0, Math.min(extent, start[i] + axis[i] * length)));
}

function placementEnd({ start, pointerStart, panel, cursor, vertices }, event) {
  if (cursor.every((value, i) => value === pointerStart[i])) return { end: start, snapped: false };
  const delta = cursor.map((value, i) => value - start[i]);
  const axis = event.shiftKey ? rotateVector([1, 0], snapRotation(vectorAngle(delta))) : null;
  const end = axis ? constrainedPlacementEnd(start, panel, delta, axis) : cursor;
  const vertex = !event.ctrlKey && !event.metaKey && delta.some(Boolean) && closestPlacementVertex(end, vertices, ([x, y]) => {
    const dx = x - start[0], dy = y - start[1];
    if (Math.hypot(dx, dy) < 1e-7) return true;
    return !axis || (dx * axis[0] + dy * axis[1] > 0 && Math.abs(dx * axis[1] - dy * axis[0]) < 1e-6);
  })?.point;
  const snapped = Boolean(vertex && Math.hypot(vertex[0] - start[0], vertex[1] - start[1]) >= 1e-7);
  return { end: snapped ? vertex : end, snapped };
}

function updatePlacementGuide(draft, event) {
  const { end: [x, y], snapped } = placementEnd(draft, event);
  draft.guide.setAttribute("x2", x);
  draft.guide.setAttribute("y2", y);
  draft.guide.classList.toggle("snapped", snapped);
}

function finishPlacement(event, commit) {
  const draft = drag.placement;
  const { start, panel, startWidth } = draft;
  const { kind, linear } = placement;
  const end = commit && linear ? placementEnd({ ...draft, cursor: placementPoint(event, panel) }, event).end : null;
  endDrag();
  if (!commit || (end && (!end.every(Number.isFinite) || end.every((value, i) => value === start[i]) ||
      (kind === "bridge" && Math.hypot(end[0] - start[0], end[1] - start[1]) < bridgeDefaults.minLength)))) return;
  history.group = null;
  const width = kind === "landmark-arrow" ? undefined : startWidth;
  if (kind === "bridge") addItem(kind, start, end, width);
  else if (end) appendRoad({ kind, points: [start, end], ...(width === undefined ? {} : { width }) });
  else if (kind === "ring") appendRoad({ kind, x: start[0], y: start[1] });
  else addItem(kind, start);
}

function splitPosition(tail, head, { x, y }) {
  const dx = head[0] - tail[0], dy = head[1] - tail[1];
  const ratio = ((x - tail[0]) * dx + (y - tail[1]) * dy) / (dx * dx + dy * dy);
  if (!(ratio > 0 && ratio < 1)) return null;
  const point = [tail[0] + dx * ratio, tail[1] + dy * ratio];
  return Math.min(Math.hypot(point[0] - tail[0], point[1] - tail[1]), Math.hypot(point[0] - head[0], point[1] - head[1])) > 1e-6 ? point : null;
}

function fitsBridge(length, width) {
  return length >= bridgeDefaults.minLength && width >= bridgeDefaults.minWidth;
}

function syncStraightKind(control, kind, length, width) {
  control.closest("label").hidden = !kind;
  if (!kind) return;
  const bridge = [...control.options].find(option => option.value === "bridge");
  bridge.disabled = kind !== "bridge" && !fitsBridge(length, width);
  bridge.textContent = bridge.disabled ? `橋（長さ${bridgeDefaults.minLength} mm・幅${bridgeDefaults.minWidth} mm以上）` : straightFigureKinds.bridge;
  control.value = kind;
}

function changeStraightFigureKind(kind) {
  if (selectionCount() !== 1 || !Object.hasOwn(straightFigureKinds, kind)) return;
  const template = currentTemplate(), items = currentItems();
  const index = selectedArrow;
  const spec = template.arrowSpecs[index];
  const item = selectedItem();
  const fromBridge = item?.kind === "bridge";
  const previous = fromBridge ? "bridge" : straightArrowKind(spec);
  if (!previous || previous === kind) return;
  const sourceKey = fromBridge ? item.id : `arrow-${index}`;
  const order = signLayerOrder(template, items);
  if (!order.includes(sourceKey) || (!fromBridge && template.hiddenArrows[index])) return;
  const ends = fromBridge ? elements[item.id].endShape.ends : (() => {
    const { tail, head } = arrowEnds(template.arrows[index], spec);
    return [tail, head];
  })();
  const [tail, head] = ends;
  const dx = head[0] - tail[0], dy = head[1] - tail[1];
  const length = Math.hypot(dx, dy);
  const settings = fromBridge ? null : arrowSettings(index);
  const width = fromBridge ? (item.bridgeWidth ?? bridgeDefaults.width) * figureSizeScale(item) : arrowRoadWidth(settings, spec) * arrowScale(settings);
  if (!(length > 0) || (kind === "bridge" && !fitsBridge(length, width))) { render(); return; }
  const key = layoutKey(state.id, state.junction);
  const presetCount = templateFor(state.id, state.junction).arrows.length;
  history.group = null;
  if (!fromBridge && kind !== "bridge" && index >= presetCount) {
    state.addedArrows[key][index - presetCount] = { kind, points: ends, width };
    delete state.arrowLengths[key]?.[spec.key];
    delete state.arrowTransforms[key]?.[index];
    selectArrow(index);
    return;
  }

  const followers = fromBridge ? [] : items.filter(entry => entry.bridgeRoad?.layout === key && entry.bridgeRoad.key === spec.key);
  if (fromBridge) items.splice(items.indexOf(item), 1);
  else hideArrow(index);
  if (kind === "bridge") {
    const [cx, cy] = tail.map((value, axis) => (value + head[axis]) / 2);
    const bridge = newItem("bridge", items, Math.round(cx), Math.round(cy));
    Object.assign(bridge, { dx: cx - bridge.x, dy: cy - bridge.y, bridgeLength: length, bridgeWidth: width, roadAngle: vectorAngle([dx, dy]) });
    items.push(bridge);
    for (const follower of followers) delete follower.bridgeRoad;
    order[order.indexOf(sourceKey)] = bridge.id;
    state.layerOrders[key] = order;
    selectItem(bridge.id);
  } else {
    const roads = state.addedArrows[key] ??= [];
    const next = template.arrows.length;
    const road = { kind, points: ends, width };
    const nextSpec = customArrow(roads.length, road);
    roads.push(road);
    for (const follower of followers) follower.bridgeRoad.key = nextSpec.key;
    order[order.indexOf(sourceKey)] = `arrow-${next}`;
    state.layerOrders[key] = order;
    selectArrow(next);
  }
}

function splitLineFigure(index, id, cursor) {
  const template = currentTemplate(), items = currentItems();
  const order = signLayerOrder(template, items);
  const key = layoutKey(state.id, state.junction);
  const spec = template.arrowSpecs[index];
  const kind = straightArrowKind(spec);
  if (kind && !template.hiddenArrows[index]) {
    const { tail, head } = arrowEnds(template.arrows[index], spec);
    const point = splitPosition(tail, head, cursor);
    if (!point) return false;
    const source = arrowSettings(index), scale = arrowScale(source);
    const width = arrowRoadWidth(source, spec) * scale;
    const first = template.arrows.length;
    const roads = state.addedArrows[key] ??= [];
    const transforms = state.arrowTransforms[key] ??= {};
    const mode = roadArrowMode(spec, source);
    hideArrow(index);
    roads.push({ kind: kind === "arrow" ? "line" : kind, points: [tail, point], width },
      { kind: spec.landmarkArrow ? "landmark-arrow" : kind, points: [point, head], width });
    if (kind === "arrow" && !spec.landmarkArrow) transforms[first + 1] = {
      headLengthFactor: arrowheadFactor(source, "headLengthFactor", 0.01) * scale,
      headWidthFactor: arrowheadFactor(source, "headWidthFactor", 0),
    };
    if (kind === "overpass") {
      transforms[first] = { overpassRim: spec.overpassRim };
      transforms[first + 1] = { overpassRim: spec.overpassRim };
    }
    if (mode === "start" || mode === "both") transforms[first] = { roadArrows: "start" };
    if (mode === "end" || mode === "both") transforms[first + 1] = { roadArrows: "end" };
    order.splice(order.indexOf(`arrow-${index}`), 1, `arrow-${first}`, `arrow-${first + 1}`);
    state.layerOrders[key] = order;
    history.group = null;
    selectArrow(first + 1);
    return true;
  }
  const bridge = items.find(item => item.id === id && item.kind === "bridge" && !item.hidden);
  if (!bridge) return false;
  const [tail, head] = elements[id].endShape.ends;
  const point = splitPosition(tail, head, cursor);
  if (!point) return false;
  const scale = figureSizeScale(bridge);
  const sections = [[tail, point], [point, head]];
  const lengths = sections.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) / scale);
  if (lengths.some(length => length < bridgeDefaults.minLength)) return false;
  const second = newItem("bridge", items, bridge.x, bridge.y).id;
  const parts = sections.map(([a, b], i) => {
    const [cx, cy] = a.map((value, axis) => (value + b[axis]) / 2);
    const x = Math.round(cx), y = Math.round(cy);
    const part = { ...bridge, id: i ? second : id, x, y, dx: cx - x, dy: cy - y, bridgeLength: lengths[i] };
    delete part.bridgeRoad;
    return part;
  });
  items.splice(items.indexOf(bridge), 1, ...parts);
  order.splice(order.indexOf(id), 1, id, second);
  state.layerOrders[key] = order;
  history.group = null;
  selectItem(second);
  return true;
}

svg.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0 || drag) return;
  const badgePart = event.target.dataset.expresswayPart;
  const id = event.target.dataset.item ?? event.target.dataset.expresswayOwner;
  const arrow = event.target.dataset.arrow;
  const arrowItem = event.target.dataset.arrowItem;
  const arrowTail = event.target.dataset.arrowTail;
  const figureEnd = event.target.dataset.roadnameEnd ?? event.target.dataset.bridgeEnd;
  const widthHandle = event.target.dataset.widthHandle;
  const scaleCorner = event.target.dataset.scaleCorner;
  const editingFigure = [id, arrow, arrowItem, arrowTail, figureEnd, widthHandle, scaleCorner].some(value => value !== undefined);
  event.preventDefault();
  svg.focus({ preventScroll: true });
  if (event.target.dataset.bend !== undefined && !drawingRoad && placement?.kind !== "split") {
    const index = Number(event.target.dataset.bend);
    const template = currentTemplate(), spec = template.arrowSpecs[index];
    const { head, tail } = arrowEnds(template.arrows[index], spec);
    drag = { pointer: event.pointerId, initialState: structuredClone(state), start: pointerPosition(event),
      movingBend: { index, head, tail, point: spec.bendPoint, scale: arrowScale(arrowSettings(index)) } };
    history.group = "bend:" + index;
    svg.setPointerCapture(event.pointerId);
    controls.stage.classList.add("dragging");
    return;
  }
  if (placement?.kind === "split") {
    const cut = splitLineFigure(Number(arrowItem), id, pointerPosition(event));
    byId("placement-hint").textContent = cut ? "分割しました。続けてカットできます。" : "直線の途中をクリックしてください。";
    return;
  }
  if (placement && !editingFigure) {
    const template = currentTemplate();
    const { width, height } = template;
    const panel = { width, height };
    const vertices = placement.linear ? placementVertices(template) : [];
    const cursor = placementPoint(event, panel);
    if (!cursor.every(Number.isFinite)) return;
    const vertex = !(event.ctrlKey || event.metaKey) && closestPlacementVertex(cursor, vertices);
    const start = vertex?.point ?? cursor;
    const guide = placement.linear ? svgNode("line", { x1: start[0], y1: start[1], x2: start[0], y2: start[1], class: "placement-guide" }) : null;
    drag = { pointer: event.pointerId, placement: { start, startWidth: vertex?.width, pointerStart: cursor, cursor, panel, guide, vertices } };
    if (guide) svg.lastElementChild.append(guide);
    svg.setPointerCapture(event.pointerId);
    return;
  }
  const initialState = structuredClone(state);
  if (drawingRoad) {
    const { width, height } = drawingRoad;
    const preview = svgNode("polyline", { class: "road-sketch" });
    drag = { pointer: event.pointerId, initialState, sketch: { points: [], preview, width, height } };
    svg.lastElementChild.append(preview);
    sampleRoad(event, true);
    svg.setPointerCapture(event.pointerId);
    byId("confirm-road-draft").disabled = true;
    return;
  }
  if (badgePart && !event.shiftKey && !multiSelectMode) {
    selectItem(id, false, badgePart);
    initialState.selected = state.selected;
    startBadgeEdit(selectedItem(), badgePart, null, event, initialState);
    return;
  }
  if (scaleCorner !== undefined) {
    startScaling(Number(scaleCorner), event, initialState);
    return;
  }
  if (figureEnd !== undefined) {
    startFigureEnd(Number(figureEnd), event, initialState);
    return;
  }
  if (arrowTail !== undefined) {
    startArrowEndDrag(Number(arrowTail), "tail", event, initialState);
    return;
  }
  if (arrowItem !== undefined) {
    const index = Number(arrowItem);
    if (event.shiftKey || multiSelectMode || !selectedArrows.has(index)) selectArrow(index, event.shiftKey || multiSelectMode);
    if (!selectedArrows.has(index)) return;
    if (beginGroupDrag(event, initialState)) return;
    const template = currentTemplate(), points = template.arrows[index];
    const box = arrowFigureBounds(template, index);
    const settings = arrowSettings(index);
    drag = { arrowItem: index, pointer: event.pointerId, start: pointerPosition(event),
      dx: settings.dx ?? 0, dy: settings.dy ?? 0, box, initialState,
      sources: arrowAnchors(points, template.arrowSpecs[index], box), targets: arrowDragTargets(template, [index]) };
    history.group = `arrow-move:${index}`;
    svg.setPointerCapture(event.pointerId);
    controls.stage.classList.add("dragging");
    return;
  }
  if (widthHandle && selectedItem()) {
    const item = selectedItem();
    if (selectedBadgeStyle(item)) {
      startBadgeEdit(item, selectedBadgePart, null, event, initialState, widthHandle);
      return;
    }
    const box = elements[item.id].box;
    drag = { widthHandle, item, box, pointer: event.pointerId, start: pointerPosition(event),
      widthScale: item.widthScale, dx: item.dx, dy: item.dy, width: box.x2 - box.x1, initialState };
    history.group = `drag:${item.id}`;
    svg.setPointerCapture(event.pointerId);
    controls.stage.classList.add("dragging");
    return;
  }
  if (arrow) {
    const specs = currentTemplate().arrowSpecs;
    startArrowEndDrag(specs.findIndex(spec => spec.key === arrow), "head", event, initialState);
    return;
  }
  if (id === undefined) {
    drag = { marquee: true, pointer: event.pointerId, start: pointerPosition(event), initialState,
      additive: event.shiftKey || multiSelectMode, moved: false };
    svg.setPointerCapture(event.pointerId);
    controls.stage.classList.add("selecting");
    return;
  }
  if (event.shiftKey || multiSelectMode || !selectedIds.has(id) || selectedBadgePart) selectItem(id ?? "", event.shiftKey || multiSelectMode);
  if (!selectedIds.has(id)) return;
  if (beginGroupDrag(event, initialState)) return;
  const item = selectedItem();
  if (!item) return;
  const { dx, dy } = item;
  drag = { item, pointer: event.pointerId, start: pointerPosition(event), dx, dy, box: { ...elements[item.id].box }, initialState };
  if (item.kind === "route") drag.roadLines = routeSnapLines();
  history.group = `drag:${item.id}`;
  svg.setPointerCapture(event.pointerId);
  controls.stage.classList.add("dragging");
});
svg.addEventListener("pointermove", event => {
  if (drag?.pointer !== event.pointerId) return;
  if (drag.placement) {
    const draft = drag.placement;
    if (draft.guide) {
      draft.cursor = placementPoint(event, draft.panel);
      updatePlacementGuide(draft, event);
    }
    return;
  }
  if (drag.sketch) {
    sampleRoad(event);
    return;
  }
  const { x, y } = pointerPosition(event);
  if (drag.badgeEdit) {
    moveBadgeEdit(x - drag.start.x, y - drag.start.y, event);
    return;
  }
  if (drag.scaling) {
    const [vx, vy] = drag.scaling.vector;
    const ratio = 1 + ((x - drag.start.x) * vx + (y - drag.start.y) * vy) / Math.max(1, vx * vx + vy * vy);
    if (drag.scaling.group) scaleSelection(drag.scaling, ratio, event.shiftKey);
    else if (drag.scaling.item?.kind === "enclosure") scaleEnclosure(drag.scaling,
      event.shiftKey ? [vx * (ratio - 1), vy * (ratio - 1)] : [x - drag.start.x, y - drag.start.y]);
    else if (drag.scaling.item) scaleItem(drag.scaling, ratio);
    else scaleArrow(drag.scaling, ratio);
    return;
  }
  if (drag.movingBend) {
    const { index, head, tail, point, scale } = drag.movingBend;
    const vx = head[0] - tail[0], vy = head[1] - tail[1];
    const px = point[0] + x - drag.start.x - tail[0], py = point[1] + y - drag.start.y - tail[1];
    const length = Math.hypot(vx, vy);
    const fraction = Math.max(0.05, Math.min(0.95, (px * vx + py * vy) / (length * length)));
    const offset = (vx * py - vy * px) / (length * scale);
    updateArrow(index, { bend: { fraction, offset } });
    return;
  }
  if (drag.arrowEnd) {
    moveArrowEnd([x - drag.start.x, y - drag.start.y], event);
    return;
  }
  if (drag.figureEnd) {
    moveFigureEnd([x - drag.start.x, y - drag.start.y], event);
    return;
  }
  if (drag.marquee) {
    const matrix = svg.getScreenCTM();
    const distance = Math.hypot(x - drag.start.x, y - drag.start.y);
    const scale = Math.hypot(matrix.a, matrix.b) || 1;
    if (distance * scale >= 3) drag.moved = true;
    if (drag.moved) {
      drag.box = { x1: Math.min(x, drag.start.x), y1: Math.min(y, drag.start.y),
        x2: Math.max(x, drag.start.x), y2: Math.max(y, drag.start.y) };
      render();
    }
    return;
  }
  if (drag.group) {
    const delta = dragDelta(x - drag.start.x, y - drag.start.y, event.shiftKey);
    const result = snapArrowDrag(delta, event);
    moveGroup(drag.group, ...result.delta, result.matches);
    return;
  }
  if (drag.arrowItem !== undefined) {
    const rawDelta = dragDelta(x - drag.start.x, y - drag.start.y, event.shiftKey);
    const { delta: [dx, dy], matches } = snapArrowDrag(rawDelta, event);
    const [[lowX, highX], [lowY, highY]] = arrowMoveRange(drag.box, currentTemplate());
    const moveX = Math.max(lowX, Math.min(highX, dx));
    const moveY = Math.max(lowY, Math.min(highY, dy));
    const nextX = Math.round((drag.dx + moveX) * 10) / 10;
    const nextY = Math.round((drag.dy + moveY) * 10) / 10;
    drag.guides = arrowSnapGuides(matches, nextX - drag.dx, nextY - drag.dy);
    updateArrow(drag.arrowItem, { dx: nextX, dy: nextY });
    return;
  }
  if (drag.widthHandle) {
    if (drag.item.kind === "textbox") {
      const { item, box } = drag;
      const sign = drag.widthHandle === "right" ? 1 : -1;
      const scale = figureSizeScale(item);
      const outline = item.boxOuterWidth ? ((item.boxOuterGap ?? 0) + item.boxOuterWidth) * scale : 0;
      const desired = box.x2 - box.x1 + sign * (x - drag.start.x);
      item.boxWidth = Math.max(1, (desired - 2 * outline) / scale);
      const bounds = itemGeometry(item).bounds;
      const template = currentTemplate();
      const dx = drag.dx + sign * (bounds.x2 - bounds.x1 - (box.x2 - box.x1)) / 2;
      Object.assign(item, constrain(bounds, template.height, dx, drag.dy, template.width));
      syncPosition();
      refresh();
      return;
    }
    const change = (x - drag.start.x) * (drag.widthHandle === "right" ? 1 : -1);
    const next = Math.max(25, Math.min(200, Math.round(drag.widthScale * (1 + change / Math.max(1, drag.width)))));
    const widthChange = drag.width * (next / drag.widthScale - 1);
    drag.item.widthScale = next;
    drag.item.dx = Math.round(drag.dx + widthChange * (drag.widthHandle === "right" ? 0.5 : -0.5));
    const bounds = itemGeometry(drag.item).bounds;
    Object.assign(drag.item, constrain(bounds, currentTemplate().height, drag.item.dx, drag.item.dy, currentTemplate().width));
    controls.textWidth.value = next;
    syncPosition();
    refresh();
    return;
  }
  const [axisX, axisY] = dragDelta(x - drag.start.x, y - drag.start.y, event.shiftKey);
  const roadSnap = snapRouteToRoad(drag.box, axisX, axisY, event);
  const [moveX, moveY] = roadSnap ?? snapMovement(drag.box, axisX, axisY, event);
  move(drag.item, drag.dx + moveX, drag.dy + moveY);
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  svg.addEventListener(type, event => {
    if (drag?.pointer !== event.pointerId) return;
    if (drag.placement) {
      finishPlacement(event, type === "pointerup");
      return;
    }
    if (drag.sketch) {
      if (type === "pointerup") {
        sampleRoad(event, true);
        const { points } = drag.sketch;
        if (points.length > 1) {
          recordDraftLayerChange();
          const number = drawingRoad.nextStroke++;
          const id = `draft-${number}`;
          drawingRoad.strokes.push({ id, number, points, tolerance: Math.max(8, Math.min(36, snapTolerance() * 0.45)) });
          drawingRoad.selected = id;
        }
      }
      endDrag();
      return;
    }
    if (drag.marquee && type === "pointerup") {
      if (!drag.additive) clearSelection();
      if (drag.moved) {
        const b = drag.box;
        for (const item of currentItems()) {
          const box = elements[item.id].box;
          if (!item.hidden && box.x1 <= b.x2 && box.x2 >= b.x1 && box.y1 <= b.y2 && box.y2 >= b.y1) selectedIds.add(item.id);
        }
        const template = currentTemplate();
        template.arrows.forEach((points, index) => {
          if (!template.hiddenArrows[index] && roadOverlaps(points, template.arrowSpecs[index], b)) selectedArrows.add(index);
        });
      }
      state.selected = [...selectedIds].at(-1) ?? "";
      selectedArrow = [...selectedArrows].at(-1) ?? null;
      syncInspector();
      drag.box = null;
      endDrag();
      controls.stage.classList.remove("selecting");
      render();
      if (selectionCount()) showSelectionPanel();
      else if (smallScreen.matches) setDock("none");
      return;
    }
    endDrag(type !== "pointerup");
    if (type === "pointerup" && !placement && selectionCount()) showSelectionPanel();
    controls.stage.classList.remove("selecting");
  });
}
svg.addEventListener("keydown", event => {
  if (drawingRoad || handMode || spaceHeld) return;
  const deltas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (selectionCount() > 1 && Object.hasOwn(deltas, event.key)) {
    event.preventDefault();
    const template = currentTemplate();
    const members = currentItems().filter(entry => selectedIds.has(entry.id)).map(entry => ({
      item: entry, dx: entry.dx, dy: entry.dy, box: elements[entry.id].box,
    }));
    for (const index of selectedArrows) {
      const settings = arrowSettings(index);
      members.push({ index, dx: settings.dx ?? 0, dy: settings.dy ?? 0, box: arrowFigureBounds(template, index) });
    }
    const [x, y] = deltas[event.key], step = event.shiftKey ? 10 : 1;
    moveGroup(members, x * step, y * step);
    return;
  }
  const item = selectedItem();
  if (!item && Number.isInteger(selectedArrow) && Object.hasOwn(deltas, event.key)) {
    event.preventDefault();
    const [x, y] = deltas[event.key], step = event.shiftKey ? 10 : 1;
    const settings = arrowSettings(selectedArrow);
    updateArrow(selectedArrow, { dx: (settings.dx ?? 0) + x * step, dy: (settings.dy ?? 0) + y * step });
    return;
  }
  if (!item || !Object.hasOwn(deltas, event.key)) return;
  event.preventDefault();
  const [x, y] = deltas[event.key];
  const step = event.shiftKey ? 10 : 1;
  if (item.kind === "expressway" && selectedBadgePart) nudgeBadgePart(item, selectedBadgePart, x * step, y * step);
  else move(item, item.dx + x * step, item.dy + y * step);
});

function setOutputDisabled(disabled, previewDisabled = disabled) {
  controls.download.disabled = byId("download-png").disabled = disabled;
  byId("share-to-x").disabled = disabled;
  byId("open-reflection").disabled = previewDisabled;
}

const signFileName = extension => state.junction === "cross"
  ? `aokan-${state.id}.${extension}` : `aokan-${state.id}-${state.junction}.${extension}`;
const createCurrentSvg = () => {
  const template = currentTemplate();
  return svgNode("svg", {
    viewBox: `0 0 ${template.width} ${template.height}`,
    width: `${template.width}mm`, height: `${template.height}mm`,
  }, [artwork.defs.cloneNode(true), artwork.painted.cloneNode(true)]);
};
const openReflection = setupSignOutput(byId, createCurrentSvg, currentTemplate, signFileName);
byId("download-project").addEventListener("click", () => {
  downloadFile(
    new Blob([JSON.stringify(projectFile(state), null, 2)], { type: "application/json;charset=utf-8" }),
    signFileName("json"),
  );
});
const xShareDialog = byId("x-share-dialog");
const xSharePreview = byId("x-share-preview"), xShareText = byId("x-share-text"), xShareStatus = byId("x-share-status");
const xShareCopyImage = byId("x-share-copy-image"), xShareSaveImage = byId("x-share-save-image");
const xShareNative = byId("x-share-native");
const xShareImageStatus = byId("x-share-image-status");
let xShare;

function canShareImageFile(file) {
  try {
    return typeof navigator.share === "function" && navigator.canShare?.({ files: [file] }) === true;
  } catch {
    return false;
  }
}
async function openXShare(pose = null) {
  if (xShareDialog.open) return;
  if (xShare?.previewUrl) URL.revokeObjectURL(xShare.previewUrl);
  const title = projectTitle(state);
  const message = `「${title}」を道路看板工房で作成しました。\n#道路看板工房`;
  const hasImage = Object.values(state.layouts).some(items =>
    items.some(item => item.kind === "image" || item.kind === "specimen"));
  const share = {};
  xShare = share;
  const intentLink = byId("x-share-intent");
  intentLink.removeAttribute("href");
  byId("x-share-copy-text").disabled = true;
  xShareText.value = "看板の共有リンクを作成しています…";
  xShareCopyImage.disabled = xShareSaveImage.disabled = xShareNative.disabled = true;
  xShareNative.hidden = true;
  xSharePreview.hidden = true;
  byId("x-share-save-help").hidden = true;
  xShareDialog.querySelector(".x-share-help").open = false;
  xShareStatus.textContent = "";
  xShareImageStatus.textContent = "共有画像を準備しています…";
  xShareDialog.showModal();
  xShareDialog.querySelector(".x-share-content").scrollTop = 0;
  const home = document.querySelector('link[rel="canonical"]').href;
  let url = home;
  if (!hasImage) {
    try {
      url = await projectUrl(home, projectFile(state));
    } catch (error) {
      console.warn("Could not encode project link", error);
    }
  }
  if (xShare !== share || !xShareDialog.open) return;
  const intent = new URL("https://x.com/intent/tweet");
  intent.searchParams.set("text", message);
  intent.searchParams.set("url", url);
  share.text = message + "\n" + url;
  xShareText.value = share.text;
  byId("x-share-copy-text").disabled = false;
  intentLink.href = intent.href;
  if (url === home) {
    xShareStatus.textContent = "この作品はリンクで共有できないため、投稿文には道路看板工房のトップページを入れました。";
  } else if (intent.href.length > 2000) {
    xShareStatus.textContent = "長いリンクです。Xで開けない場合は投稿文をコピーしてください。";
  }
  try {
    const file = await createShareImage(pose?.surface ? null : createCurrentSvg(), title, pose,
      signFileName("png").replace(/\.png$/, "-share.png"));
    if (xShare !== share || !xShareDialog.open) return;
    share.file = file;
    share.previewUrl = URL.createObjectURL(file);
    xSharePreview.src = share.previewUrl;
    xSharePreview.hidden = false;
    xShareCopyImage.disabled = xShareSaveImage.disabled = false;
    xShareNative.hidden = xShareNative.disabled = !share.text || !canShareImageFile(file);
    byId("x-share-save-help").hidden = !matchMedia("(pointer:coarse)").matches;
    xShareImageStatus.textContent = "";
  } catch (error) {
    console.error("Could not create X share image", error);
    if (xShare === share) xShareImageStatus.textContent = "共有画像を用意できませんでした。書き出しメニューからPNGを保存して添付できます。";
  }
}

xShareDialog.addEventListener("close", () => {
  if (xShareDialog.open) return;
  if (xShare?.previewUrl) URL.revokeObjectURL(xShare.previewUrl);
  xSharePreview.removeAttribute("src");
  xShare = null;
});
byId("x-share-copy-text").addEventListener("click", async () => {
  const share = xShare;
  if (!share) return;
  try {
    await navigator.clipboard.writeText(share.text);
    if (xShare === share) xShareStatus.textContent = "投稿文をコピーしました。";
  } catch {
    if (xShare !== share) return;
    xShareText.focus();
    xShareText.select();
    xShareStatus.textContent = matchMedia("(pointer:coarse)").matches
      ? "投稿文を長押しして、端末のメニューからコピーしてください。"
      : "投稿文を選択しました。Ctrl+C または ⌘C でコピーしてください。";
  }
});
xShareCopyImage.addEventListener("click", async () => {
  const share = xShare;
  if (!share?.file) return;
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": share.file })]);
    if (xShare === share) xShareStatus.textContent = "画像をコピーしました。Xの投稿欄に貼り付けてください。";
  } catch {
    if (xShare === share) {
      xShareStatus.textContent = "画像をコピーできませんでした。「PNGで保存」で画像を保存し、Xで添付してください。";
    }
  }
});
xShareSaveImage.addEventListener("click", () => {
  const file = xShare?.file;
  if (!file) return;
  downloadFile(file, file.name);
  xShareStatus.textContent = "PNGの保存を開始しました。保存できない場合は画像を長押ししてください。";
});
xShareNative.addEventListener("click", async () => {
  const share = xShare;
  if (!share?.file) return;
  try {
    await navigator.share({ files: [share.file], title: "道路看板工房", text: share.text });
  } catch (error) {
    if (error.name !== "AbortError" && xShare === share) {
      xShareStatus.textContent = "端末の共有メニューを開けませんでした。PNGを保存して、Xの投稿画面で添付してください。";
      xShareDialog.querySelector(".x-share-help").open = true;
    }
  }
});
byId("share-to-x").addEventListener("click", () => openXShare());
byId("reflection-share-to-x").addEventListener("click", () => {
  const pose = openReflection.shareSnapshot();
  if (!pose) {
    byId("reflection-status").textContent = "3Dプレビューの準備ができてから共有してください。";
    return;
  }
  openXShare(pose);
});
byId("showcase-preview").addEventListener("click", () => {
  const sign = currentShowcaseSign();
  if (sign) openReflection(sign.template, () => sign.svg.cloneNode(true));
  else openReflection(templateFor(showcaseTemplates[0], "cross"), async () => (await templateShowcaseSign(showcaseTemplates[0])).svg);
});

async function parseJapaneseFont(file) {
  const face = window.opentype.parse(await file.arrayBuffer());
  const glyph = face.charToGlyph("国");
  const bounds = glyph.getPath(0, 0, face.unitsPerEm).getBoundingBox();
  if (!glyph.index || !(bounds.y2 > bounds.y1)) throw new Error("Japanese glyph unavailable");
  const family = face.names.preferredFamily ?? face.names.fontFamily;
  return { face, name: family?.ja ?? family?.en ?? file.name };
}

function syncJapaneseFonts() {
  const id = state.japaneseFont;
  if (id && !japaneseFonts.has(id)) {
    const entry = {};
    japaneseFonts.set(id, entry);
    readJapaneseFontFile(id).then(parseJapaneseFont).then(font => Object.assign(entry, font)).catch(() => {
      entry.failed = true;
    }).finally(() => {
      syncJapaneseFonts();
      if (state.japaneseFont === id && !workspace.hidden) render();
    });
  }
  const options = [...japaneseFonts].filter(([key, entry]) => key === id || entry.face)
    .map(([key, entry]) => new Option(entry.name ?? "保存した日本語書体", String(key)));
  controls.japaneseFont.replaceChildren(new Option("M PLUS Rounded 1c（標準）", ""), ...options);
  controls.japaneseFont.value = id ? String(id) : "";
}

controls.japaneseFont.addEventListener("change", () => {
  const id = Number(controls.japaneseFont.value);
  if (id && !japaneseFonts.get(id)?.face) return;
  if (id) state.japaneseFont = id;
  else delete state.japaneseFont;
  controls.japaneseFontStatus.textContent = "";
  refresh();
});

controls.japaneseFontFile.addEventListener("change", async () => {
  const file = controls.japaneseFontFile.files[0];
  if (!file) return;
  const layouts = state.layouts;
  controls.japaneseFontFile.disabled = true;
  controls.japaneseFontStatus.textContent = "日本語フォントを読み込んでいます。";
  let loaded;
  try {
    loaded = await parseJapaneseFont(file);
    const id = await saveJapaneseFontFile(file);
    japaneseFonts.set(id, loaded);
    controls.japaneseFontStatus.textContent = "";
    if (state.layouts === layouts) {
      state.japaneseFont = id;
      refresh();
    }
    syncJapaneseFonts();
  } catch {
    controls.japaneseFontStatus.textContent = loaded
      ? "ブラウザーにフォントを保存できませんでした。"
      : "日本語の文字を含む TTF または OTF ファイルを選んでください。";
  } finally {
    controls.japaneseFontFile.value = "";
    controls.japaneseFontFile.disabled = false;
  }
});

controls.distanceDigitStyle.addEventListener("change", () => {
  const item = selectedItem();
  const style = controls.distanceDigitStyle.value;
  if (!item || !hasDistanceDigitStyle(item.kind)) return;
  if (style) item.distanceDigitStyle = style;
  else delete item.distanceDigitStyle;
  refresh();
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
    state.latinFont = "arial";
    refresh();
  } catch {
    controls.arialError.textContent = errorMessage;
  } finally {
    controls.arialFile.value = "";
    controls.arialFile.disabled = false;
    controls.arialLocal.disabled = false;
  }
}

for (const [key, name] of Object.entries(latinFontNames)) {
  for (const select of [controls.latinFont, controls.itemLatinFont, controls.placeLatin]) {
    const option = new Option(`${name}（${key === "regular" ? "細字" : "太字"}）`, key);
    option.dataset.face = name;
    select.add(option);
  }
}
const latinFile = byId("latin-font-file");
const latinStatus = byId("latin-font-status");
let catalogReady = false;

function localFontLabel(id, name) {
  return (name || "未登録の英数字書体") + " · " + id.slice(6, 14);
}

function showLocalFont(id, name) {
  const label = localFontLabel(id, name);
  for (const select of [controls.latinFont, controls.itemLatinFont, controls.placeLatin]) {
    const option = [...select.options].find(entry => entry.value === id);
    if (!option) select.add(new Option(label, id));
    else if (option.text !== label) option.text = label;
  }
}

// Restore the list without parsing every installed font on startup.
listLatinFonts().then(records => {
  for (const record of records) {
    if (!localLatin.has(record.id)) localLatin.set(record.id, record);
    showLocalFont(record.id, record.name);
  }
}).catch(() => {
  latinStatus.textContent = "このブラウザーで追加書体を読み込めませんでした。";
}).finally(() => {
  catalogReady = true;
  refreshFontPreviews();
});

function requiredLatinFonts(layers) {
  const required = new Set([state.latinFont]);
  for (const item of layers) {
    required.add(item.latinFont);
    required.add(item.placeLatinFont);
    for (const part of Object.values(item.badgeParts ?? {})) {
      if (!part.hidden) required.add(part.latinFont);
    }
  }
  return [...required].filter(isLocalLatin);
}

function localLatinStatus(layers) {
  let status = "";
  const missing = [];
  for (const id of requiredLatinFonts(layers)) {
    const record = localLatin.get(id);
    if (record?.face) continue;
    if (!record) showLocalFont(id);
    if ((!record && catalogReady) || record?.failed) {
      missing.push(id.slice(6, 14));
      continue;
    }
    if (record && !record.loading) {
      record.loading = true;
      loadLatinFont(record).then(face => { record.face = face; })
        .catch(() => { record.failed = true; }).finally(refreshFontPreviews);
    }
    status = "英数字の書体を読み込んでいます。";
  }
  if (!missing.length) return status;
  return "英数字書体（" + missing.join("、") + "）がありません。板面の書体設定で同じファイルを追加するか、別の書体を選んでください。";
}

latinFile.addEventListener("change", async () => {
  const file = latinFile.files[0];
  if (!file) return;
  const layouts = state.layouts;
  latinFile.disabled = true;
  latinStatus.textContent = "英数字の書体を読み込んでいます。";
  try {
    const record = await registerLatinFont(file);
    const restoring = !localLatin.get(record.id)?.face && requiredLatinFonts(currentItems()).includes(record.id);
    localLatin.set(record.id, record);
    showLocalFont(record.id, record.name);
    latinStatus.textContent = record.name + " を登録しました。";
    if (state.layouts === layouts) {
      if (!restoring) state.latinFont = record.id;
      refresh();
    }
  } catch (error) {
    if (error.message?.startsWith("不足している英数字")) latinStatus.textContent = error.message;
    else latinStatus.textContent = error instanceof DOMException
      ? "英数字書体をブラウザーに保存できませんでした。"
      : "英大文字・小文字と数字を含む正常なTTFまたはOTFを選んでください。";
  } finally {
    latinFile.value = "";
    latinFile.disabled = false;
  }
});

byId("item-language").addEventListener("change", event => {
  const item = selectedItem();
  if (!item) return;
  if (event.target.value) item.language = event.target.value;
  else delete item.language;
  refresh();
});
controls.latinFont.addEventListener("change", () => {
  const key = controls.latinFont.value;
  if (!latinFace(key) && !localLatin.has(key)) return;
  state.latinFont = key;
  refresh();
});
controls.placeLatin.addEventListener("change", () => {
  const item = selectedItem();
  if (item?.kind !== "text") return;
  if (controls.placeLatin.value) item.placeLatinFont = controls.placeLatin.value;
  else delete item.placeLatinFont;
  refresh();
});
controls.itemLatinFont.addEventListener("change", () => {
  const item = selectedItem();
  const key = controls.itemLatinFont.value;
  if (!item || !hasLatinFontSetting(item.kind) || (key && !latinFace(key) && !localLatin.has(key))) return;
  if (selectedBadgePart && !selectedBadgeStyle(item)) return;
  const style = selectedBadgeStyle(item, true) ?? item;
  if (key) style.latinFont = key;
  else delete style.latinFont;
  refresh();
});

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

syncBoard();
const cardsWithoutImages = [...byId("start-choices").querySelectorAll("[data-start-template]")]
  .filter(card => !card.querySelector(".start-preview img"));
renderStartPreviews(cardsWithoutImages);
renderStartProjects();
if (state.selected && currentItems().some(item => item.id === state.selected && !item.hidden)) selectedIds.add(state.selected);
recordHistory();

for (const event of ["pointerover", "focusin"]) {
  byId("start-screen").addEventListener(event, ({ target }) => {
    if (target.closest("[data-start-template], #resume-project, #past-project-list")) ensureEditorFonts();
  });
}

async function fontBytes(file) {
  const response = await fetch(new URL(`./assets/${file}`, import.meta.url));
  if (!response.ok) throw new Error(`Font HTTP ${response.status}`);
  return response.arrayBuffer();
}

function applyArialGlyphs(face, data) {
  const scale = face.unitsPerEm / data.unitsPerEm;
  for (const [char, glyphData] of Object.entries(data.glyphs)) {
    const glyph = face.charToGlyph(char);
    const path = new window.opentype.Path();
    path.unitsPerEm = face.unitsPerEm;
    path.commands = glyphData.commands.map(command => Object.fromEntries(
      Object.entries(command).map(([key, value]) => [key, key === "type" ? value : value * scale]),
    ));
    glyph.path = path;
    glyph.advanceWidth = glyphData.advance * scale;
  }
  return face;
}

async function glyphResponse(file) {
  const response = await fetch(new URL(`./assets/${file}`, import.meta.url));
  if (!response.ok) throw new Error(`Glyph HTTP ${response.status}`);
  return response;
}

const parseFont = bytes => window.opentype.parse(bytes);
let editorFonts;
function ensureEditorFonts() {
  if (editorFonts) return editorFonts;
  const baseLatin = fontBytes("LiberationSans-Bold.ttf");
  const loadHelveticaFace = (file, characters) =>
    Promise.all([baseLatin, glyphResponse(file).then(response => response.text())]).then(([bytes, text]) => {
      const svg = new window.DOMParser().parseFromString(text, "image/svg+xml");
      return applyHelveticaSvg(parseFont(bytes), svg.documentElement, window.opentype.Path, characters);
    });
  editorFonts = Promise.allSettled([
    fontBytes("MPLUSRounded1c-Regular.ttf").then(parseFont),
    loadHelveticaFace("helvetica-bold-alphanumeric.svg"),
    loadHelveticaFace("helvetica-alphanumeric.svg"),
    Promise.all([baseLatin, glyphResponse("arial-bold-glyphs.json").then(response => response.json())])
      .then(([bytes, data]) => applyArialGlyphs(parseFont(bytes), data)),
    loadHelveticaFace("helvetica-distance-digits.svg", "0123456789"),
    fontBytes("AokanSapporoDigits-Regular.ttf").then(parseFont),
  ]).then(([japaneseResult, boldResult, regularResult, arialResult, distanceResult, addressResult]) => {
    setAddressDigitFont(addressResult.value);
    font = japaneseResult.value;
    bundledLatin.bold = boldResult.value;
    bundledLatin.regular = regularResult.value;
    bundledLatin.arial = arialResult.value;
    distanceFont = distanceResult.value;
    fontsLoading = false;
    renderStartPreviews(cardsWithoutImages);
    if (!byId("editor-workspace").hidden) render();
  });
  return editorFonts;
}

// Opt in from the mobile layout. A second finger takes over from the active tool.
export function enableTouchView() {
  const fingers = new Map();
  let gesture;
  function measure() {
    const [a, b] = fingers.values();
    const rect = viewport.getBoundingClientRect();
    return {
      x: (a.clientX + b.clientX - rect.width) / 2 - rect.left,
      y: (a.clientY + b.clientY - rect.height) / 2 - rect.top,
      span: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
    };
  }
  viewport.addEventListener("pointerdown", event => {
    if (event.pointerType !== "touch" || !smallScreen.matches) return;
    fingers.set(event.pointerId, event);
    if (fingers.size === 1 && !gesture) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (fingers.size === 2) {
      if (drag) endDrag(true);
      panning = null;
      viewport.classList.remove("panning");
      gesture = { ...measure(), zoom, viewX, viewY };
    }
    for (const id of fingers.keys()) viewport.setPointerCapture(id);
  }, true);
  viewport.addEventListener("pointermove", event => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, event);
    if (!gesture || fingers.size !== 2) return;
    const point = measure();
    setZoom(gesture.zoom * point.span / gesture.span);
    const factor = zoom / gesture.zoom;
    setViewPosition(point.x + (gesture.viewX - gesture.x) * factor,
      point.y + (gesture.viewY - gesture.y) * factor);
  }, true);
  function release(event) {
    if (!fingers.delete(event.pointerId)) return;
    if (!fingers.size) gesture = null;
    else if (gesture && fingers.size === 2) gesture = { ...measure(), zoom, viewX, viewY };
  }
  for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, release, true);
  window.addEventListener("blur", () => {
    fingers.clear();
    gesture = null;
  });
}

const sharedDialog = byId("shared-preview");
const sharedScene = byId("shared-scene");
function renderSharedPreview() {
  const svg = projectPreview(sharedEntry, "shared");
  const { width, height } = svg.viewBox.baseVal;
  byId("shared-art").replaceChildren(svg);
  byId("shared-plate").style.setProperty("--ratio", width / height);
  const rear = byId("shared-rear");
  if (!rear.childElementCount) {
    const mask = document.createElement("canvas");
    const scale = 540 / Math.max(width, height);
    mask.width = Math.max(1, Math.round(width * scale));
    mask.height = Math.max(1, Math.round(height * scale));
    mask.getContext("2d").fillRect(0, 0, mask.width, mask.height);
    const plate = { ...templates[sharedEntry.document.id], width, height };
    lightSteelBack(buildSteelBack(rear, mask, plate), 8, 180, true, 0.28);
  }
  sharedScene.disabled = false;
  byId("shared-edit").disabled = false;
}

sharedScene.addEventListener("click", () => {
  const paused = sharedScene.classList.toggle("paused");
  sharedScene.setAttribute("aria-label", paused ? "回転を再開" : "回転を一時停止");
});

function leaveSharedPreview() {
  sharedEntry = undefined;
  sharedDialog.close();
  byId("shared-art").replaceChildren();
  byId("shared-rear").replaceChildren();
}

function startFromPreview(edit) {
  const next = sharedEntry?.document;
  leaveSharedPreview();
  window.history.replaceState(window.history.state, "", location.pathname + location.search);
  if (edit && next) {
    openProject(next);
    return;
  }
  showEditor(false);
  selectProjectTab(projectTabs[0]);
  byId("start-title").scrollIntoView({ block: "start", behavior: "instant" });
}
byId("shared-edit").addEventListener("click", () => startFromPreview(true));
byId("shared-new").addEventListener("click", () => startFromPreview(false));
sharedDialog.addEventListener("cancel", event => {
  event.preventDefault();
  startFromPreview(false);
});

async function openSharedProject() {
  const hash = location.hash;
  if (sharedDialog.open) leaveSharedPreview();
  if (!isProjectLink(hash)) return;
  byId("shared-title-name").textContent = "";
  byId("shared-status").textContent = "看板を読み込んでいます…";
  byId("shared-edit").disabled = sharedScene.disabled = true;
  sharedScene.classList.remove("paused");
  sharedScene.setAttribute("aria-label", "回転を一時停止");
  sharedDialog.showModal();
  try {
    const [saved] = await Promise.all([readProjectLink(hash), ensureEditorFonts()]);
    if (!saved || location.hash !== hash) return;
    if (!Object.hasOwn(templates, saved.id)) throw new Error("Unknown template");
    // A shared copy must never replace an existing named project or load a local font by ID.
    delete saved.projectId;
    delete saved.japaneseFont;
    sharedEntry = { document: restoreEditor(saved) };
    byId("shared-title-name").textContent = "「" + projectTitle(sharedEntry.document) + "」";
    renderSharedPreview();
  } catch (error) {
    if (location.hash !== hash) return;
    leaveSharedPreview();
    byId("start-status").textContent = "共有リンクを読み込めませんでした。URLが最後まで含まれているか確認してください。";
  }
}
window.addEventListener("hashchange", openSharedProject);
openSharedProject();
