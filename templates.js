import { arcRoadPart, cornerRoadPart, defaultRoadWidth, maxEndRetraction, roadPart } from "./road-drawing.js";

// Coordinates are millimetres, measured from the upper-left corner of the board.
// Board sizes: MLIT Q&A 4, standard layout illustrations qa502.jpg and qa501.jpg.
// Other dimensions are provisional values informed by the examples' composition.
export const board = {
  width: 2800,
  blue: "#104699",
  white: "#ffffff",
};
export const defaultBoardBlue = "standard";
export const boardBlues = {
  [defaultBoardBlue]: { label: "標準の青", color: board.blue },
  vivid: { label: "鮮やかな青", color: "#075db9" },
  light: { label: "明るい青", color: "#176bad" },
  deep: { label: "濃い青", color: "#123d80" },
};
export const defaultRoadFlatMargin = 5;
export const defaultLineGap = 55;
export const textBoxDefaults = { width: 500, height: 220, paddingX: 28, paddingY: 18, borderWidth: 12, outerWidth: 0, outerGap: 0 };
const framelessExpresswayText = { boxWidth: 1, boxHeight: 1, boxPaddingX: 0, boxPaddingY: 0, boxBorderWidth: 0, boxFillMode: "transparent" };
export const expresswayPanel = {
  color: "#008b4a", width: 632, height: 252, border: 12,
  parts: {
    code: { label: "路線番号", field: "roman", x: -185, y: 10, height: 105, rounded: 15,
      style: { ...framelessExpresswayText, boxWidth: 198, boxHeight: 168, boxPaddingX: 8, boxPaddingY: 8, boxBorderWidth: 8 } },
    name: { label: "道路名", field: "place", x: 90, y: -31, height: 115, style: framelessExpresswayText },
    subtitle: { label: "英語表記", field: "subtitle", x: 90, y: 69, height: 48, style: framelessExpresswayText },
  },
};
export const isSingleLineText = kind => kind === "label" || kind === "textbox";
export const bridgeDefaults = { length: 680, width: 120, minLength: 120, minWidth: 20, angle: 90 };
export const roundaboutDefaults = { radius: 300, width: 160, minInnerRadius: 25 };

export const frames = {
  line: { label: "内側の白線", inset: 20, radius: 50, strokeWidth: 13 },
  edge: { label: "外周の白枠", inset: 13, radius: 50, whiteOutside: true },
};

export const directions = {
  straight: { label: "直進", place: "札幌", roman: "Sapporo", route: "national", number: "12" },
  left: { label: "左折", place: "恵庭", roman: "Eniwa", route: "prefectural", number: "46" },
  right: { label: "右折", place: "江別", roman: "Ebetsu", route: "prefectural", number: "46" },
  diagonal: { label: "斜め右", place: "岩見沢", roman: "Iwamizawa", route: "national", number: "12" },
};

export const junctions = {
  cross: "十字路",
  tee: "丁字路（左折・右折）",
  "straight-left": "直進・左折",
  "straight-right": "直進・右折",
  y: "Y字路",
  skew: "斜交十字路",
  bent: "折れ脚交差点",
  staggered: "くい違い交差点",
  five: "五差路",
  roundabout: "ラウンドアバウト",
  blank: "空白（自由描画）",
};

export const arrowLabels = {
  straight: "直進矢印", left: "左矢印", right: "右矢印", diagonal: "斜め右矢印",
  approach: "進入路", ring: "環道",
};
export const specialRoadLabels = { striped: "しま模様", overpass: "オーバーパス" };

function unit([x, y]) {
  const length = Math.hypot(x, y);
  return [x / length, y / length];
}

function branch(key, ...line) {
  return arrowPart(key, line, defaultRoadWidth, defaultRoadWidth);
}

export function arrowPart(key, line, startWidth, endWidth) {
  const segments = line.slice(1).map(([x, y], i) => [x - line[i][0], y - line[i][1]]);
  const lengths = [0];
  for (const segment of segments) lengths.push(lengths.at(-1) + Math.hypot(...segment));
  const vectors = segments.map(unit);
  const normals = vectors.map(([x, y]) => [-y, x]);
  const [ux, uy] = vectors.at(-1);
  const [nx, ny] = normals.at(-1);
  const [x, y] = line.at(-1);
  const widthScale = endWidth / defaultRoadWidth;
  const lastLength = Math.hypot(...segments.at(-1));
  const headScale = Math.min(1, lastLength / 330);
  const wing = 60 + 75 * headScale;
  const shoulder = (back, side) => [x - ux * back * headScale + nx * side * widthScale, y - uy * back * headScale + ny * side * widthScale];
  const edges = line.slice(0, -1).map(([px, py], i) => {
    const [ax, ay] = normals[i];
    const [bx, by] = normals[i - 1] ?? normals[i];
    const width = startWidth + (endWidth - startWidth) * lengths[i] / lengths.at(-1);
    const factor = (width / 2) / (1 + ax * bx + ay * by);
    let mx = (ax + bx) * factor, my = (ay + by) * factor;
    if (i > 0) {
      const before = lengths[i] - lengths[i - 1];
      const after = lengths[i + 1] - lengths[i] - (i === segments.length - 1 ? 260 * headScale : 0);
      const projection = Math.abs(mx * by - my * bx);
      const fit = projection ? Math.min(1, Math.max(0, Math.min(before, after)) / projection) : 1;
      mx *= fit;
      my *= fit;
    }
    return [[px + mx, py + my], [px - mx, py - my]];
  });
  const points = [[x, y], shoulder(280, wing), shoulder(260, 60),
    ...edges.map(edge => edge[0]).reverse(), ...edges.map(edge => edge[1]),
    shoulder(260, -60), shoulder(280, -wing)];
  const [tx, ty] = vectors[0];
  const headMin = -maxEndRetraction(lastLength);
  const tailMin = -maxEndRetraction(lengths[1]);
  return { key, line, points, head: [ux, uy], tail: [-tx, -ty], headMin, tailMin, tailIndices: [2 + edges.length, 3 + edges.length] };
}

export function customArrow(index, { x, y, kind, points, curved, arc, closed, width = defaultRoadWidth, endWidth = width, source }) {
  const number = index + 1;
  const key = `custom-${number}`;
  if (kind === "preset") {
    const layout = templates[source.template].layouts[source.junction];
    const spec = layout.arrowSpecs[source.index];
    return { ...spec, key, points: layout.arrows[source.index], label: `${arrowLabels[spec.key]}のコピー ${number}` };
  }
  if (kind === "ring") return { ...ring(x, y), key, label: `ラウンドアバウト ${number}` };
  let line = points ?? [[x - 300, y], [x + 300, y]];
  let baseAngle;
  if (points?.length === 2) {
    const [[x1, y1], [x2, y2]] = points;
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    const halfLength = Math.hypot(x2 - x1, y2 - y1) / 2;
    baseAngle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
    line = [[cx - halfLength, cy], [cx + halfLength, cy]];
  }
  if (Object.hasOwn(specialRoadLabels, kind)) {
    return { ...roadPart(key, line, defaultRoadWidth, defaultRoadWidth), baseAngle, roadStyle: kind,
      label: `${specialRoadLabels[kind]} ${number}` };
  }
  if (kind === "sketch" && arc && line.length === 3) {
    return { ...arcRoadPart(key, line, width, closed), baseWidth: width, label: `${closed ? "円形道路" : "円弧道路"} ${number}` };
  }
  if (kind === "corner") {
    return { ...cornerRoadPart(key, line, width, endWidth), baseWidth: width, endWidth, label: `角付き道路 ${number}` };
  }
  if (kind === "line" || kind === "sketch") {
    const name = curved ? "曲線道路" : "直線道路";
    return { ...roadPart(key, line, width, width, curved), baseAngle, baseWidth: width, label: `${name} ${number}` };
  }
  return { ...arrowPart(key, line, defaultRoadWidth, defaultRoadWidth), baseAngle, label: `追加した矢印 ${number}` };
}

function entry(y, bottom) {
  return { key: "approach", points: [[1340, y], [1460, y], [1460, bottom], [1340, bottom]],
    line: [[1400, bottom], [1400, y]], road: true,
    head: [0, -1], headIndices: [0, 1], headPointIndices: [0, 1],
    headMin: -Math.min(200, Math.floor((bottom - y) / 2)),
    tail: [0, 1], tailIndices: [2, 3], tailMin: -Math.min(200, Math.floor((bottom - y) / 2) - 24) };
}

export function ringPoints(cx, cy, width) {
  const circle = (radius, direction) => Array.from({ length: 49 }, (_, i) => {
    const angle = direction * 2 * Math.PI * (i % 48) / 48;
    return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
  });
  return [...circle(roundaboutDefaults.radius, 1), ...circle(roundaboutDefaults.radius - width, -1)];
}

function ring(cx, cy) {
  return { key: "ring", points: ringPoints(cx, cy, roundaboutDefaults.width), road: true, ringCenter: [cx, cy] };
}

function layout(positions, ...parts) {
  return {
    positions,
    arrows: parts.map(part => part.points),
    arrowSpecs: parts.map(({ points, ...spec }) => spec),
  };
}

function junctionLayouts({ top, junction, bottom, sideText, shieldY }) {
  const center = 1400;
  const arm = (left, y) => {
    const points = [[430, y], [710, y - 135], [690, y - 60], [center, y - 60],
      [center, y + 60], [690, y + 60], [710, y + 135]];
    const sign = left ? -1 : 1;
    return { key: left ? "left" : "right", points: left ? points : points.map(([x, y]) => [board.width - x, y]),
      line: [[center, y], [left ? 430 : board.width - 430, y]],
      head: [sign, 0], tail: [-sign, 0], tailIndices: [3, 4] };
  };
  const straight = { key: "straight", head: [0, -1], tail: [0, 1], tailIndices: [3, 4],
    line: [[center, bottom], [center, top]],
    points: [[center, top], [1535, top + 280], [1460, top + 260], [1460, bottom],
      [1340, bottom], [1340, top + 260], [1265, top + 280]] };
  const teeJunction = junction - 330;
  const approach = entry(teeJunction - 60, bottom);
  const positions = {
    straight: { x: center, y: 385, shieldX: center, shieldY },
    left: { x: 630, y: sideText, shieldX: 961, shieldY: junction },
    right: { x: 2170, y: sideText, shieldX: 1839, shieldY: junction },
  };
  const teePosition = position => ({ ...position, y: position.y - 330, shieldY: teeJunction });
  const at = (x, y, shieldX, shieldY) => ({ x, y, shieldX, shieldY });
  const skewY = junction - 160;
  const left = arm(true, junction), right = arm(false, junction);
  const hub = 1380;
  return {
    layouts: {
      blank: { ...layout({}), distance: null },
      cross: layout(positions, straight, left, right),
      tee: layout({ left: teePosition(positions.left), right: teePosition(positions.right) },
        approach, arm(true, teeJunction), arm(false, teeJunction)),
      "straight-left": layout({ straight: positions.straight, left: positions.left }, straight, left),
      "straight-right": layout({ straight: positions.straight, right: positions.right }, straight, right),
      y: layout({ left: at(640, 410, 850, 1040), right: at(2160, 410, 1950, 1040) },
        entry(1430, bottom), branch("left", [1420, 1490], [440, 720]), branch("right", [1380, 1490], [2360, 720])),
      skew: layout({ ...positions, left: at(560, 805, 920, skewY - 180), right: at(2260, 1250, 1880, skewY + 180) },
        straight, branch("left", [1430, skewY + 10], [410, skewY - 380]), branch("right", [1370, skewY - 10], [2390, skewY + 380])),
      bent: layout({ ...positions, straight: at(1120, 385, 1080, 1150), left: at(460, 1070, 961, junction) },
        branch("straight", [1400, bottom], [1400, junction], [1080, junction - 385], [1080, top]), left, right),
      staggered: layout({ ...positions, left: at(595, 825, 930, 1260), right: at(2200, 1290, 1870, 1750) },
        straight, arm(true, 1260), arm(false, 1750)),
      five: layout({ straight: at(1200, 385, 1200, 1120), left: at(520, 1160, 910, 1700),
        right: { ...at(2450, 1355, 1910, 1700), textSize: 80 }, diagonal: at(2160, 385, 1840, 1130) },
        branch("straight", [1400, bottom], [1400, 1700], [1200, 1340], [1200, top]),
        arm(true, 1700), arm(false, 1700), branch("diagonal", [1380, 1700], [2180, 710])),
      roundabout: layout({ straight: at(1400, 385, 1400, 990), left: at(550, 850, 780, hub), right: at(2270, 850, 2020, hub) },
        ring(center, hub), entry(hub + 245, bottom), branch("straight", [1400, hub - 245], [1400, top - 5]),
        branch("left", [1155, hub], [380, hub]), branch("right", [1645, hub], [2420, hub])),
    },
  };
}

export const templates = {
  advance: {
    code: "108-A",
    name: "方面及び方向の予告",
    height: 2400,
    distance: { text: "200m", x: 1400, y: 2220 },
    ...junctionLayouts({ top: 680, junction: 1730, bottom: 1990, sideText: 1290, shieldY: 1250 }),
  },
  junction: {
    code: "108の2-A",
    name: "方面及び方向",
    height: 2200,
    ...junctionLayouts({ top: 700, junction: 1680, bottom: 2050, sideText: 1240, shieldY: 1220 }),
  },
};
