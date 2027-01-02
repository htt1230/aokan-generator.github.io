import { boardBlues, bridgeDefaults, defaultBoardBlue, directions, drawingTextProfiles, expresswayPanel, frames, guidanceTextPresets, isPlainTextFigure, junctions, specialRoadLabels, templates, pictogramPaths } from "./templates.js";
import { shields } from "./route-art.js";
import { isLocalLatin } from "./latin-font.js";
import { routes as dimensionedRoutes, roadnames as dimensionedRoadnames } from "./dimensioned-sign-art.js";

export const storageKey = "aokan-generator:v1";
export const latinFontNames = {
  bold: "Helvetica Neue Bold",
  regular: "Helvetica Regular",
  arial: "Arial Bold",
};
export const minFigureScale = 0.05;
export const hasDistanceDigitStyle = kind => kind === "distance" || kind === "text" || isPlainTextFigure(kind);
export const sizeLimits = { text: [25, 200], label: [25, 200], textbox: [25, 200], enclosure: [25, 200], specimen: [5, Infinity], image: [5, Infinity], route: [50, Infinity], distance: [25, 200], roadname: [25, 200], expressway: [25, 200], noentry: [25, 200], bridge: [25, 200],
  ...Object.fromEntries(Object.keys(pictogramPaths).map(kind => [kind, [10, Infinity]])) };

const has = (object, key) => Object.hasOwn(object, key);
const validLatin = key => has(latinFontNames, key) || isLocalLatin(key);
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

export function normalizeImageCrop(value) {
  const percent = edge => Number.isFinite(value?.[edge]) ? Math.max(0, Math.min(95, Math.round(value[edge] * 10) / 10)) : 0;
  const left = percent("left"), top = percent("top");
  return { left, top, right: Math.min(percent("right"), 95 - left), bottom: Math.min(percent("bottom"), 95 - top) };
}

function readTextBoxStyle(value, item) {
  if (value.boxAutoFit === false) item.boxAutoFit = false;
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
  const validCoordinate = value?.kind === "route" ? Number.isFinite : Number.isSafeInteger;
  if (!value || !has(sizeLimits, value.kind) || typeof value.id !== "string" ||
      !/^[a-z0-9-]+$/.test(value.id) || !validCoordinate(value.x) || !validCoordinate(value.y)) return null;
  const { id, kind, x, y } = value;
  const item = { id, kind, x, y, dx: Number.isFinite(value.dx) ? value.dx : 0, dy: Number.isFinite(value.dy) ? value.dy : 0,
    size: normalizeSize(kind, value.size), hidden: value.hidden === true };
  if (typeof value.textColor === "string" && /^#[0-9a-f]{6}$/i.test(value.textColor)) item.textColor = value.textColor.toLowerCase();
  if (validLatin(value.latinFont)) item.latinFont = value.latinFont;
  if (kind === "text" && validLatin(value.placeLatinFont)) item.placeLatinFont = value.placeLatinFont;
  if (["ja", "ko", "zh-Hans", "zh-Hant", "ru"].includes(value.language)) item.language = value.language;
  if (hasDistanceDigitStyle(kind) && ["thin", "latin"].includes(value.distanceDigitStyle)) {
    item.distanceDigitStyle = value.distanceDigitStyle;
  }
  if (has(drawingTextProfiles, value.drawingTextPreset)) item.drawingTextPreset = value.drawingTextPreset;
  if (item.drawingTextPreset && value.naturalTextWidth === true) item.naturalTextWidth = true;
  if (Number.isFinite(value.figureScale) && value.figureScale >= minFigureScale && value.figureScale !== 1) item.figureScale = value.figureScale;
  if (kind === "enclosure") return { ...readTextBoxStyle(value, item), boxPaddingX: 0, boxPaddingY: 0, boxFillMode: "transparent" };
  if (kind === "specimen" || kind === "image") {
    if (typeof value.image !== "string" || value.image.length > 1500000 ||
        !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value.image) ||
        ![value.imageWidth, value.imageHeight].every(dimension => Number.isFinite(dimension) && dimension > 0)) return null;
    const crop = normalizeImageCrop(value.imageCrop);
    if (Object.values(crop).some(Boolean)) item.imageCrop = crop;
    return { ...item, image: value.image, imageWidth: value.imageWidth, imageHeight: value.imageHeight,
      title: text(value.title, kind === "specimen" ? "PDF標識" : "貼り付け画像") };
  }
  if (kind === "text" || kind === "distance" || kind === "label") item.widthScale = normalizeTextWidth(value.widthScale);
  if (kind === "label" && Number.isFinite(value.addressKanjiWeight)) {
    item.addressKanjiWeight = Math.max(100, Math.min(160, Math.round(value.addressKanjiWeight)));
  }
  if ((kind === "text" || kind === "distance" || kind === "roadname" || isPlainTextFigure(kind)) &&
      Number.isFinite(value.textWeight)) {
    item.textWeight = Math.max(100, Math.min(160, Math.round(value.textWeight)));
  }
  if (isPlainTextFigure(kind)) {
    if (Number.isFinite(value.spacing)) item.spacing = Math.max(-100, Math.min(400, value.spacing));
    if (kind === "textbox") readTextBoxStyle(value, item);
    if (kind === "label" && value.distanceDigits === false) item.distanceDigits = false;
    else if (kind === "label" && (value.distanceDigits === true || /^distance(?:-|$)/.test(id))) item.distanceDigits = true;
    if ((kind === "label" || kind === "distance") && value.distanceUnitRight === true) item.distanceUnitRight = true;
    if (kind === "label" && Number.isFinite(value.distanceUnitScale)) item.distanceUnitScale = Math.max(0.1, Math.min(1, value.distanceUnitScale));
    return { ...item, place: text(value.place) };
  }
  if (kind === "expressway") {
    if (["route", "ic"].includes(value.badgeRole)) item.badgeRole = value.badgeRole;
    if (typeof value.badgeBackground === "string" && /^#[0-9a-f]{6}$/i.test(value.badgeBackground)) item.badgeBackground = value.badgeBackground;
    for (const key of ["badgeWidth", "badgeHeight"]) {
      if (Number.isFinite(value[key]) && value[key] > 0) item[key] = value[key];
    }
    for (const key of Object.keys(expresswayPanel.parts)) {
      const saved = value.badgeParts?.[key];
      if (!saved || typeof saved !== "object") continue;
      const part = readTextBoxStyle(saved, {});
      for (const axis of ["x", "y"]) if (Number.isFinite(saved[axis])) part[axis] = saved[axis];
      if (Number.isFinite(saved.size) && saved.size > 0) part.size = saved.size;
      for (const key of ["widthScale", "heightScale"]) {
        if (Number.isFinite(saved[key])) part[key] = normalizeTextWidth(saved[key]);
      }
      if (Number.isFinite(saved.spacing)) part.spacing = Math.max(-100, Math.min(400, saved.spacing));
      if (validLatin(saved.latinFont)) part.latinFont = saved.latinFont;
      if (saved.hidden === true) part.hidden = true;
      (item.badgeParts ??= {})[key] = part;
    }
  }
  if (kind === "text") {
    if (value.verticalPlace === true) item.verticalPlace = true;
    if (Number.isFinite(value.landmarkWidth) && value.landmarkWidth > 0) item.landmarkWidth = value.landmarkWidth;
    if (Number.isFinite(value.lineGap)) item.lineGap = value.lineGap;
    const japaneseWidth = normalizeTextWidth(value.japaneseWidthScale);
    if (japaneseWidth !== 100) item.japaneseWidthScale = japaneseWidth;
    if (Number.isFinite(value.romanWidthScale)) item.romanWidthScale = normalizeTextWidth(value.romanWidthScale);
  }
  if (kind === "roadname" || kind === "bridge") {
    const angle = kind === "bridge" ? bridgeDefaults.angle : 0;
    if (Number.isFinite(value.roadAngle)) {
      const normalized = (value.roadAngle % 360 + 360) % 360;
      if (normalized !== angle) item.roadAngle = normalized;
    }
  }
  if (kind === "roadname") {
    item.roadnameDrawing = /^119-[abc]$/.test(value.roadnameDrawing ?? "") && has(dimensionedRoadnames, value.roadnameDrawing)
      ? value.roadnameDrawing : "advance-roadname";
    if (value.roadTips === "left" || value.roadTips === "right") item.roadTips = value.roadTips;
    if (Number.isFinite(value.roadLength) && value.roadLength > 0) item.roadLength = value.roadLength;
    if (Number.isFinite(value.roadFlatMargin) && value.roadFlatMargin >= 0) item.roadFlatMargin = value.roadFlatMargin;
  }
  if (kind === "bridge") {
    if (Number.isFinite(value.bridgeLength)) item.bridgeLength = Math.max(bridgeDefaults.minLength, value.bridgeLength);
    if (Number.isFinite(value.bridgeWidth) && value.bridgeWidth > 0) item.bridgeWidth = value.bridgeWidth;
    const { layout, key } = value.bridgeRoad ?? {};
    if (typeof layout === "string" && /^[a-z-]+\/[a-z-]+$/.test(layout) &&
        typeof key === "string" && /^[a-z][a-z0-9-]*$/.test(key)) item.bridgeRoad = { layout, key };
    return item;
  }
  if (kind === "text" || kind === "roadname" || kind === "expressway") return { ...item, place: text(value.place), roman: item.verticalPlace ? "" : text(value.roman),
    subtitle: text(value.subtitle),
    spacing: Number.isFinite(value.spacing) ? Math.max(-100, Math.min(400, value.spacing)) : null };
  if (kind === "distance") {
    if (typeof value.distanceDigits === "boolean") item.distanceDigits = value.distanceDigits;
    if (value.distanceUnitRight === true) item.distanceUnitRight = true;
    if (Number.isFinite(value.distanceUnitScale)) item.distanceUnitScale = Math.max(0.1, Math.min(1, value.distanceUnitScale));
    return { ...item, roman: text(value.roman) };
  }
  if (kind === "noentry" || Object.hasOwn(pictogramPaths, kind)) return item;
  if (value.routeDrawing === "standard" || has(dimensionedRoutes, value.routeDrawing)) item.routeDrawing = value.routeDrawing;
  if (["outer", "inset", "none"].includes(value.routeBorder)) item.routeBorder = value.routeBorder;
  const route = has(shields, value.route) ? value.route : "national";
  const number = normalizeNumber(text(value.number), route);
  const autoSize = value.autoSize === true;
  if (autoSize) item.size = number.length === 1 ? 120 : 100;
  return { ...item, route, number, autoSize };
}

function defaultTextFont(kind) {
  if (kind === "text") return { placeLatinFont: "regular" };
  return isPlainTextFigure(kind) ? { latinFont: "regular" } : {};
}

export function starterItems(template, previous, { randomPlaces = false } = {}) {
  const usedPlaces = new Set();
  const items = (template.items ?? []).map(source => {
    // Preset labels include distances, units and route numbers. Keep their
    // original font inheritance; only the place line gets the lighter face.
    const item = source.kind === "text" && !source.latinFont
      ? { placeLatinFont: "regular", ...source } : source;
    if (!randomPlaces || !item.placeChoices) return readItem(item);
    const choices = item.placeChoices.filter(([place]) => !usedPlaces.has(place));
    const [place, roman] = choices[Math.floor(Math.random() * choices.length)];
    usedPlaces.add(place);
    return readItem({ ...item, place, roman });
  });
  for (const [direction, { x, y, shieldX, shieldY, textSize }] of Object.entries(template.positions)) {
    const defaults = directions[direction];
    const saved = previous?.[direction];
    items.push(readItem({
      id: `text-${direction}`, kind: "text", placeLatinFont: "regular", x, y, size: textSize, dx: saved?.dx, dy: saved?.dy,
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

function splitLegacyTunnelName(entry, layout, alreadySplit) {
  if (entry?.kind !== "text" || !["text-tunnel-name", "text-tunnel-suffix"].includes(entry.id)) return [entry];
  const [name, suffix, nameRoman, suffixRoman] = layout.items ?? [];
  if (suffix?.id !== "text-tunnel-suffix") return [entry];
  const size = normalizeSize("text", entry.size);
  const place = text(entry.place), roman = text(entry.roman);

  function labels(japanese, latin, japaneseValue, latinValue, oldX, oldSize, oldSpacing, oldGap) {
    const position = {
      dx: entry.x - oldX + (entry.dx ?? 0),
      dy: entry.y - 400 + (entry.dy ?? 0),
      hidden: entry.hidden,
      latinFont: entry.latinFont,
    };
    const factor = size / oldSize;
    const width = specific => normalizeTextWidth((entry.widthScale ?? 100) * (specific ?? 100) / 100);
    return [
      { ...japanese, ...position, place: japaneseValue, size: japanese.size * factor,
        widthScale: width(entry.japaneseWidthScale), spacing: japanese.spacing + (entry.spacing ?? oldSpacing) - oldSpacing },
      { ...latin, ...position, place: latinValue, size: latin.size * factor, widthScale: width(entry.romanWidthScale),
        dy: position.dy + ((entry.lineGap ?? oldGap) - oldGap) * size / 100 },
    ];
  }

  const updatedName = value => value === "中山" ? name.place : value;
  const updatedRoman = value => value === "Nakayama" ? nameRoman.place : value;
  if (entry.id === suffix.id) {
    return labels(suffix, suffixRoman, place, roman, 1699, 250 / 3, 25, 72);
  }
  if (alreadySplit) {
    return labels(name, nameRoman, updatedName(place), updatedRoman(roman), 640, 100, 60, 60);
  }

  const placeParts = /^(.*?)(?:<size=83\.333333>トンネル<\/size>|トンネル)$/su.exec(place);
  const romanParts = placeParts && /^(.*?)[ \t]+(Tunnel)$/i.exec(roman);
  const nameLabels = labels(name, nameRoman, updatedName(placeParts?.[1] ?? place),
    updatedRoman(romanParts?.[1] ?? roman), 1150, 100, 60, 60);
  if (!placeParts) return nameLabels;
  return [...nameLabels, ...labels(suffix, suffixRoman, suffix.place, romanParts?.[2] ?? "", 1150, 100, 60, 60)];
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
      const oldDirectionCount = !saved?.directionRoadToolsVersion && junction === "cross"
        ? templates[id].directionLayout?.roads.length : undefined;
      const addedPresetArcs = oldDirectionCount === undefined ? 0 : layout.arrows.length - oldDirectionCount;
      const updatedIndices = index => legacy
        ? legacy[index] ?? [index + layout.arrows.length - legacy.length]
        : [addedPresetArcs && index >= oldDirectionCount ? index + addedPresetArcs : index];
      if ((legacy || addedPresetArcs) && savedTransforms[key]) {
        arrowTransforms[key] = Object.fromEntries(Object.entries(savedTransforms[key]).flatMap(([index, settings]) => {
          const destinations = updatedIndices(Number(index));
          if (!Array.isArray(destinations)) return [];
          return destinations.map(next => [next, legacy && Number(index) === 0 && settings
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
      let entries = saved?.layouts?.[key];
      if (Array.isArray(entries)) {
        if (id === "drawing-sapporo-address" && junction === "cross") {
          const legacyAddress = entries.find(entry => entry?.id === "address" && entry.kind === "label");
          const directions = /^([北南東西][0-9０-９]{1,2})[ \t　]*([北南東西][0-9０-９]{1,2})$/u.exec(legacyAddress?.place ?? "");
          if (directions && !entries.some(entry => entry?.id === "address-left" || entry?.id === "address-right")) {
            const labels = layout.items.map((item, index) => ({
              ...legacyAddress, ...item, place: directions[index + 1],
              dx: item.dx + (legacyAddress.dx ?? 0) + (legacyAddress.x ?? 600) - 600,
              dy: (legacyAddress.dy ?? 0) + (legacyAddress.y ?? 150) - 150,
              size: item.size * normalizeSize("label", legacyAddress.size) / 132,
              figureScale: item.figureScale * (legacyAddress.figureScale ?? 1),
            }));
            entries = entries.flatMap(entry => entry === legacyAddress ? labels : [entry]);
            if (layerOrders[key]) {
              layerOrders[key] = layerOrders[key].flatMap(itemId => itemId === "address" ? labels.map(item => item.id) : [itemId]);
            }
          } else if (legacyAddress) {
            entries = entries.map(entry => entry === legacyAddress
              ? { ...entry, drawingTextPreset: "drawing-sapporo-address/address" }
              : entry);
          }
        }
        if (id === "drawing-tunnel-name-b74" && saved.tunnelTextItemsVersion !== 2) {
          entries = entries.flatMap(entry => splitLegacyTunnelName(entry, layout, saved.tunnelTextItemsVersion === 1));
        }
        const items = new Map();
        for (let entry of entries) {
          const landmark = templates[id].capsuleModule && entry?.id === "place-name" &&
            layout.items?.find(item => item.id === "text-landmark");
          if (landmark) {
            const defaultName = !entry.place || entry.place === "地名";
            entry = { ...landmark, place: defaultName ? landmark.place : entry.place,
              roman: defaultName ? landmark.roman : "", dx: entry.dx, dy: entry.dy, hidden: entry.hidden };
          }
          if (id === "drawing-roadside-station-b76" && entry?.id === "roadside-station-place") {
            const field = layout.items.find(item => item.id === "text-roadside-station-place");
            const place = entry.place === "地名" ? field.place : entry.place;
            entry = { ...field, place, roman: place === field.place ? field.roman : "",
              dx: entry.dx, dy: entry.dy, hidden: entry.hidden, latinFont: entry.latinFont };
          }
          const initial = entry && layout.items?.find(item => item.id === entry.id);
          if (initial?.drawingTextPreset && entry.kind === initial.kind) {
            entry = { ...entry, drawingTextPreset: initial.drawingTextPreset };
          }
          if (templates[id].plateArtwork && entry?.id === "route-color-panel") continue;
          if (templates[id].roadnameBase && entry?.id === "street-name" && entry.kind === "roadname") {
            const field = layout.items.find(item => item.id === "text-street-name");
            const sample = entry.place === "青山通り" && (!entry.roman || entry.roman === "Aoyama-dori");
            entry = { ...field, dx: entry.dx, dy: entry.dy, hidden: entry.hidden, latinFont: entry.latinFont,
              place: sample ? field.place : entry.place, roman: sample ? field.roman : entry.roman };
          }
          if (id === "drawing-119-c" && entry?.id === "text-street-name" && entry.kind === "text") {
            const field = layout.items?.find(item => item.id === entry.id);
            if (field) entry = { ...entry, verticalPlace: true, roman: "",
              place: !saved.sampleLabelsVersion && entry.place === "地名" ? field.place : entry.place };
          }
          if (!saved.sampleLabelsVersion && id === "drawing-roadside-station-b76" &&
              entry?.id === "roadside-station-distance" && entry.place === "2km") {
            entry = { ...entry, place: "2Km" };
          }
          if (!saved.roadsideTitleMarkupVersion && id === "drawing-roadside-station-b76" &&
              initial?.id === "roadside-station-title" && entry.place === "道の駅") {
            entry = { ...entry, place: initial.place };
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
          if (templates[id].distanceLayout && initial) {
            if (id === "drawing-106-a-3r-2200" && entry.kind === initial.kind) {
              const oldY = { "text-north": 115, "text-middle": 650, "text-south": 1185,
                "distance-1": 265, "distance-2": 800, "distance-3": 1335, "route-national": 965 };
              if (entry.y === oldY[entry.id]) entry = { ...entry, y: initial.y };
            }
            if (entry.kind === "text" && !entry.landmarkWidth) {
              entry = { ...entry, x: initial.x, y: initial.y, landmarkWidth: initial.landmarkWidth,
                lineGap: entry.lineGap === 60 ? initial.lineGap : entry.lineGap ?? initial.lineGap };
            }
            if (entry.kind === "label" && initial.distanceUnitRight &&
                (entry.x === templates[id].width - 155 || (id === "drawing-route-confirmation" && entry.x === 2575))) {
              entry = { ...entry, x: initial.x, y: initial.y };
            }
            if (entry.id === "route-national" && entry.x === 355) {
              entry = { ...entry, x: initial.x, y: initial.y, figureScale: initial.figureScale };
            }
          }
          if (id === "drawing-118-c" && initial?.routeDrawing === "118-c" && entry.routeDrawing === "118-c" &&
              (Math.abs(entry.x - 569.1282) < 0.01 || Math.abs(entry.x - 630.8742) < 0.01)) {
            entry = { ...entry, x: initial.x, y: initial.y };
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
  const junction = templateJunction(id, saved?.junction);
  let selected = saved?.values && has(directions, saved.selected) ? `text-${saved.selected}` : text(saved?.selected);
  if (id === "drawing-sapporo-address" && selected === "address" &&
      layouts[layoutKey(id, junction)]?.some(item => item.id === "address-left")) {
    selected = "address-left";
  }
  return {
    ...(typeof saved?.projectName === "string" && saved.projectName.trim() ? { projectName: saved.projectName } : {}),
    ...(typeof saved?.projectId === "string" && /^[a-f0-9]{32}$/.test(saved.projectId) ? { projectId: saved.projectId } : {}),
    id,
    junction,
    frame: has(frames, saved?.frame) ? saved.frame : "line",
    boardBlue: has(boardBlues, saved?.boardBlue) ? saved.boardBlue : defaultBoardBlue,
    ...(Number.isSafeInteger(saved?.japaneseFont) && saved.japaneseFont > 0 ? { japaneseFont: saved.japaneseFont } : {}),
    latinFont: validLatin(saved?.latinFont) ? saved.latinFont : "bold",
    selected,
    layouts,
    addedArrows,
    layerOrders,
    textPresets,
    layerVersion: 1,
    drawingRoadVersion: 1,
    directionRoadToolsVersion: 1,
    enclosureVersion: 1,
    tunnelTextItemsVersion: 2,
    sampleLabelsVersion: 1,
    roadsideTitleMarkupVersion: 1,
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
    id: `${kind}-${index}`, kind, x, y, ...defaultTextFont(kind),
    place: kind === "roadname" ? "道路通称名" : kind === "expressway" ? "高速道路" : isPlainTextFigure(kind) ? "テキスト" : "地名",
    roman: kind === "expressway" ? "E32" : kind === "distance" ? "300m" : "",
    subtitle: kind === "expressway" ? "EXPWY" : "", route: "national", number: "1", autoSize: kind === "route",
    ...properties,
  });
}
