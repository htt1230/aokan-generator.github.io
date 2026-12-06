import { boardBlues, bridgeDefaults, defaultBoardBlue, directions, expresswayPanel, frames, guidanceTextPresets, isPlainTextFigure, junctions, specialRoadLabels, templates, pictogramPaths } from "./templates.js";
import { shields } from "./route-art.js";
import { drawingRoadnames } from "./standard-contours.js";
import { routes as dimensionedRoutes, roadnames as dimensionedRoadnames } from "./dimensioned-sign-art.js";

export const storageKey = "aokan-generator:v1";
export const latinFontNames = {
  bold: "Helvetica Neue Bold",
  regular: "Helvetica Regular",
  arial: "Arial Bold",
};
export const minFigureScale = 0.05;
export const sizeLimits = { text: [25, 200], label: [25, 200], textbox: [25, 200], enclosure: [25, 200], specimen: [5, Infinity], route: [50, Infinity], distance: [25, 200], roadname: [25, 200], expressway: [25, 200], noentry: [25, 200], bridge: [25, 200],
  ...Object.fromEntries(Object.keys(pictogramPaths).map(kind => [kind, [10, Infinity]])) };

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
  const isDrawingRoute = value?.kind === "route" && has(dimensionedRoutes, value.routeDrawing);
  const validCoordinate = isDrawingRoute ? Number.isFinite : Number.isSafeInteger;
  if (!value || !has(sizeLimits, value.kind) || typeof value.id !== "string" ||
      !/^[a-z0-9-]+$/.test(value.id) || !validCoordinate(value.x) || !validCoordinate(value.y)) return null;
  const { id, kind, x, y } = value;
  const item = { id, kind, x, y, dx: Number.isFinite(value.dx) ? value.dx : 0, dy: Number.isFinite(value.dy) ? value.dy : 0,
    size: normalizeSize(kind, value.size), hidden: value.hidden === true };
  if (has(latinFontNames, value.latinFont)) item.latinFont = value.latinFont;
  if (Number.isFinite(value.figureScale) && value.figureScale >= minFigureScale && value.figureScale !== 1) item.figureScale = value.figureScale;
  if (kind === "enclosure") return { ...readTextBoxStyle(value, item), boxPaddingX: 0, boxPaddingY: 0, boxFillMode: "transparent" };
  if (kind === "specimen") {
    if (typeof value.image !== "string" || value.image.length > 1500000 ||
        !/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value.image) ||
        ![value.imageWidth, value.imageHeight].every(dimension => Number.isFinite(dimension) && dimension > 0)) return null;
    return { ...item, image: value.image, imageWidth: value.imageWidth, imageHeight: value.imageHeight, title: text(value.title, "PDF標識") };
  }
  if (kind === "text" || kind === "distance" || kind === "label") item.widthScale = normalizeTextWidth(value.widthScale);
  if (isPlainTextFigure(kind)) {
    if (kind === "textbox") readTextBoxStyle(value, item);
    if (kind === "label" && value.distanceDigits === false) item.distanceDigits = false;
    else if (kind === "label" && (value.distanceDigits === true || /^distance(?:-|$)/.test(id))) item.distanceDigits = true;
    if ((kind === "label" || kind === "distance") && value.distanceUnitRight === true) item.distanceUnitRight = true;
    if (kind === "label" && Number.isFinite(value.distanceUnitScale)) item.distanceUnitScale = Math.max(0.1, Math.min(1, value.distanceUnitScale));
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
    if (Number.isFinite(value.landmarkWidth) && value.landmarkWidth > 0) item.landmarkWidth = value.landmarkWidth;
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
    if (has(drawingRoadnames, value.roadnameDrawing) || has(dimensionedRoadnames, value.roadnameDrawing)) item.roadnameDrawing = value.roadnameDrawing;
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
  if (kind === "distance") {
    if (typeof value.distanceDigits === "boolean") item.distanceDigits = value.distanceDigits;
    if (value.distanceUnitRight === true) item.distanceUnitRight = true;
    if (Number.isFinite(value.distanceUnitScale)) item.distanceUnitScale = Math.max(0.1, Math.min(1, value.distanceUnitScale));
    return { ...item, roman: text(value.roman) };
  }
  if (kind === "noentry" || Object.hasOwn(pictogramPaths, kind)) return item;
  if (has(dimensionedRoutes, value.routeDrawing)) item.routeDrawing = value.routeDrawing;
  const route = has(shields, value.route) ? value.route : "national";
  const number = normalizeNumber(text(value.number), route);
  const autoSize = value.autoSize === true;
  if (autoSize) item.size = number.length === 1 ? 120 : 100;
  return { ...item, route, number, autoSize };
}

export function starterItems(template, previous) {
  const items = (template.items ?? []).map(readItem);
  for (const [direction, { x, y, shieldX, shieldY, textSize }] of Object.entries(template.positions)) {
    const defaults = directions[direction];
    const saved = previous?.[direction];
    items.push(readItem({
      id: `text-${direction}`, kind: "text", x, y, size: textSize, dx: saved?.dx, dy: saved?.dy,
      place: text(saved?.place, defaults.place), roman: text(saved?.roman, defaults.roman),
    }));
    if (template.routeMarkers === false || saved?.route === "none") continue;
    items.push(readItem({
      id: `route-${direction}`, kind: "route", x: shieldX, y: shieldY, size: saved?.numberSize,
      autoSize: !saved || !Number.isFinite(saved.numberSize),
      route: has(shields, saved?.route) ? saved.route : defaults.route,
      number: text(saved?.number, defaults.number),
    }));
  }
  if (template.distance) {
    const { x, y, text: roman, ...distanceOptions } = template.distance;
    items.push(readItem({ id: "distance", kind: "distance", x, y, roman, ...distanceOptions }));
  }
  return [...items.filter(item => item.kind === "route"), ...items.filter(item => item.kind !== "route")];
}

export function templateFor(id, junction) {
  const template = templates[id];
  return { ...template, ...template.layouts[templateJunction(id, junction)] };
}

export const templateJunction = (id, junction) =>
  has(templates[id].layouts, junction) ? junction : has(templates[id].layouts, "cross") ? "cross" : "blank";

export const layoutKey = (id, junction) => `${id}/${junction}`;

function centerOfFigure(points) {
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

function migrateDrawingTransform(layout, index, settings) {
  const [x, y] = centerOfFigure(layout.arrows[index]);
  const [cx, cy] = layout.legacyPivot;
  const angle = (Number.isFinite(settings.angle) ? settings.angle : 0) * Math.PI / 180;
  const scale = Number.isFinite(settings.size) ? settings.size / 100 : 1;
  const dx = Number.isFinite(settings.dx) ? settings.dx : 0;
  const dy = Number.isFinite(settings.dy) ? settings.dy : 0;
  return { ...settings, dx: dx + cx - x + scale * ((x - cx) * Math.cos(angle) - (y - cy) * Math.sin(angle)),
    dy: dy + cy - y + scale * ((x - cx) * Math.sin(angle) + (y - cy) * Math.cos(angle)) };
}

function readAddedRoad(value) {
  const hasWidth = Number.isFinite(value?.width) && value.width > 0;
  if (value?.kind === "preset") {
    const { template, junction, index } = value.source ?? {};
    if (has(templates, template) && has(junctions, junction) && Number.isInteger(index) &&
        templates[template].layouts[junction]?.arrows[index]) {
      return { kind: "preset", source: { template, junction, index } };
    }
  }
  if ((value?.kind === "arrow" || value?.kind === "landmark-arrow" || value?.kind === "line" || has(specialRoadLabels, value?.kind)) &&
      Array.isArray(value.points) && value.points.length === 2 && value.points.every(point =>
        Array.isArray(point) && point.length === 2 && point.every(coordinate => Number.isFinite(coordinate) && (hasWidth || coordinate >= 0 && coordinate <= 10000))) &&
      value.points.some(([x, y]) => x !== value.points[0][0] || y !== value.points[0][1])) {
    return { kind: value.kind, points: value.points, ...(hasWidth ? { width: value.width } : {}) };
  }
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

export function restoreEditor(saved) {
  if (saved === undefined) {
    try {
      saved = JSON.parse(localStorage.getItem(storageKey));
    } catch {
      // Storage can be unavailable or contain data from an interrupted session.
    }
  }
  const layouts = {};
  const addedArrows = {};
  const layerOrders = {};
  const textPresets = {};
  const savedTransforms = saved?.arrowTransforms && typeof saved.arrowTransforms === "object" ? saved.arrowTransforms : {};
  const arrowTransforms = { ...savedTransforms };
  const oldDrawing = saved?.drawingRoadVersion !== 1;
  for (const id of Object.keys(templates)) {
    for (const junction of Object.keys(templates[id].layouts)) {
      const key = layoutKey(id, junction);
      const layout = templates[id].layouts[junction];
      const legacy = oldDrawing ? layout.legacyParts : undefined;
      const updatedIndices = index => legacy
        ? legacy[index] ?? [index + layout.arrows.length - legacy.length]
        : [index];
      if (legacy && savedTransforms[key]) {
        arrowTransforms[key] = Object.fromEntries(Object.entries(savedTransforms[key]).flatMap(([index, settings]) => {
          const destinations = updatedIndices(Number(index));
          if (!Array.isArray(destinations)) return [];
          return destinations.map(next => [next, Number(index) === 0 && settings
            ? migrateDrawingTransform(layout, next, settings) : settings]);
        }));
      }
      const preset = saved?.textPresets?.[key];
      if (typeof preset === "string" && has(guidanceTextPresets, preset)) textPresets[key] = preset;
      const arrows = saved?.addedArrows?.[key];
      if (Array.isArray(arrows)) {
        addedArrows[key] = arrows.map(arrow => {
          const source = arrow?.source;
          const oldParts = oldDrawing && templates[source?.template]?.layouts[source?.junction]?.legacyParts;
          const mapped = oldParts?.[source?.index];
          return readAddedRoad(arrow?.kind === "preset" && Array.isArray(mapped)
            ? { ...arrow, source: { ...source, index: mapped[0] } } : arrow);
        });
      }
      const order = saved?.layerOrders?.[key];
      if (Array.isArray(order)) layerOrders[key] = [...new Set(order.filter(id => typeof id === "string" && /^[a-z0-9-]+$/.test(id)).flatMap(id => {
        const index = /^arrow-(\d+)$/.exec(id);
        if (!index) return [id];
        const destinations = updatedIndices(Number(index[1]));
        return typeof destinations === "string" ? [destinations] : destinations.map(next => `arrow-${next}`);
      }))];
      const entries = saved?.layouts?.[key];
      if (Array.isArray(entries)) {
        const items = new Map();
        for (let entry of entries) {
          const landmark = templates[id].capsuleModule && entry?.id === "place-name" &&
            layout.items?.find(item => item.id === "text-landmark");
          if (landmark) {
            const defaultName = !entry.place || entry.place === "地名";
            entry = { ...landmark, place: defaultName ? landmark.place : entry.place,
              roman: defaultName ? landmark.roman : "", dx: entry.dx, dy: entry.dy, hidden: entry.hidden };
          }
          const initial = entry && layout.items?.find(item => item.id === entry.id);
          if (templates[id].plateArtwork && entry?.id === "route-color-panel") continue;
          if (id === "drawing-119-b" && entry?.id === "street-name" &&
              entry.place === "青山通り" && entry.roman === "Aoyama-dori") {
            entry = { ...entry, place: "地名", roman: "Romaji" };
          }
          if (initial?.routeDrawing && !entry.routeDrawing) {
            entry = { ...entry, routeDrawing: initial.routeDrawing, x: initial.x, y: initial.y,
              size: entry.size === 55 || entry.size === 82.5 ? initial.size ?? 100 : entry.size };
          }
          if (has(dimensionedRoadnames, initial?.roadnameDrawing) && !entry.roadnameDrawing) {
            entry = { ...entry, roman: entry.roman || initial.roman, roadnameDrawing: initial.roadnameDrawing };
          }
          if (initial?.distanceUnitRight) entry = { ...entry, distanceUnitRight: true };
          if (initial?.distanceDigits === false ||
              (entry?.kind === "distance" && entry.id === "distance" && templates[id].distance?.distanceDigits === false)) {
            entry = { ...entry, distanceDigits: false };
          }
          if (id === "drawing-106-a-b22" && !entry.dx && !entry.dy) {
            if (entry.id === "route-national" && entry.x === 355 && entry.y === 770) entry = { ...entry, y: 700 };
            if (["text-north", "text-south"].includes(entry.id) && entry.x === 1045) entry = { ...entry, x: 1275 };
            if (["distance-north", "distance-south"].includes(entry.id) && entry.x === 2095) entry = { ...entry, x: 2045 };
          }
          if (!initial && templates[id].drawingPage && entry?.kind === "textbox" && !entry.place?.trim() &&
              /^(?:destination-(?:north|south)-|name-cell-|name-rule$|distance-cell$|symbol-frame$|tunnel-(?:name-|distance-|lower-|entry-lamp$|mouth$)|radio-symbol-frame$|roadside-station-icon-frame$|chain-symbol-cell$)/.test(entry.id)) continue;
          const legacyIndex = initial && legacy ? legacy.indexOf(entry.id) : -1;
          const oldShape = initial && savedTransforms[key]?.[legacyIndex];
          const item = readItem(legacyIndex >= 0 && initial && initial.kind !== entry.kind
            ? { ...initial, dx: entry.dx, dy: entry.dy, hidden: entry.hidden || oldShape?.hidden || oldShape?.layerHidden,
              figureScale: entry.figureScale, ...(initial.kind === "route" ? { number: entry.place } : { place: entry.place }) }
            : initial?.roadnameDrawing && !entry.roadnameDrawing ? { ...entry, roadnameDrawing: initial.roadnameDrawing } : entry);
          if (item && !items.has(item.id)) items.set(item.id, item);
        }
        if (!saved.enclosureVersion) {
          for (const [index, spec] of layout.arrowSpecs.entries()) {
            const initial = spec.replacement && layout.items?.find(item => item.id === spec.replacement);
            if (!initial || items.has(initial.id)) continue;
            const previous = arrowTransforms[key]?.[index];
            items.set(initial.id, readItem({ ...initial, dx: previous?.dx, dy: previous?.dy,
              figureScale: Number.isFinite(previous?.size) ? previous.size / 100 : 1,
              hidden: previous?.hidden || previous?.layerHidden }));
          }
        }
        for (const [itemId, item] of items) {
          if (item.kind !== "landmark-arrow") continue;
          const roads = addedArrows[key] ??= [];
          const index = layout.arrows.length + roads.length;
          const width = item.size * (item.figureScale ?? 1);
          const x = item.x + item.dx, y = item.y + item.dy;
          const halfSpan = 0.65 * width;
          roads.push({ kind: "landmark-arrow", points: [[x - halfSpan, y], [x + halfSpan, y]], width });
          if (item.hidden) arrowTransforms[key] = { ...arrowTransforms[key], [index]: { layerHidden: true } };
          if (layerOrders[key]) layerOrders[key] = layerOrders[key].map(id => id === itemId ? `arrow-${index}` : id);
          items.delete(itemId);
        }
        const values = [...items.values()];
        layouts[key] = saved?.layerVersion === 1 ? values : [...values.filter(item => item.kind === "route"), ...values.filter(item => item.kind !== "route")];
      } else if (junction === "cross" && saved?.values?.[id]) {
        layouts[key] = starterItems(templateFor(id, junction), saved.values[id]);
      }
    }
  }
  const id = has(templates, saved?.id) ? saved.id : "advance";
  return {
    ...(typeof saved?.projectName === "string" && saved.projectName.trim() ? { projectName: saved.projectName } : {}),
    id,
    junction: templateJunction(id, saved?.junction),
    frame: has(frames, saved?.frame) ? saved.frame : "line",
    boardBlue: has(boardBlues, saved?.boardBlue) ? saved.boardBlue : defaultBoardBlue,
    latinFont: has(latinFontNames, saved?.latinFont) ? saved.latinFont : "bold",
    selected: saved?.values && has(directions, saved.selected) ? `text-${saved.selected}` : text(saved?.selected),
    layouts,
    addedArrows,
    layerOrders,
    textPresets,
    layerVersion: 1,
    drawingRoadVersion: 1,
    enclosureVersion: 1,
    arrowLengths: saved?.arrowLengths && typeof saved.arrowLengths === "object" ? saved.arrowLengths : {},
    arrowTransforms,
    boardSizes: saved?.boardSizes && typeof saved.boardSizes === "object" ? saved.boardSizes : {},
  };
}

export function newItem(kind, items, x, y, properties = {}) {
  const ids = new Set(items.map(item => item.id));
  let index = 1;
  while (ids.has(`${kind}-${index}`)) index++;
  return readItem({
    id: `${kind}-${index}`, kind, x, y,
    place: kind === "roadname" ? "道路通称名" : kind === "expressway" ? "高速道路" : isPlainTextFigure(kind) ? "テキスト" : "地名",
    roman: kind === "expressway" ? "E32" : kind === "distance" ? "300m" : "",
    subtitle: kind === "expressway" ? "EXPWY" : "", route: "national", number: "1", autoSize: kind === "route",
    ...properties,
  });
}
