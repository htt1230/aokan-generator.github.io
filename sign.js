import { board, bridgeDefaults, defaultLineGap, defaultRoadFlatMargin, expresswayPanel, frames, isSingleLineText, textBoxDefaults } from "./templates.js";
import { shields } from "./route-art.js";
import { curvedRoadPath } from "./road-drawing.js";
import { arrowEnds } from "./arrow-snap.js";

const namespace = "http://www.w3.org/2000/svg";
const xlink = "http://www.w3.org/1999/xlink";
const shieldScale = 2 / 3;
const shieldBorderWidth = 12; // Preserve the national route border width in millimetres.
const shieldClearance = 15; // Millimetres of board color beyond the white border.
const roadJointTolerance = 0.2; // Includes rounding in the editor's snapped coordinates.
const alphanumeric = /[\p{Script=Latin}\p{Decimal_Number}]/u;
const han = /\p{Script=Han}/u;
const kanjiWidth = 0.95;
const shortKanjiSpacing = 105;
const longKanjiSpacing = 20;

export function usesLatinFont(items) {
  return items.some(({ place, roman, number, subtitle }) => alphanumeric.test(place ?? "") || roman?.trim() || subtitle?.trim() || number);
}

export function svgNode(tag, attributes = {}, children = []) {
  const element = document.createElementNS(namespace, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  element.append(...children);
  return element;
}

function positionPath(path, dx, dy = 0, scaleX = 1) {
  for (const command of path.commands) {
    for (const key of ["x", "x1", "x2"]) {
      if (key in command) command[key] = command[key] * scaleX + dx;
    }
    for (const key of ["y", "y1", "y2"]) {
      if (key in command) command[key] += dy;
    }
  }
  return path;
}

function line(font, value, x, y, height, reference, { mixedLatin, placeName = false, fromTop = false, centered = false, spacing = null, width = 1 } = {}) {
  if (!font || !value) return null;
  const kanjiSpacing = spacing ?? ([...value].filter(char => han.test(char)).length >= 3 ? longKanjiSpacing : shortKanjiSpacing);
  const runs = [];
  for (const character of value) {
    const latin = mixedLatin && alphanumeric.test(character);
    const face = latin ? mixedLatin : font;
    const sample = latin ? "H" : reference;
    const kanji = placeName && han.test(character);
    const previous = runs.at(-1);
    if (!kanji && previous?.face === face && previous.sample === sample && !previous.kanji) previous.value += character;
    else runs.push({ value: character, face, sample, kanji });
  }
  const path = font.getPath("", 0, 0, 1);
  let cursor = 0;
  runs.forEach(({ face, sample, value, kanji }, i) => {
    const box = face.charToGlyph(sample).getPath(0, 0, face.unitsPerEm).getBoundingBox();
    const size = height * face.unitsPerEm / (box.y2 - box.y1);
    const scaleX = kanji ? kanjiWidth : 1;
    path.extend(positionPath(face.getPath(value, 0, 0, size), cursor, 0, scaleX));
    cursor += face.getAdvanceWidth(value, size) * scaleX;
    if (kanji && runs[i + 1]?.kanji) cursor += kanjiSpacing * height / 300;
  });
  if (!path.commands.length) return null;
  const { x1, x2, y1, y2 } = path.getBoundingBox();
  const originY = centered ? y - (y1 + y2) / 2 : fromTop ? y - y1 : y;
  positionPath(path, x - (x1 + x2) / 2 * width, originY, width);
  return { path: path.toPathData(3), box: path.getBoundingBox() };
}

function combine(boxes) {
  if (!boxes.length) return null;
  return {
    x1: Math.min(...boxes.map(box => box.x1)),
    y1: Math.min(...boxes.map(box => box.y1)),
    x2: Math.max(...boxes.map(box => box.x2)),
    y2: Math.max(...boxes.map(box => box.y2)),
  };
}

function moved(box, dx, dy) {
  return { x1: box.x1 + dx, x2: box.x2 + dx, y1: box.y1 + dy, y2: box.y2 + dy };
}

function outsetBox({ x1, y1, x2, y2 }, amount) {
  return { x1: x1 - amount, y1: y1 - amount, x2: x2 + amount, y2: y2 + amount };
}

function textBoxGeometry(item, ink, scale) {
  const { x, y } = item;
  const border = (item.boxBorderWidth ?? textBoxDefaults.borderWidth) * scale;
  const outer = (item.boxOuterWidth ?? textBoxDefaults.outerWidth) * scale;
  const gap = (item.boxOuterGap ?? textBoxDefaults.outerGap) * scale;
  const paddingX = (item.boxPaddingX ?? textBoxDefaults.paddingX) * scale;
  const paddingY = (item.boxPaddingY ?? textBoxDefaults.paddingY) * scale;
  const halfWidth = Math.max((item.boxWidth ?? textBoxDefaults.width) * scale / 2, (ink ? ink.box.x2 - x : 0) + paddingX + border);
  const halfHeight = Math.max((item.boxHeight ?? textBoxDefaults.height) * scale / 2, (ink ? ink.box.y2 - y : 0) + paddingY + border);
  const bounds = { x1: x - halfWidth, y1: y - halfHeight, x2: x + halfWidth, y2: y + halfHeight };
  return { bounds, border, outer, gap };
}

function textBoxBounds(box) {
  return outsetBox(box.bounds, box.outer ? box.outer + box.gap : 0);
}

function expresswayGeometry(item, japanese, latin, scale, missing) {
  const { x, y, dx, dy } = item;
  const cy = y - 65 * scale;
  const unsupported = new Set();
  const parts = Object.fromEntries(Object.entries(expresswayPanel.parts).map(([key, profile]) => {
    const saved = item.badgeParts?.[key];
    const partScale = (saved?.size ?? 100) / 100 * scale;
    const style = { ...profile.style, ...saved, x: x + (saved?.x ?? profile.x) * scale, y: cy + (saved?.y ?? profile.y) * scale };
    const value = (item[profile.field] ?? "").trim();
    const name = key === "name";
    const ink = line(name ? japanese : latin, value, style.x, style.y, profile.height * partScale, name ? "国" : "H",
      { centered: true, mixedLatin: name ? latin : undefined, placeName: name, spacing: item.spacing });
    missing(value, char => name && !alphanumeric.test(char) ? japanese : latin).forEach(char => unsupported.add(char));
    const box = textBoxGeometry(style, ink, partScale);
    return [key, { style, ink, box, rounded: (profile.rounded ?? 0) * partScale }];
  }));
  const inkWidth = key => parts[key].ink ? (parts[key].ink.box.x2 - parts[key].ink.box.x1) * 50 / (item.badgeParts?.[key]?.size ?? 100) : 0;
  const automaticWidth = 2 * Math.max(expresswayPanel.width * scale / 2, inkWidth("name") + inkWidth("code") + 196 * scale,
    inkWidth("subtitle") + 126 * scale);
  const width = item.badgeWidth ? item.badgeWidth * scale : automaticWidth;
  const height = (item.badgeHeight ?? expresswayPanel.height) * scale;
  const stroke = Math.min(expresswayPanel.border * scale, width / 4, height / 4);
  const bounds = { x1: x - width / 2, y1: cy - height / 2, x2: x + width / 2, y2: cy + height / 2 };
  return { lines: [], bounds, box: moved(bounds, dx, dy), unsupported: [...unsupported], visible: true,
    expressway: { bounds, interior: outsetBox(bounds, -stroke), stroke, parts } };
}

function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

function routeGeometry(item, latin) {
  const { x, y, dx, dy, route, number, size } = item;
  const shield = shields[route];
  const [cx, cy] = shield.center;
  const left = x - cx * shieldScale;
  const top = y - cy * shieldScale;
  const points = shield.outline.map(([px, py]) => [left + px * shieldScale, top + py * shieldScale]);
  const padding = shieldBorderWidth / 2 + shieldClearance;
  const bounds = {
    x1: Math.min(...points.map(point => point[0])) - padding,
    y1: Math.min(...points.map(point => point[1])) - padding,
    x2: Math.max(...points.map(point => point[0])) + padding,
    y2: Math.max(...points.map(point => point[1])) + padding,
  };
  let digit = null;
  if (latin && number) {
    const count = number.length;
    const center = shield.numberCenterY - (count >= 3 && route === "national" ? 42 : 0);
    const create = height => {
      const result = line(latin, number, x, top + (center + height / 2) * shieldScale, height * shieldScale, "0");
      return result;
    };
    let height = shield.digitHeights[count - 1];
    if (count >= 3) {
      let low = 0, high = 400;
      for (let i = 0; i < 18; i++) {
        const mid = (low + high) / 2;
        const box = create(mid).box;
        const margin = shieldBorderWidth / 2 + 8;
        const corners = [[box.x1 - margin, box.y1 - margin], [box.x2 + margin, box.y1 - margin],
          [box.x1 - margin, box.y2 + margin], [box.x2 + margin, box.y2 + margin]];
        if (corners.every(([px, py]) => insidePolygon(px, py, points))) low = mid;
        else high = mid;
      }
      height = low;
    }
    digit = create(height * size / 100);
  }
  return {
    bounds: digit ? combine([bounds, digit.box]) : bounds,
    lines: digit ? [digit] : [],
    shield: {
      transform: `translate(${left} ${top}) scale(${shieldScale})`,
      points: points.map(([px, py]) => [px + dx, py + dy]), padding,
    },
    visible: true, unsupported: [],
  };
}

function baseGeometryFor(item, japanese, latin, linkedBridgeSpan) {
  const { kind, x, y, dx, dy, size, place = "", roman = "" } = item;
  if (kind === "route") {
    const geometry = routeGeometry(item, latin);
    return { ...geometry, box: moved(geometry.bounds, dx, dy) };
  }
  const scale = size / 100;
  if (kind === "bridge") {
    const length = linkedBridgeSpan === undefined ? (item.bridgeLength ?? bridgeDefaults.length) * scale
      : linkedBridgeSpan / (item.figureScale ?? 1);
    const width = (item.bridgeWidth ?? bridgeDefaults.width) * scale;
    const bridge = bridgeGeometry(x, y, length, width, scale);
    const { radius } = bridge;
    const bounds = { x1: x - length / 2, x2: x + length / 2, y1: y - radius, y2: y + radius };
    return { lines: [], bounds, box: moved(bounds, dx, dy), unsupported: [], visible: true,
      bridge };
  }
  if (kind === "noentry") {
    const radius = 150 * scale;
    const bounds = { x1: x - radius, x2: x + radius, y1: y - radius, y2: y + radius };
    return { lines: [], bounds, box: moved(bounds, dx, dy), visible: true, unsupported: [],
      noEntryTransform: `translate(${bounds.x1} ${bounds.y1}) scale(${3 * scale})` };
  }
  const missing = (value, faceFor) => [...value].filter(char => {
    const face = faceFor(char);
    return face && !face.charToGlyphIndex(char);
  });
  if (isSingleLineText(kind)) {
    const value = place.trim();
    const latinOnly = /^[\x20-\x7e]+$/.test(value) && alphanumeric.test(value);
    const ink = line(latinOnly ? latin : japanese, value, x, y, 150 * scale, latinOnly ? "H" : "国",
      { mixedLatin: latinOnly ? undefined : latin, centered: true, width: (item.widthScale ?? 100) / 100 });
    const textBox = kind === "textbox" ? textBoxGeometry(item, ink, scale) : null;
    const bounds = textBox ? textBoxBounds(textBox)
      : ink?.box ?? { x1: x - 85 * scale, y1: y - 75 * scale, x2: x + 85 * scale, y2: y + 75 * scale };
    const unsupported = [...new Set(missing(value, char => latinOnly || alphanumeric.test(char) ? latin : japanese))];
    const visible = Boolean(ink || (textBox && (item.boxFillMode !== "transparent" || textBox.border || textBox.outer)));
    return { lines: ink ? [ink] : [], bounds, box: moved(bounds, dx, dy), unsupported, visible, textBox };
  }
  if (kind === "expressway") return expresswayGeometry(item, japanese, latin, scale, missing);
  const unsupported = [...new Set([
    ...missing(place, char => alphanumeric.test(char) ? latin : japanese),
    ...missing(roman, () => latin),
    ...missing(item.subtitle ?? "", () => latin),
  ])];
  if (kind === "roadname") {
    const tips = item.roadTips ?? "both";
    const panel = roadNamePanel(scale, tips, item.roadFlatMargin ?? defaultRoadFlatMargin);
    const name = line(japanese, place, x + panel.textShift, y - 8 * scale, 118 * scale, "国",
      { mixedLatin: latin, placeName: true, spacing: item.spacing });
    const nameWidth = name ? name.box.x2 - name.box.x1 : 0;
    const minimumWidth = Math.max(130 * scale, nameWidth / 2 + panel.textPadding);
    const defaultHalfWidth = Math.max(310 * scale, nameWidth / 2 + 105 * scale);
    const halfWidth = Math.max(minimumWidth, item.roadLength ? item.roadLength * scale / 2 : defaultHalfWidth);
    const bounds = { x1: x - halfWidth, y1: y - 160 * scale, x2: x + halfWidth, y2: y + 35 * scale };
    return { lines: name ? [name] : [], bounds, box: moved(bounds, dx, dy), unsupported, visible: true,
      badge: { kind, x, y, scale, bounds, minimumWidth, tips, panel } };
  }
  const placeLine = line(japanese, place, x, y, 300 * scale, "国",
    { mixedLatin: latin, placeName: true, spacing: item.spacing, width: (item.japaneseWidthScale ?? 100) / 100 });
  const gap = (item.lineGap ?? defaultLineGap) * scale;
  const romanWidth = (item.romanWidthScale ?? 100) / 100;
  const romanLine = kind === "distance" ? line(latin, roman, x, y, 155 * scale, "0")
    : placeLine ? line(latin, roman, x, placeLine.box.y2 + gap, 150 * scale, "H", { fromTop: true, width: romanWidth })
      : line(latin, roman, x, y + (defaultLineGap + 150) * scale, 150 * scale, "H", { width: romanWidth });
  const lines = [placeLine, romanLine].filter(Boolean);
  const rawBounds = combine(lines.map(item => item.box)) ?? { x1: x - 85, y1: y - 80, x2: x + 85, y2: y + 80 };
  const widthScale = item.widthScale / 100 || 1;
  const bounds = { ...rawBounds, x1: x + (rawBounds.x1 - x) * widthScale, x2: x + (rawBounds.x2 - x) * widthScale };
  return { lines, bounds, box: moved(bounds, dx, dy), unsupported, visible: lines.length > 0,
    textTransform: widthScale === 1 ? null : `translate(${x} 0) scale(${widthScale} 1) translate(${-x} 0)` };
}

function roadNamePanel(scale, tips, margin) {
  const height = 195 * scale, rim = shieldBorderWidth * scale;
  const flatInset = rim + margin * scale;
  const shoulder = height * 0.47 + 4 * scale;
  const left = tips === "right" ? flatInset : shoulder;
  const right = tips === "left" ? flatInset : shoulder;
  return { rim, flatInset, shoulder, inset: rim + defaultRoadFlatMargin * scale,
    tipInset: height * 0.355 + 4 * scale,
    textShift: (left - right) / 2, textPadding: (left + right) / 2 + 12 * scale };
}

function roadNameOutline({ x1, x2, y1, y2 }, tips, inset, shoulder, tipInset, flatInset = inset) {
  const top = y1 + inset, bottom = y2 - inset, mid = (y1 + y2) / 2;
  const left = tips === "right" ? [[x1 + flatInset, top]] : [[x1 + tipInset, mid], [x1 + shoulder, top]];
  const right = tips === "left" ? [[x2 - flatInset, top], [x2 - flatInset, bottom]]
    : [[x2 - shoulder, top], [x2 - tipInset, mid], [x2 - shoulder, bottom]];
  return [...left, ...right, [x1 + (tips === "right" ? flatInset : shoulder), bottom]];
}

function insetOutline(points, distance) {
  const normals = points.map(([x, y], index) => {
    const next = points[(index + 1) % points.length];
    const dx = next[0] - x, dy = next[1] - y;
    const length = Math.hypot(dx, dy);
    return [-dy / length, dx / length];
  });
  return points.map(([x, y], index) => {
    const [ax, ay] = normals.at(index - 1), [bx, by] = normals[index];
    const offset = distance / (1 + ax * bx + ay * by);
    return [x + (ax + bx) * offset, y + (ay + by) * offset];
  });
}

export function geometryFor(item, japanese, latin, linkedBridgeSpan) {
  const geometry = baseGeometryFor(item, japanese, latin, linkedBridgeSpan);
  const { x, y, dx, dy, figureScale: scale = 1 } = item;
  if (geometry.expressway) {
    const world = ({ x1, y1, x2, y2 }) => ({ x1: x + (x1 - x) * scale + dx, x2: x + (x2 - x) * scale + dx,
      y1: y + (y1 - y) * scale + dy, y2: y + (y2 - y) * scale + dy });
    geometry.expresswayWorld = { interior: world(geometry.expressway.interior), parts: Object.fromEntries(
      Object.entries(geometry.expressway.parts).map(([key, part]) => [key, world(textBoxBounds(part.box))])) };
  }
  if (item.kind === "roadname" || item.kind === "bridge") {
    const { badge } = geometry;
    const { x1, x2, y1, y2 } = geometry.bounds;
    const defaultAngle = badge ? 0 : bridgeDefaults.angle;
    const shapeScale = (badge?.scale ?? geometry.bridge.scale) * scale;
    const mid = (y1 + y2) / 2, angle = item.roadAngle ?? defaultAngle;
    const cos = Math.cos(angle * Math.PI / 180), sin = Math.sin(angle * Math.PI / 180);
    const point = ([px, py]) => [
      x + ((px - x) * cos - (py - mid) * sin) * scale,
      y + (mid - y + (px - x) * sin + (py - mid) * cos) * scale,
    ];
    const outline = (badge ? roadNameOutline(badge.bounds, badge.tips, 0, (y2 - y1) * 0.285, 0)
      : [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]).map(point);
    const xs = outline.map(([px]) => px), ys = outline.map(([, py]) => py);
    const bounds = { x1: Math.min(...xs), x2: Math.max(...xs), y1: Math.min(...ys), y2: Math.max(...ys) };
    const ends = [[x1, mid], [x2, mid]].map(edge => {
      const [px, py] = point(edge);
      return [px + dx, py + dy];
    });
    const roadCaps = geometry.bridge && [-1, 1].map((direction, index) => {
      const px = index ? x2 : x1;
      const halfWidth = geometry.bridge.width / 2;
      return roadCap([point([px, mid - halfWidth]), point([px, mid + halfWidth])]
        .map(([a, b]) => [a + dx, b + dy]), [direction * cos, direction * sin]);
    });
    const figureTransform = (scale === 1 ? "" : ` translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})`)
      + (angle ? ` rotate(${angle} ${x} ${mid})` : "");
    return { ...geometry, bounds, box: moved(bounds, dx, dy), figureTransform, roadCaps,
      endShape: {
        ends, scale: shapeScale, defaultAngle, lengthKey: badge ? "roadLength" : "bridgeLength",
        minLength: badge ? badge.minimumWidth * 2 * scale : bridgeDefaults.minLength * shapeScale,
      } };
  }
  if (scale === 1) return geometry;
  const sx = value => x + (value - x) * scale;
  const sy = value => y + (value - y) * scale;
  const { x1, x2, y1, y2 } = geometry.bounds;
  const bounds = { x1: sx(x1), x2: sx(x2), y1: sy(y1), y2: sy(y2) };
  const result = { ...geometry, bounds, box: moved(bounds, dx, dy),
    figureTransform: ` translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})` };
  if (geometry.shield) {
    result.shield = { ...geometry.shield, padding: geometry.shield.padding * scale,
      points: geometry.shield.points.map(([px, py]) => [sx(px - dx) + dx, sy(py - dy) + dy]) };
  }
  return result;
}

function roundedContains(box, height, inset, radius, width = board.width) {
  const right = width - inset;
  const bottom = height - inset;
  if (box.x1 < inset || box.x2 > right || box.y1 < inset || box.y2 > bottom) return false;
  const x = Math.max(inset + radius - box.x1, box.x2 - (right - radius), 0);
  const y = Math.max(inset + radius - box.y1, box.y2 - (bottom - radius), 0);
  return x * x + y * y <= radius * radius;
}

export function onBoard(box, height, width = board.width) {
  return roundedContains(box, height, 0, 0, width);
}

export function constrain(bounds, height, dx, dy, width = board.width) {
  const clamp = (number, lower, upper) => lower <= upper
    ? Math.max(lower, Math.min(upper, number))
    : Math.round((lower + upper) / 2);
  const x = clamp(Math.round(dx * 10) / 10, Math.ceil(-bounds.x1 * 10) / 10, Math.floor((width - bounds.x2) * 10) / 10);
  const y = clamp(Math.round(dy * 10) / 10, Math.ceil(-bounds.y1 * 10) / 10, Math.floor((height - bounds.y2) * 10) / 10);
  return { dx: x, dy: y };
}

function boxesOverlap(a, b) {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

// Clip the polygon to the text rectangle. A remaining polygon indicates contact.
export function polygonOverlaps(points, box) {
  for (const [axis, edge, sign] of [[0, box.x1, 1], [0, box.x2, -1], [1, box.y1, 1], [1, box.y2, -1]]) {
    const clipped = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const insideA = (a[axis] - edge) * sign >= 0;
      const insideB = (b[axis] - edge) * sign >= 0;
      if (insideA) clipped.push(a);
      if (insideA !== insideB) {
        const t = (edge - a[axis]) / (b[axis] - a[axis]);
        clipped.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
    }
    points = clipped;
  }
  return points.length > 0;
}

export function ringPath(points) {
  const middle = points.length / 2;
  return [points.slice(0, middle), points.slice(middle)]
    .map(contour => `M ${contour.map(point => point.join(" ")).join(" L ")} Z`).join(" ");
}

export function roadOverlaps(points, spec, box) {
  if (spec?.arrowDrawing) points = spec.arrowDrawing.points;
  if (spec?.ringCenter || spec?.circular?.closed) {
    const { x1, x2, y1, y2 } = box;
    const hole = points.slice(points.length / 2);
    if ([[x1, y1], [x1, y2], [x2, y1], [x2, y2]].every(([x, y]) => insidePolygon(x, y, hole))) return false;
  }
  return polygonOverlaps(points, box);
}

export function warningsFor(key, template, elements, frame) {
  const { box, visible, unsupported, shield } = elements[key];
  const warnings = [];
  if (unsupported.length) warnings.push(`書体に含まれない文字があります（${unsupported.join("、")}）。`);
  if (!visible) return warnings.join(" ");
  const halfStroke = (frame.strokeWidth ?? 0) / 2;
  const others = Object.entries(elements).filter(([other, element]) => other !== key && element.visible);
  if (!onBoard(box, template.height, template.width)) warnings.push("板面からはみ出しています。");
  if (!roundedContains(box, template.height, frame.inset + halfStroke, Math.max(0, frame.radius - halfStroke), template.width)) {
    warnings.push("縁線に接しているか、外側にあります。");
  }
  if (!shield && template.arrows.some((points, index) => !template.hiddenArrows?.[index] &&
    roadOverlaps(points, template.arrowSpecs?.[index], box))) warnings.push("矢印と重なっています。");
  if (others.some(([, element]) => {
    if (!element.shield) return false;
    const { points, padding } = element.shield;
    return polygonOverlaps(points, { x1: box.x1 - padding, y1: box.y1 - padding, x2: box.x2 + padding, y2: box.y2 + padding });
  })) warnings.push("路線マークと重なっています。");
  if (others.some(([, element]) => !element.shield && boxesOverlap(box, element.box))) {
    warnings.push("ほかの文字と重なっています。");
  }
  return warnings.join(" ");
}

function bridgeGeometry(x, y, length, width, scale) {
  const end = length / 2 - Math.min(52 * scale, length / 8);
  const middle = end - Math.min(65 * scale, end * 0.45);
  const side = width / 2 + 36 * scale;
  const flare = side + 58 * scale;
  const rail = `M ${-end} ${flare} L ${-middle} ${side} L ${middle} ${side} L ${end} ${flare}`;
  const railStroke = 22 * scale;
  return { x, y, length, width, end, side, rail, railStroke, scale, radius: flare + railStroke / 2 };
}

function bridgeArt({ x, y, length, width, end, side, rail, railStroke }, blue, white) {
  const line = (mirrored = false) => svgNode("path", {
    d: rail, fill: "none", stroke: white, "stroke-width": railStroke, "stroke-linecap": "round", "stroke-linejoin": "round",
    ...(mirrored ? { transform: "scale(1 -1)" } : {}),
  });
  return svgNode("g", { transform: `translate(${x} ${y})` }, [
    svgNode("rect", { x: -end, y: -side, width: end * 2, height: side * 2, fill: blue }),
    svgNode("rect", { x: -length / 2, y: -width / 2, width: length, height: width, fill: white }),
    line(), line(true),
  ]);
}

function roadCap([a, b], outward, overpass = -1) {
  const across = [b[0] - a[0], b[1] - a[1]];
  const width = Math.hypot(...across);
  return { center: a.map((value, i) => (value + b[i]) / 2), across: across.map(value => value / width), width, outward, overpass };
}

function roadJointPaths(template, items, elements, order) {
  const caps = items.flatMap(item => (elements[item.id].roadCaps || []).map(cap => ({ ...cap, layer: order?.get(item.id) })));
  template.arrows.forEach((points, index) => {
    const spec = template.arrowSpecs?.[index];
    if (!spec || spec.roadStyle === "striped" || template.hiddenArrows?.[index]) return;
    const overpass = spec.roadStyle === "overpass" ? index : -1;
    const addCap = ([a, b], outward) => caps.push({ ...roadCap([points[a], points[b]], outward, overpass), layer: order?.get(`arrow-${index}`) });
    if (spec.tailIndices && spec.roadArrows !== "start" && spec.roadArrows !== "both") {
      addCap(spec.tailIndices, spec.capDirections?.tail ?? spec.tail);
    }
    if (spec.road && spec.head && spec.roadArrows !== "end" && spec.roadArrows !== "both") {
      addCap(spec.headPointIndices ?? spec.headIndices.slice(1), spec.capDirections?.head ?? spec.head);
    }
  });
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const joints = new Map();
  for (let i = 0; i < caps.length; i++) {
    const first = caps[i];
    for (let j = i + 1; j < caps.length; j++) {
      const second = caps[j];
      const gap = first.center.map((value, axis) => value - second.center[axis]);
      if (Math.hypot(...gap) > roadJointTolerance || dot(first.outward, second.outward) > -0.999) continue;
      const radius = Math.min(first.width, second.width) / 2;
      const overlap = Math.min(radius, 6);
      const side = (cap, direction) => cap.center.map((value, axis) =>
        value - cap.outward[axis] * overlap + cap.across[axis] * radius * direction);
      const opposite = dot(first.across, second.across) < 0 ? -1 : 1;
      const corners = [side(first, -1), side(first, 1), side(second, opposite), side(second, -opposite)];
      const layer = order ? Math.max(first.layer, second.layer) : Math.max(first.overpass, second.overpass);
      if (!joints.has(layer)) joints.set(layer, []);
      joints.get(layer).push(`M ${corners.map(point => point.join(" ")).join(" L ")} Z`);
    }
  }
  return joints;
}

function roadPaintOrder(template, includeHidden = false) {
  const ordinary = [], striped = [], overpasses = [];
  template.arrows.forEach((_, index) => {
    if (includeHidden ? template.deletedArrows?.[index] : template.hiddenArrows?.[index]) return;
    const style = template.arrowSpecs?.[index]?.roadStyle;
    const group = style === "overpass" ? overpasses : style === "striped" ? striped : ordinary;
    group.push(index);
  });
  return [ordinary, striped, overpasses];
}

export function signLayerOrder(template, items) {
  const defaults = [...roadPaintOrder(template, true).flat().map(index => `arrow-${index}`), ...items.map(item => item.id)];
  if (!template.layerOrder?.length) return defaults;
  const available = new Set(defaults);
  const order = template.layerOrder.filter(id => available.has(id));
  const known = new Set(order);
  let before = null;
  for (let i = defaults.length - 1; i >= 0; i--) {
    const id = defaults[i];
    if (!known.has(id)) order.splice(before === null ? order.length : order.indexOf(before), 0, id);
    before = id;
  }
  return order;
}

function specialRoadArt(points, spec, blue, white) {
  const { head, tail } = arrowEnds(points, spec);
  const [a, b] = [points[1], points.at(-1)];
  const width = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const polygon = points.map(point => point.join(",")).join(" ");
  if (spec.roadStyle === "overpass") {
    const rim = spec.overpassRim ?? width * 0.35;
    const normal = a.map((value, i) => (value - b[i]) / width);
    const edge = [a, points[2], points.at(-2), b].map((point, index) =>
      point.map((value, i) => value + normal[i] * rim * (index < 2 ? 1 : -1)).join(",")).join(" ");
    return svgNode("g", {}, [svgNode("polygon", { points: edge, fill: blue }), svgNode("polygon", { points: polygon, fill: white })]);
  }
  const length = Math.hypot(head[0] - tail[0], head[1] - tail[1]);
  const gapRatio = 0.375;
  const count = Math.max(1, Math.round(length / (width * 1.4) + gapRatio));
  const period = length / (count - gapRatio);
  return svgNode("g", {}, [
    svgNode("polygon", { points: polygon, fill: blue }),
    svgNode("line", { x1: tail[0], y1: tail[1], x2: head[0], y2: head[1], stroke: white,
      "stroke-width": width, "stroke-dasharray": `${period * (1 - gapRatio)} ${period * gapRatio}` }),
  ]);
}

const rectDimensions = ({ x1, y1, x2, y2 }) => ({ x: x1, y: y1, width: x2 - x1, height: y2 - y1 });

function textBoxArt(item, { bounds, border, outer, gap }, blue, white, radius = 0) {
  const rectangle = (offset, fill, stroke, width, rounded) => {
    const b = outsetBox(bounds, offset - width / 2);
    return svgNode("rect", { ...rectDimensions(b), fill, stroke: width ? stroke : "none", "stroke-width": width,
      ...(rounded ? { rx: rounded } : {}) });
  };
  const fill = item.boxFillMode === "transparent" ? "none" : item.boxFillMode === "custom" ? item.boxFillColor ?? blue : blue;
  const inner = rectangle(0, fill, item.boxBorderColor ?? white, border, radius);
  return outer ? [rectangle(outer + gap, "none", item.boxOuterColor ?? white, outer), inner] : [inner];
}

export function drawSign(template, items, elements, frame = frames.line) {
  const { height, width = board.width, blue = board.blue } = template;
  const { white } = board;
  const { inset, radius, strokeWidth = 0, whiteOutside = false } = frame;
  const clip = svgNode("clipPath", { id: "board-clip" }, [
    svgNode("rect", { width, height }),
  ]);
  const shapeNodes = Object.fromEntries(Object.entries(shields).map(([key, shield]) => [
    key, svgNode("g", { id: `shield-${key}` }, [
      svgNode("path", {
        d: shield.path, fill: blue, stroke: blue,
        "stroke-width": (shieldBorderWidth + 2 * shieldClearance) / shieldScale,
      }),
      svgNode("path", {
        d: shield.path, fill: blue, stroke: white,
        "stroke-width": shieldBorderWidth / shieldScale,
      }),
    ]),
  ]));
  const defs = svgNode("defs", {}, [clip, ...Object.values(shapeNodes)]);
  const frameRect = { x: inset, y: inset, width: width - 2 * inset, height: height - 2 * inset, rx: radius };
  const [ordinary] = roadPaintOrder(template);
  const order = signLayerOrder(template, items);
  const itemById = new Map(items.map(item => [item.id, item]));
  const painted = svgNode("g", { "clip-path": "url(#board-clip)", fill: white }, [
    svgNode("rect", { width, height, fill: whiteOutside ? white : blue }),
    svgNode("rect", whiteOutside
      ? { ...frameRect, fill: blue }
      : { ...frameRect, fill: "none", stroke: white, "stroke-width": strokeWidth }),
  ]);
  const customOrder = template.layerOrder?.length ? new Map(order.map((id, i) => [id, i])) : null;
  const joints = roadJointPaths(template, items.filter(item => !item.hidden), elements, customOrder);
  const coverRoadJoints = layer => {
    const paths = joints.get(layer);
    if (paths) painted.append(svgNode("g", {}, [svgNode("path", { d: paths.join(" "), fill: white })]));
  };
  const lastOrdinary = ordinary.at(-1);
  if (lastOrdinary === undefined && !customOrder) coverRoadJoints(-1);
  for (const [position, id] of order.entries()) {
    const item = itemById.get(id);
    if (!item) {
      const index = Number(id.slice(6));
      if (template.hiddenArrows?.[index]) continue;
      const points = template.arrows[index], spec = template.arrowSpecs?.[index];
      const art = spec?.roadStyle ? specialRoadArt(points, spec, blue, white)
        : spec?.arrowDrawing ? svgNode("path", { d: spec.arrowDrawing.d })
        : spec?.curved ? svgNode("path", { d: curvedRoadPath(points) })
        : svgNode("polygon", { points: points.map(point => point.join(",")).join(" ") });
      painted.append(art);
      if (customOrder) coverRoadJoints(position);
      else if (index === lastOrdinary) coverRoadJoints(-1);
      else if (spec?.roadStyle === "overpass") coverRoadJoints(index);
      continue;
    }
    const { lines, shield, badge, bridge, textBox, expressway, visible, textTransform, noEntryTransform, figureTransform = "" } = elements[item.id];
    if (item.hidden || !visible) continue;
    const group = svgNode("g", { transform: `translate(${item.dx} ${item.dy})${figureTransform}` });
    if (bridge) group.append(bridgeArt(bridge, blue, white));
    if (textBox) group.append(...textBoxArt(item, textBox, blue, white));
    if (expressway) {
      const { bounds, interior, stroke, parts } = expressway;
      const id = `expressway-clip-${item.id}`;
      const green = expresswayPanel.color;
      defs.append(svgNode("clipPath", { id }, [svgNode("rect", rectDimensions(interior))]));
      group.append(svgNode("rect", { ...rectDimensions(outsetBox(bounds, -stroke / 2)), fill: green, stroke: white, "stroke-width": stroke }));
      const boxes = svgNode("g", { "clip-path": `url(#${id})` });
      for (const { style, box, ink, rounded } of Object.values(parts)) {
        if (style.boxFillMode !== "transparent" || box.border || box.outer) boxes.append(...textBoxArt(style, box, green, white, rounded));
        if (ink) boxes.append(svgNode("path", { d: ink.path, fill: style.boxTextColor ?? white }));
      }
      group.append(boxes);
    }
    if (noEntryTransform) {
      group.append(svgNode("g", { transform: noEntryTransform }, [
        svgNode("circle", { cx: 50, cy: 50, r: 48, fill: "#cf252e", stroke: "#ffffff", "stroke-width": 3 }),
        svgNode("rect", { x: 10, y: 40, width: 80, height: 20, fill: "#ffffff" }),
      ]));
    }
    if (shield) {
      const use = svgNode("use", { transform: shield.transform });
      use.setAttributeNS(xlink, "xlink:href", `#shield-${item.route}`);
      group.append(use);
    }
    if (badge) {
      const { bounds: b, panel: { rim, inset, shoulder, tipInset, flatInset }, tips } = badge;
      const outer = roadNameOutline(b, tips, 0, (b.y2 - b.y1) * 0.285, 0);
      const polygon = (fill, points) => svgNode("polygon", { fill, points: points.map(point => point.join(",")).join(" ") });
      group.append(polygon(white, outer), polygon(blue, insetOutline(outer, rim)),
        polygon(white, roadNameOutline(b, tips, inset, shoulder, tipInset, flatInset)));
    }
    const textColor = textBox ? item.boxTextColor ?? white : badge?.kind === "roadname" ? blue : white;
    const paths = lines.map(({ path }) => svgNode("path", { d: path, fill: textColor }));
    if (textTransform) group.append(svgNode("g", { transform: textTransform }, paths));
    else group.append(...paths);
    painted.append(group);
    if (customOrder) coverRoadJoints(position);
  }
  return { defs, painted };
}

