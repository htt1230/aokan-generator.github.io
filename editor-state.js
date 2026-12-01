import { boardBlues, bridgeDefaults, defaultBoardBlue, directions, expresswayPanel, frames, isSingleLineText, junctions, specialRoadLabels, templates } from "./templates.js";
import { shields } from "./route-art.js";

export const storageKey = "aokan-generator:v1";
export const minFigureScale = 0.05;
export const sizeLimits = { text: [25, 200], label: [25, 200], textbox: [25, 200], route: [50, 120], distance: [25, 200], roadname: [25, 200], expressway: [25, 200], noentry: [25, 200], bridge: [25, 200] };

const has = (object, key) => Object.hasOwn(object, key);
const text = (value, fallback = "") => typeof value === "string" ? value : fallback;

export function normalizeNumber(value, route) {
  return value.replace(/[０-９]/g, char => String(char.charCodeAt(0) - 0xff10))
    .replace(/[^0-9]/g, "").slice(0, shields[route].digits);
}

export function normalizeSize(kind, value) {
  const [min, max] = sizeLimits[kind];
  return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : 100;
}

export const normalizeTextWidth = value => Number.isFinite(value) ? Math.max(25, Math.min(200, Math.round(value))) : 100;

function readTextBoxStyle(value, item) {
  for (const key of ["boxWidth", "boxHeight"]) {
    if (Number.isFinite(value[key]) && value[key] > 0) item[key] = value[key];
  }
  for (const key of ["boxPaddingX", "boxPaddingY", "boxBorderWidth", "boxOuterWidth", "boxOuterGap"]) {
    if (Number.isFinite(value[key]) && value[key] >= 0) item[key] = value[key];
  }
  for (const key of ["boxFillColor", "boxTextColor", "boxBorderColor", "boxOuterColor"]) {
    if (typeof value[key] === "string" && /^#[0-9a-f]{6}$/i.test(value[key])) item[key] = value[key].toLowerCase();
  }
  if (["board", "custom", "transparent"].includes(value.boxFillMode)) item.boxFillMode = value.boxFillMode;
  return item;
}

function readItem(value) {
  if (!value || !has(sizeLimits, value.kind) || typeof value.id !== "string" ||
      !/^[a-z0-9-]+$/.test(value.id) || !Number.isSafeInteger(value.x) || !Number.isSafeInteger(value.y)) return null;
  const { id, kind, x, y } = value;
  const item = { id, kind, x, y, dx: Number.isFinite(value.dx) ? value.dx : 0, dy: Number.isFinite(value.dy) ? value.dy : 0,
    size: normalizeSize(kind, value.size), hidden: value.hidden === true };
  if (Number.isFinite(value.figureScale) && value.figureScale >= minFigureScale && value.figureScale !== 1) item.figureScale = value.figureScale;
  if (kind === "text" || kind === "distance" || kind === "label") item.widthScale = normalizeTextWidth(value.widthScale);
  if (isSingleLineText(kind)) {
    if (kind === "textbox") readTextBoxStyle(value, item);
    return { ...item, place: text(value.place) };
  }
  if (kind === "expressway") {
    for (const key of ["badgeWidth", "badgeHeight"]) {
      if (Number.isFinite(value[key]) && value[key] > 0) item[key] = value[key];
    }
    for (const key of Object.keys(expresswayPanel.parts)) {
      const saved = value.badgeParts?.[key];
      if (!saved || typeof saved !== "object") continue;
      const part = readTextBoxStyle(saved, {});
      for (const axis of ["x", "y"]) if (Number.isFinite(saved[axis])) part[axis] = saved[axis];
      if (Number.isFinite(saved.size) && saved.size > 0) part.size = saved.size;
      (item.badgeParts ??= {})[key] = part;
    }
  }
  if (kind === "text") {
    if (Number.isFinite(value.lineGap) && value.lineGap >= 0) item.lineGap = value.lineGap;
    for (const key of ["japaneseWidthScale", "romanWidthScale"]) {
      const width = normalizeTextWidth(value[key]);
      if (width !== 100) item[key] = width;
    }
  }
  if (kind === "roadname" || kind === "bridge") {
    const angle = kind === "bridge" ? bridgeDefaults.angle : 0;
    if (Number.isFinite(value.roadAngle)) {
      const normalized = (value.roadAngle % 360 + 360) % 360;
      if (normalized !== angle) item.roadAngle = normalized;
    }
  }
  if (kind === "roadname") {
    if (value.roadTips === "left" || value.roadTips === "right") item.roadTips = value.roadTips;
    if (Number.isFinite(value.roadLength) && value.roadLength > 0) item.roadLength = value.roadLength;
    if (Number.isFinite(value.roadFlatMargin) && value.roadFlatMargin >= 0) item.roadFlatMargin = value.roadFlatMargin;
  }
  if (kind === "bridge") {
    if (Number.isFinite(value.bridgeLength)) item.bridgeLength = Math.max(bridgeDefaults.minLength, value.bridgeLength);
    if (Number.isFinite(value.bridgeWidth)) item.bridgeWidth = Math.max(bridgeDefaults.minWidth, value.bridgeWidth);
    const { layout, key } = value.bridgeRoad ?? {};
    if (typeof layout === "string" && /^[a-z-]+\/[a-z-]+$/.test(layout) &&
        typeof key === "string" && /^[a-z][a-z0-9-]*$/.test(key)) item.bridgeRoad = { layout, key };
    return item;
  }
  if (kind === "text" || kind === "roadname" || kind === "expressway") return { ...item, place: text(value.place), roman: text(value.roman),
    subtitle: text(value.subtitle),
    spacing: Number.isFinite(value.spacing) ? Math.max(-100, Math.min(400, value.spacing)) : null };
  if (kind === "distance") return { ...item, roman: text(value.roman) };
  if (kind === "noentry") return item;
  const route = has(shields, value.route) ? value.route : "national";
  const number = normalizeNumber(text(value.number), route);
  const autoSize = value.autoSize === true;
  if (autoSize) item.size = number.length === 1 ? 120 : 100;
  return { ...item, route, number, autoSize };
}

export function starterItems(template, previous) {
  const items = [];
  for (const [direction, { x, y, shieldX, shieldY, textSize }] of Object.entries(template.positions)) {
    const defaults = directions[direction];
    const saved = previous?.[direction];
    items.push(readItem({
      id: `text-${direction}`, kind: "text", x, y, size: textSize, dx: saved?.dx, dy: saved?.dy,
      place: text(saved?.place, defaults.place), roman: text(saved?.roman, defaults.roman),
    }));
    if (saved?.route === "none") continue;
    items.push(readItem({
      id: `route-${direction}`, kind: "route", x: shieldX, y: shieldY, size: saved?.numberSize,
      autoSize: !saved || !Number.isFinite(saved.numberSize),
      route: has(shields, saved?.route) ? saved.route : defaults.route,
      number: text(saved?.number, defaults.number),
    }));
  }
  if (template.distance) {
    const { x, y, text: roman } = template.distance;
    items.push(readItem({ id: "distance", kind: "distance", x, y, roman }));
  }
  return [...items.filter(item => item.kind === "route"), ...items.filter(item => item.kind !== "route")];
}

export function templateFor(id, junction) {
  const template = templates[id];
  return { ...template, ...template.layouts[junction] };
}

export const layoutKey = (id, junction) => `${id}/${junction}`;

function readAddedRoad(value) {
  if (value?.kind === "preset") {
    const { template, junction, index } = value.source ?? {};
    if (has(templates, template) && has(junctions, junction) && Number.isInteger(index) &&
        templates[template].layouts[junction].arrows[index]) {
      return { kind: "preset", source: { template, junction, index } };
    }
  }
  if ((value?.kind === "arrow" || value?.kind === "line" || has(specialRoadLabels, value?.kind)) &&
      Array.isArray(value.points) && value.points.length === 2 && value.points.every(point =>
        Array.isArray(point) && point.length === 2 && point.every(coordinate => Number.isFinite(coordinate) && coordinate >= 0 && coordinate <= 10000)) &&
      value.points.some(([x, y]) => x !== value.points[0][0] || y !== value.points[0][1])) {
    return { kind: value.kind, points: value.points };
  }
  const hasWidth = Number.isFinite(value?.width) && value.width > 0;
  if ((value?.kind === "sketch" || value?.kind === "corner") &&
      Array.isArray(value.points) && value.points.length >= 2 && value.points.length <= 80 &&
      value.points.every(point => Array.isArray(point) && point.length === 2 &&
        point.every(coordinate => Number.isFinite(coordinate) && (hasWidth || coordinate >= 0 && coordinate <= 10000))) &&
      value.points.some(([x, y]) => x !== value.points[0][0] || y !== value.points[0][1])) {
    const points = value.points.filter(([x, y], index) => !index || x !== value.points[index - 1][0] || y !== value.points[index - 1][1]);
    const size = hasWidth ? { width: value.width } : {};
    if (value.kind === "corner" && points.length === 3 && hasWidth && Number.isFinite(value.endWidth) && value.endWidth > 0) {
      return { kind: "corner", points, width: value.width, endWidth: value.endWidth };
    }
    return { kind: "sketch", points, curved: points.length > 2,
      ...size,
      ...(value.arc && points.length === 3 ? { arc: true, ...(value.closed ? { closed: true } : {}) } : {}) };
  }
  if (Number.isFinite(value?.x) && Number.isFinite(value?.y)) {
    const { x, y } = value;
    const { kind } = value;
    return kind === "line" || kind === "ring" || has(specialRoadLabels, kind) ? { x, y, kind } : { x, y };
  }
  return { x: 1400, y: 1100 };
}

export function restoreEditor() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    // Storage can be unavailable or contain data from an interrupted session.
  }
  const layouts = {};
  const addedArrows = {};
  const layerOrders = {};
  for (const id of Object.keys(templates)) {
    for (const junction of Object.keys(junctions)) {
      const key = layoutKey(id, junction);
      const arrows = saved?.addedArrows?.[key];
      if (Array.isArray(arrows)) {
        addedArrows[key] = arrows.map(readAddedRoad);
      }
      const order = saved?.layerOrders?.[key];
      if (Array.isArray(order)) layerOrders[key] = [...new Set(order.filter(id => typeof id === "string" && /^[a-z0-9-]+$/.test(id)))];
      const entries = saved?.layouts?.[key];
      if (Array.isArray(entries)) {
        const items = new Map();
        for (const entry of entries) {
          const item = readItem(entry);
          if (item && !items.has(item.id)) items.set(item.id, item);
        }
        const values = [...items.values()];
        layouts[key] = saved?.layerVersion === 1 ? values : [...values.filter(item => item.kind === "route"), ...values.filter(item => item.kind !== "route")];
      } else if (junction === "cross" && saved?.values?.[id]) {
        layouts[key] = starterItems(templateFor(id, junction), saved.values[id]);
      }
    }
  }
  return {
    id: has(templates, saved?.id) ? saved.id : "advance",
    junction: has(junctions, saved?.junction) ? saved.junction : "cross",
    frame: has(frames, saved?.frame) ? saved.frame : "line",
    boardBlue: has(boardBlues, saved?.boardBlue) ? saved.boardBlue : defaultBoardBlue,
    selected: saved?.values && has(directions, saved.selected) ? `text-${saved.selected}` : text(saved?.selected),
    layouts,
    addedArrows,
    layerOrders,
    layerVersion: 1,
    arrowLengths: saved?.arrowLengths && typeof saved.arrowLengths === "object" ? saved.arrowLengths : {},
    arrowTransforms: saved?.arrowTransforms && typeof saved.arrowTransforms === "object" ? saved.arrowTransforms : {},
    boardSizes: saved?.boardSizes && typeof saved.boardSizes === "object" ? saved.boardSizes : {},
  };
}

export function newItem(kind, items, x, y) {
  const ids = new Set(items.map(item => item.id));
  let index = 1;
  while (ids.has(`${kind}-${index}`)) index++;
  return readItem({
    id: `${kind}-${index}`, kind, x, y,
    place: kind === "roadname" ? "道路通称名" : kind === "expressway" ? "高速道路" : isSingleLineText(kind) ? "テキスト" : "地名",
    roman: kind === "expressway" ? "E32" : "", subtitle: kind === "expressway" ? "EXPWY" : "", route: "national", number: "1", autoSize: kind === "route",
  });
}
