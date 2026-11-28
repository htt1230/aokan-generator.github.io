import { board, frames } from "./templates.js";
import { shields } from "./route-art.js";

const namespace = "http://www.w3.org/2000/svg";
const xlink = "http://www.w3.org/1999/xlink";
const shieldScale = 2 / 3;
const shieldBorderWidth = 12; // Preserve the national route border width in millimetres.
const shieldClearance = 15; // Millimetres of board color beyond the white border.
const alphanumeric = /[\p{Script=Latin}\p{Decimal_Number}]/u;
const han = /\p{Script=Han}/u;
const kanjiWidth = 0.95;
const kanjiSpacing = 105;
const romanGap = 55; // Millimetres between the visible edges of both lines.

export function usesLatinFont(template, values) {
  return Boolean(template.distance) || Object.values(values).some(({ place, roman, route, number }) =>
    alphanumeric.test(place) || roman.trim() || (shields[route] && number));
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

function line(font, value, x, y, height, reference, { mixedLatin, placeName = false, fromTop = false } = {}) {
  if (!font || !value) return null;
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
    if (kanji && runs[i + 1]?.kanji) cursor += kanjiSpacing;
  });
  if (!path.commands.length) return null;
  const { x1, x2, y1 } = path.getBoundingBox();
  positionPath(path, x - (x1 + x2) / 2, fromTop ? y - y1 : y);
  return { path: path.toPathData(3), box: path.getBoundingBox() };
}

function combine(lines) {
  const boxes = lines.filter(Boolean).map(item => item.box);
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

export function textBlocks(template, values, japanese, latin) {
  return Object.fromEntries(Object.entries(template.positions).map(([key, { x, y }]) => {
    const { place, roman, dx, dy } = values[key];
    const missing = (value, faceFor) => [...value].filter(char => {
      const face = faceFor(char);
      return face && !face.charToGlyphIndex(char);
    });
    const unsupported = [...new Set([
      ...missing(place, char => alphanumeric.test(char) ? latin : japanese),
      ...missing(roman, () => latin),
    ])];
    const placeLine = line(japanese, place, x, y, 300, "国", { mixedLatin: latin, placeName: true });
    const romanLine = placeLine
      ? line(latin, roman, x, placeLine.box.y2 + romanGap, 150, "H", { fromTop: true })
      : line(latin, roman, x, y + romanGap + 150, 150, "H");
    const lines = [placeLine, romanLine];
    const bounds = combine(lines) ?? { x1: x - 60, y1: y - 300, x2: x + 60, y2: y + romanGap + 150 };
    return [key, { lines, bounds, box: moved(bounds, dx, dy), unsupported, hasText: lines.some(Boolean) }];
  }));
}

function roundedContains(box, height, inset, radius) {
  const right = board.width - inset;
  const bottom = height - inset;
  if (box.x1 < inset || box.x2 > right || box.y1 < inset || box.y2 > bottom) return false;
  const x = Math.max(inset + radius - box.x1, box.x2 - (right - radius), 0);
  const y = Math.max(inset + radius - box.y1, box.y2 - (bottom - radius), 0);
  return x * x + y * y <= radius * radius;
}

export function onBoard(box, height) {
  return roundedContains(box, height, 0, 0);
}

export function constrain(bounds, height, dx, dy) {
  const clamp = (number, lower, upper) => lower <= upper
    ? Math.max(lower, Math.min(upper, number))
    : Math.round((lower + upper) / 2);
  const x = clamp(Math.round(dx), Math.ceil(-bounds.x1), Math.floor(board.width - bounds.x2));
  const y = clamp(Math.round(dy), Math.ceil(-bounds.y1), Math.floor(height - bounds.y2));
  return { dx: x, dy: y };
}

function boxesOverlap(a, b) {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

// Clip the polygon to the text rectangle. A remaining polygon indicates contact.
function polygonOverlaps(points, box) {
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

export function warningsFor(key, template, blocks, obstacles) {
  const { box, hasText, unsupported } = blocks[key];
  const warnings = [];
  if (unsupported.length) warnings.push(`書体に含まれない文字があります（${unsupported.join("、")}）。`);
  if (hasText) {
    if (!onBoard(box, template.height)) warnings.push("文字が板面からはみ出しています。");
    if (!roundedContains(box, template.height, obstacles.frameInset, obstacles.frameRadius)) {
      warnings.push("文字が縁線に接しているか、外側にあります。");
    }
    if (template.arrows.some(points => polygonOverlaps(points, box))) warnings.push("矢印と重なっています。");
    if (obstacles.shields.some(({ points, padding }) => polygonOverlaps(points, {
      x1: box.x1 - padding, y1: box.y1 - padding, x2: box.x2 + padding, y2: box.y2 + padding,
    }))) warnings.push("路線マークと重なっています。");
    if (Object.entries(blocks).some(([other, block]) => other !== key && block.hasText && boxesOverlap(box, block.box))
        || (obstacles.distance && boxesOverlap(box, obstacles.distance))) {
      warnings.push("ほかの文字と重なっています。");
    }
  }
  return warnings.join(" ");
}

function pathNode(item) {
  return svgNode("path", { d: item.path });
}

export function drawSign(template, values, blocks, font, frame = frames.line) {
  const { height, positions } = template;
  const { width, blue, white } = board;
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
  const painted = svgNode("g", { "clip-path": "url(#board-clip)", fill: white }, [
    svgNode("rect", { width, height, fill: whiteOutside ? white : blue }),
    svgNode("rect", whiteOutside
      ? { ...frameRect, fill: blue }
      : { ...frameRect, fill: "none", stroke: white, "stroke-width": strokeWidth }),
    ...template.arrows.map(points => svgNode("polygon", { points: points.map(point => point.join(",")).join(" ") })),
  ]);
  const obstacles = {
    shields: [], distance: null,
    frameInset: inset + strokeWidth / 2,
    frameRadius: Math.max(0, radius - strokeWidth / 2),
  };
  for (const [key, { shieldX, shieldY }] of Object.entries(positions)) {
    const { route, number, numberSize = 100 } = values[key];
    const shield = shields[route];
    if (shield) {
      const [cx, cy] = shield.center;
      const x = shieldX - cx * shieldScale;
      const y = shieldY - cy * shieldScale;
      const use = svgNode("use", { transform: `translate(${x} ${y}) scale(${shieldScale})` });
      use.setAttributeNS(xlink, "xlink:href", `#shield-${route}`);
      painted.append(use);
      obstacles.shields.push({
        points: shield.outline.map(([px, py]) => [x + px * shieldScale, y + py * shieldScale]),
        padding: shieldBorderWidth / 2 + shieldClearance,
      });
      if (font && number) {
        const height = shield.digitHeights[number.length - 1] * numberSize / 100;
        const baseline = y + (shield.numberCenterY + height / 2) * shieldScale;
        painted.append(pathNode(line(font, number, shieldX, baseline, height * shieldScale, "0")));
      }
    }
  }
  if (font && template.distance) {
    const { text, x, y } = template.distance;
    const distance = line(font, text, x, y, 155, "0");
    painted.append(pathNode(distance));
    obstacles.distance = distance.box;
  }
  for (const [key, { lines }] of Object.entries(blocks)) {
    const { dx, dy } = values[key];
    const paths = lines.filter(Boolean).map(pathNode);
    if (paths.length) painted.append(svgNode("g", { transform: `translate(${dx} ${dy})` }, paths));
  }
  return { defs, painted, obstacles };
}

