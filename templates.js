import { arcRoadPart, cornerRoadPart, defaultRoadWidth, maxEndRetraction, roadPart } from "./road-drawing.js";
import { standardContours, drawContours, drawingShields } from "./standard-contours.js";
import { routes as dimensionedRoutes, roadnames as dimensionedRoadnames, junction as dimensionedJunction } from "./dimensioned-sign-art.js";
import { dimensionedPictograms } from "./dimensioned-pictograms.js";
import { drawingTextLayouts } from "./drawing-text-layouts.js";
import { directionLayouts } from "./direction-layouts.js";
import { directionRoadPrimitives } from "./direction-roads.js";
import { shields } from "./route-art.js";
import { defaultArrowheadFactor, referenceArrowhead } from "./arrow-head.js";
export { defaultArrowheadFactor } from "./arrow-head.js";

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
  [defaultBoardBlue]: { label: "標識の標準色", color: board.blue },
  blue: { label: "標準の青", color: board.blue },
  green: { label: "緑", color: "#008b49" },
  white: { label: "白", color: "#ffffff" },
  vivid: { label: "鮮やかな青", color: "#075db9" },
  light: { label: "明るい青", color: "#176bad" },
  deep: { label: "濃い青", color: "#123d80" },
};
export const defaultRoadFlatMargin = 5;
export const defaultLineGap = 55;
export const guidanceTextHeight = 300;
export const guidanceTextPresets = {
  "one-low": { group: "片側1車線", speed: "30 km/h以下", height: 100 },
  "one-low-busy": { group: "片側1車線", speed: "30 km/h以下・多交通量", height: 150 },
  "one-mid": { group: "片側1車線", speed: "40・50・60 km/h", height: 200 },
  "one-mid-busy": { group: "片側1車線", speed: "40・50・60 km/h・多交通量", height: 300 },
  "one-high": { group: "片側1車線", speed: "70 km/h以上", height: 300 },
  "multi-low": { group: "片側2車線以上", speed: "30 km/h以下", height: 150 },
  "multi-low-busy": { group: "片側2車線以上", speed: "30 km/h以下・多交通量", height: 200 },
  "multi-mid": { group: "片側2車線以上", speed: "40・50・60 km/h", height: 300 },
  "multi-mid-busy": { group: "片側2車線以上", speed: "40・50・60 km/h・多交通量", height: 400 },
  "multi-high": { group: "片側2車線以上", speed: "70 km/h以上", height: 300 },
  "multi-high-busy": { group: "片側2車線以上", speed: "70 km/h以上・多交通量", height: 450 },
  expressway: { group: "高速道路", speed: "高速道路の使用例", height: 500 },
};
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
export const isPlainTextFigure = kind => kind === "label" || kind === "textbox";
export const bridgeDefaults = { length: 680, width: 120, minLength: 120, minWidth: 20, angle: 90 };
export const roundaboutDefaults = { radius: 300, width: defaultRoadWidth, minInnerRadius: 25 };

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

export function arrowPart(key, line, startWidth, endWidth, headLength = defaultArrowheadFactor, headWidth = defaultArrowheadFactor) {
  const segments = line.slice(1).map(([x, y], i) => [x - line[i][0], y - line[i][1]]);
  const lengths = [0];
  for (const segment of segments) lengths.push(lengths.at(-1) + Math.hypot(...segment));
  const vectors = segments.map(unit);
  const normals = vectors.map(([x, y]) => [-y, x]);
  const [ux, uy] = vectors.at(-1);
  const [x, y] = line.at(-1);
  const lastLength = Math.hypot(...segments.at(-1));
  const head = referenceArrowhead([x, y], [ux, uy], endWidth, lastLength, headLength, headWidth);
  const edges = line.slice(0, -1).map(([px, py], i) => {
    const [ax, ay] = normals[i];
    const [bx, by] = normals[i - 1] ?? normals[i];
    const width = startWidth + (endWidth - startWidth) * lengths[i] / lengths.at(-1);
    const factor = (width / 2) / (1 + ax * bx + ay * by);
    let mx = (ax + bx) * factor, my = (ay + by) * factor;
    if (i > 0) {
      const before = lengths[i] - lengths[i - 1];
      const after = lengths[i + 1] - lengths[i] - (i === segments.length - 1 ? head.depth : 0);
      const projection = Math.abs(mx * by - my * bx);
      const fit = projection ? Math.min(1, Math.max(0, Math.min(before, after)) / projection) : 1;
      mx *= fit;
      my *= fit;
    }
    return [[px + mx, py + my], [px - mx, py - my]];
  });
  const positive = edges.map(edge => edge[0]).reverse(), negative = edges.map(edge => edge[1]);
  const points = [[x, y], head.positiveWing, head.positiveShaft, ...positive, ...negative,
    head.negativeShaft, head.negativeWing];
  const outline = [...head.commands, ...[...positive, ...negative].map(point => ["L", ...point]), ["Z"]];
  const [tx, ty] = vectors[0];
  const headMin = -maxEndRetraction(lastLength);
  const tailMin = -maxEndRetraction(lengths[1]);
  return { key, line, points, outline, head: [ux, uy], tail: [-tx, -ty], headMin, tailMin, tailIndices: [2 + edges.length, 3 + edges.length] };
}

export function customArrow(index, { x, y, kind, points, curved, arc, closed, width = defaultRoadWidth, endWidth = width, source }) {
  const number = index + 1;
  const key = `custom-${number}`;
  if (kind === "preset") {
    const layout = templates[source.template].layouts[source.junction];
    const spec = layout.arrowSpecs[source.index];
    return { ...spec, key, points: layout.arrows[source.index], label: `${spec.label ?? arrowLabels[spec.key]}のコピー ${number}` };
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
  if (kind === "landmark-arrow") return { ...landmarkArrowPart(key, line, width), baseAngle };
  if (Object.hasOwn(specialRoadLabels, kind)) {
    return { ...roadPart(key, line, width, width), baseAngle, baseWidth: width, roadStyle: kind,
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
  return { ...arrowPart(key, line, width, width), baseAngle, baseWidth: width, label: `追加した矢印 ${number}` };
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
  const arm = (left, y) => branch(left ? "left" : "right", [center, y], [left ? 430 : board.width - 430, y]);
  const straight = branch("straight", [center, bottom], [center, top]);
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

const signLabel = (id, place, x, y, size = 100, options = {}) => ({ id, kind: "label", place, x, y, size,
  ...(/^distance(?:-|$)/.test(id) ? { distanceDigits: options.distanceDigits ?? true } : {}), ...options });
const signPlace = (direction, x, y, size = 68) => ({
  id: `text-${direction}`, kind: "text", place: directions[direction].place, roman: directions[direction].roman, x, y, size,
});
const signRule = (key, start, end) => ({
  ...roadPart(key, [start, end], 12, 12), baseWidth: 12, label: "区切り線",
});

function fixedLayout(items, ...arrows) {
  return { fixed: true, layouts: { cross: { ...layout({}, ...arrows), items }, blank: layout({}) } };
}

function panelTemplate(advance) {
  const height = advance ? 1500 : 1300;
  const items = [signPlace("left", 475, 315), signPlace("straight", 1400, 315), signPlace("right", 2325, 315)]
    .map(item => ({ ...item, lineGap: -30 / (item.size / 100) }));
  if (advance) items.push(signLabel("distance-left", "300m", 475, 1290, 100, { distanceDigits: false }),
    signLabel("distance-right", "300m", 2325, 1290, 100, { distanceDigits: false }));
  return {
    code: advance ? "108-B" : "108の2-B",
    name: advance ? "方面及び方向の予告" : "方面及び方向",
    description: advance ? "方向別の矢印・予告距離" : "方向別の矢印",
    height,
    ...fixedLayout(items,
      branch("left", [675, 1110], [675, 870], [570, 765], [235, 765]),
      branch("straight", [1400, 1110], [1400, 680]),
      branch("right", [2125, 1110], [2125, 870], [2230, 765], [2565, 765])),
  };
}

function namedRoadTemplate(advance) {
  const height = advance ? 2400 : 2200;
  const { cross } = junctionLayouts({ top: 680, junction: 1620, bottom: 1990, sideText: 1180, shieldY: 1250 }).layouts;
  return {
    code: advance ? "108の3" : "108の4",
    name: advance ? "方面、方向及び道路の通称名の予告" : "方面、方向及び道路の通称名",
    description: advance ? "通称名入り・予告距離付き" : "通称名入りの交差点案内",
    height,
    fixed: true,
    layouts: { cross: { ...cross, routeMarkers: false, items: [
      { id: "street-name", kind: "roadname", place: "石山通り", x: 1400, y: 1620 },
    ] }, blank: { ...layout({}), distance: null } },
    ...(advance ? { distance: { text: "300m", x: 1400, y: 2220, distanceDigits: false } } : {}),
  };
}

export const templates = {
  catalog: {
    code: "PDF", name: "標準設計図集の標識", width: 100, height: 100, transparent: true,
    layouts: { blank: layout({}) },
  },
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
  "advance-panel": panelTemplate(true),
  "junction-panel": panelTemplate(false),
  "advance-roadname": namedRoadTemplate(true),
  "junction-roadname": namedRoadTemplate(false),
  "direction-distance": {
    code: "105-A", name: "方面、方向及び距離", description: "行ごとに地名・矢印・距離", height: 1950, archived: true,
    ...fixedLayout([
      signPlace("straight", 1260, 300), signLabel("distance-straight", "4km", 2220, 300, 125),
      signPlace("right", 1540, 975), signLabel("distance-right", "5km", 580, 975, 125),
      signPlace("left", 1260, 1650), signLabel("distance-left", "7km", 2220, 1650, 125),
    ],
    branch("straight", [355, 480], [355, 140]),
    branch("right", [2300, 975], [2640, 975]),
    branch("left", [530, 1650], [190, 1650]),
    signRule("upper-divider", [35, 625], [2765, 625]),
    signRule("lower-divider", [35, 1300], [2765, 1300])),
  },
  "route-confirmation": {
    code: "106-A", name: "方面及び距離", description: "直進方向の地名と残り距離", height: 1450, archived: true,
    ...fixedLayout([
      signPlace("straight", 1325, 340, 78), signLabel("distance-first", "10km", 2400, 340, 142, { distanceUnitRight: true }),
      signPlace("right", 1325, 905, 78), signLabel("distance-second", "7km", 2400, 905, 142, { distanceUnitRight: true }),
    ], branch("straight", [430, 1250], [430, 195])),
  },
};

function drawingPlace(id, place, roman, x, y, size = 100, lineGap = 60) {
  return { id: `text-${id}`, kind: "text", place, roman, x, y, size, lineGap };
}

const drawingLabel = (id, place, x, y, height) => signLabel(id, place, x, y, height / 1.5);
const plaque = y => ({
  id: "street-name", kind: "roadname", place: "石狩街道",
  x: 1500, y: Math.round(y + 62.5 * 300 / 195), size: 300 / 195 * 100, roadLength: 1200 * 195 / 300,
  roadnameDrawing: "advance-roadname",
});

const drawingLabels = {
  advance: [
    drawingPlace("first", "小樽", "Otaru", 960, 405),
    drawingPlace("second", "岩見沢", "Iwamizawa", 2095, 405),
    drawingPlace("left", "倶知安", "Kutchan", 655, 1260),
    drawingLabel("route-straight", "12", 2195, 1230, 250),
    drawingLabel("route-left", "5", 1395, 1735, 250),
    drawingLabel("distance", "300m", 2195, 2290, 210),
  ],
  junction: [
    drawingPlace("first", "札幌", "Sapporo", 1000, 405),
    drawingPlace("second", "小樽", "Otaru", 2000, 405),
    drawingPlace("left", "恵庭", "Eniwa", 575, 1260),
    drawingPlace("right", "江別", "Ebetsu", 2425, 1260),
    drawingLabel("route-straight", "12", 1500, 1210, 250),
    drawingLabel("route-left", "36", 950, 1770, 250),
    drawingLabel("route-right", "275", 2050, 1770, 200),
  ],
  "advance-panel": [
    drawingPlace("left", "恵庭", "Eniwa", 650, 420),
    drawingLabel("distance", "300m", 665, 1575, 210),
  ],
  "junction-panel": [drawingPlace("left", "恵庭", "Eniwa", 650, 420)],
  "advance-roadname": [
    drawingPlace("first", "岩見沢", "Iwamizawa", 865, 405),
    drawingPlace("second", "倶知安", "Kutchan", 2135, 405),
    drawingPlace("left", "苫小牧", "Tomakomai", 655, 1315),
    drawingPlace("right", "北広島", "Kitahiroshima", 2345, 1315),
    drawingLabel("route-straight", "36", 1500, 1320, 250),
    plaque(1852), drawingLabel("distance", "300m", 1500, 2380, 210),
  ],
  "junction-roadname": [
    drawingPlace("first", "岩見沢", "Iwamizawa", 865, 405),
    drawingPlace("second", "倶知安", "Kutchan", 2135, 405),
    drawingPlace("left", "苫小牧", "Tomakomai", 655, 1285),
    drawingPlace("right", "北広島", "Kitahiroshima", 2345, 1285),
    drawingLabel("route-straight", "36", 1500, 1320, 250),
    { ...plaque(1826), y: 1916,
      size: dimensionedRoadnames["junction-roadname"].height / 195 * 100,
      roadLength: dimensionedRoadnames["junction-roadname"].width * 195 / dimensionedRoadnames["junction-roadname"].height },
  ],
  "route-confirmation": [
    { id: "destination-frame", kind: "enclosure", x: 1240, y: 1015, boxWidth: 1170, boxHeight: 660, boxBorderWidth: 15 },
    { ...drawingPlace("first", "岩見沢", "Iwamizawa", 1240, 105, 100, 50), landmarkWidth: 1020 },
    { ...drawingPlace("second", "美唄市", "Bibai", 1240, 760), landmarkWidth: 1020 },
    drawingLabel("route-straight", "12", 335, 745, 250),
    { ...drawingLabel("distance-first", "10km", 2695, 255, 300), distanceUnitRight: true },
    { ...drawingLabel("distance-second", "7km", 2695, 910, 300), distanceUnitRight: true },
  ],
};

const drawingArrow = (key, start, end, width = 150) => ({
  ...arrowPart(key, [start, end], width, width), baseWidth: width,
});
const drawingRoad = (key, start, end, width = 150) => ({
  ...roadPart(key, [start, end], width, width), baseWidth: width,
});
function drawingTurn(y, bottom) {
  const radius = 225;
  const center = [710, y + radius];
  const shaft = [935, center[1]];
  const turn = [710, y];
  const middle = [center[0] + radius / Math.SQRT2, center[1] - radius / Math.SQRT2];
  return [
    drawingArrow("left", turn, [230, y]),
    { ...arcRoadPart("bend", [shaft, middle, turn], 150), baseWidth: 150, label: "円弧道路" },
    drawingRoad("approach", [935, bottom], shaft),
  ];
}

const drawingArrows = {
  advance: [
    drawingArrow("straight", [2195, 1230], [2195, 663]),
    drawingArrow("left", [2195, 1763], [648, 1763]),
    drawingRoad("approach", [2195, 2126], [2195, 1230]),
  ],
  junction: [
    drawingArrow("straight", [1500, 1230], [1500, 663]),
    drawingArrow("left", [1500, 1820], [202, 1820]),
    drawingArrow("right", [1500, 1820], [2798, 1820]),
    drawingRoad("approach", [1500, 2200], [1500, 1230]),
  ],
  "advance-panel": drawingTurn(928, 1410),
  "junction-panel": drawingTurn(986.465, 1678.25),
  "advance-roadname": [
    drawingArrow("straight", [1500, 1350], [1500, 763]),
    drawingArrow("left", [1500, 1858.165], [202, 1858.165]),
    drawingArrow("right", [1500, 1858.165], [2798, 1858.165]),
    drawingRoad("approach", [1500, 2226], [1500, 1350]),
  ],
  "junction-roadname": [
    drawingArrow("straight", [1500, 1350], [1500, 763], 157.5),
    drawingArrow("left", [1500, 1835.69115], [202, 1835.69115], 182.5),
    drawingArrow("right", [1500, 1835.69115], [2798, 1835.69115], 182.5),
    drawingRoad("approach", [1500, 2194], [1500, 1350], 157.5),
  ],
  "route-confirmation": [drawingArrow("straight", [337, 1294], [337, 114])],
};

const nationalOutlineY = shields.national.outline.map(([, y]) => y);
const nationalVisibleHeight = 2 / 3 * (Math.max(...nationalOutlineY) - Math.min(...nationalOutlineY)) + 12;
for (const [id, { page, width, height, innerFrame, shapes }] of Object.entries(standardContours)) {
  const { code, name } = templates[id];
  const items = drawingLabels[id].map(item => ({ ...item,
    ...(code.startsWith("108") && item.kind === "text" ? { lineGap: -30 } : {}),
  }));
  const routes = items.filter(item => item.id.startsWith("route-"));
  const parts = [...drawingArrows[id]];
  const legacyParts = [parts.map((_, index) => index)];
  shapes.slice(1).forEach(({ label, paths }, offset) => {
    const index = offset + 1;
    const drawingShield = `${id}/${index}`;
    const shield = drawingShields[drawingShield];
    if (shield) {
      const item = routes.shift();
      const { left, right, top, bottom } = shield;
      Object.assign(item, { kind: "route", route: "national", number: item.place, size: 100, autoSize: true,
        x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2) });
      if (code.startsWith("108")) item.figureScale = (bottom - top) / nationalVisibleHeight;
      legacyParts.push(item.id);
    } else if (label === "通称名の外枠") {
      legacyParts.push("street-name");
    } else {
      legacyParts.push([parts.length]);
      parts.push({ key: `drawing-${index}`, label, contourPaths: paths, points: drawContours(paths).points,
        ...(id === "route-confirmation" ? { replacement: "destination-frame" } : {}) });
    }
  });
  templates[`drawing-${id}`] = {
    code, name, width, height, innerFrame: id === "junction-roadname" ? dimensionedJunction.frame[1] : innerFrame,
    drawingPage: page, drawingWidth: width, drawingHeight: height,
    ...(id === "route-confirmation" ? {} : { layoutReference: id }),
    ...fixedLayout(items, ...parts),
  };
  if (id === "route-confirmation") templates[`drawing-${id}`].archived = true;
  const previousPoints = drawContours(shapes[0].paths).points;
  const previousX = previousPoints.map(point => point[0]), previousY = previousPoints.map(point => point[1]);
  Object.assign(templates[`drawing-${id}`].layouts.cross, { legacyParts,
    legacyPivot: [(Math.min(...previousX) + Math.max(...previousX)) / 2, (Math.min(...previousY) + Math.max(...previousY)) / 2] });
}

// The official 105-A example in the Kinki PDF has no dimensioned layout sheet.
// Board size and nominal Japanese/distance height follow the Tottori reference.
templates["drawing-direction-distance"] = {
  code: "105-A", name: "方面、方向及び距離", width: 1600, height: 1000, archived: true,
  description: "寸法資料による作例",
  ...fixedLayout([
    drawingPlace("straight", "札幌", "Sapporo", 685, 205, 200 / 3, 0),
    drawingPlace("right", "江別", "Ebetsu", 915, 530, 200 / 3, 0),
    drawingPlace("left", "恵庭", "Eniwa", 685, 855, 200 / 3, 0),
    drawingLabel("distance-straight", "4", 1210, 115, 200), drawingLabel("unit-straight", "km", 1400, 165, 100),
    drawingLabel("distance-right", "5", 190, 440, 200), drawingLabel("unit-right", "km", 385, 490, 100),
    drawingLabel("distance-left", "7", 1210, 765, 200), drawingLabel("unit-left", "km", 1400, 815, 100),
  ],
  arrowPart("straight", [[200, 280], [200, 52]], 68, 68),
  arrowPart("right", [[1230, 484], [1510, 484]], 68, 68),
  arrowPart("left", [[335, 814], [55, 814]], 68, 68),
  signRule("upper-divider", [15, 333], [1585, 333]),
  signRule("lower-divider", [15, 658], [1585, 658])),
};

// Dimensioned sign families traced from the construction drawings in the
// latter part of zushu_16_1-16.pdf.  Coordinates in these templates are mm.
function dimensionedTemplate(id, code, name, width, height, page, items, ...parts) {
  templates[id] = {
    code, name, width, height, drawingPage: page, drawingWidth: width, drawingHeight: height,
    ...fixedLayout(items, ...parts),
  };
}
export const directionLayoutDefaults = {
  "108-A": "drawing-direction-123",
  "108の2-A": "drawing-direction-127",
  "108-B": "drawing-direction-139-left",
  "108の2-B": "drawing-direction-140-left",
};

const hokkaidoPlaces = {
  2: [["札幌", "Sapporo"], ["小樽", "Otaru"], ["旭川", "Asahikawa"], ["函館", "Hakodate"],
    ["帯広", "Obihiro"], ["釧路", "Kushiro"], ["稚内", "Wakkanai"], ["網走", "Abashiri"]],
  3: [["岩見沢", "Iwamizawa"], ["苫小牧", "Tomakomai"], ["北広島", "Kitahiroshima"], ["富良野", "Furano"],
    ["喜茂別", "Kimobetsu"], ["留寿都", "Rusutsu"], ["新得町", "Shintoku"], ["美瑛町", "Biei"]],
  4: [["中島公園", "Nakajima Park"], ["大沼公園", "Onuma Park"], ["円山公園", "Maruyama Park"],
    ["真駒内駅", "Makomanai Sta."], ["南千歳駅", "Minami-Chitose Sta."], ["小樽築港", "Otaru-Chikko"]],
};
const hokkaidoRoadNames = [["北一条通", ""], ["創成川通", ""], ["羊ヶ丘通", ""]];

for (const [layoutIndex, source] of directionLayouts.entries()) {
  const { page, variant, model, code, width, height, frame, fields, routes, distances, enclosure, roadName } = source;
  const id = `drawing-direction-${page}${variant === "左折" ? "-left" : variant === "右折" ? "-right" : ""}`;
  const items = [], textLayouts = {};
  if (enclosure) {
    const [left, top, right, bottom] = enclosure;
    items.push({ id: "destination-frame", kind: "enclosure", x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2),
      boxWidth: right - left, boxHeight: bottom - top, boxBorderWidth: 15, boxFillMode: "transparent" });
  }
  fields.forEach(({ ja, roman }, index) => {
    const [left, top, , h] = ja[0], [last, , lastWidth] = ja.at(-1);
    const placeChoices = hokkaidoPlaces[ja.length].map(([name, reading]) => [name, roman ? reading : ""]);
    const [place, reading] = placeChoices[(layoutIndex + index) % placeChoices.length];
    const item = drawingPlace(`destination-${index + 1}`, place, reading, Math.round((left + last + lastWidth) / 2), top, h / 3, -30);
    items.push({ ...item, placeChoices });
    textLayouts[item.id] = { ja, ...(roman ? { roman: [roman] } : {}), split: "cells", fitRoman: true };
  });
  distances.forEach((box, i) => {
    const [x, y, w, h] = box;
    const item = drawingLabel(`distance-${i + 1}`, "300m", Math.round(x + w / 2), Math.round(y + h / 2), h);
    items.push({ ...item, distanceDigits: false });
    textLayouts[item.id] = { ja: [box] };
  });
  routes.forEach(({ box: [x, y, w, h] }, i) => {
    items.push({ id: `route-${i + 1}`, kind: "route", route: "national", number: ["12", "5", "36"][i],
      x: Math.round(x + w / 2), y: Math.round(y + h / 2), size: 100, autoSize: true,
      figureScale: h / nationalVisibleHeight });
  });
  if (roadName) {
    const scale = 280 / 195;
    items.push({ ...plaque(986), x: 1300, y: 986 + Math.round(62.5 * scale),
      size: scale * 100, roadLength: 1212 / scale, place: hokkaidoRoadNames[0][0], placeChoices: hokkaidoRoadNames });
  }
  const arrows = directionRoadPrimitives(source).map(({ points, arrow, arc, width = 150 }, i) => {
    const key = `dimensioned-road-${i + 1}`;
    const part = arc ? arcRoadPart(key, points, width)
      : arrow ? arrowPart(key, points, width, width) : roadPart(key, points, width, width);
    return { ...part, baseWidth: width, label: arc ? "円弧道路" : arrow ? "矢印" : "直線道路" };
  });
  const name = code === "108-A" || code === "108-B" ? "方面及び方向の予告" : "方面及び方向";
  dimensionedTemplate(id, code, name, width, height, page, items, ...arrows);
  Object.assign(templates[id], {
    description: model ?? variant, innerFrame: frame, textLayouts, directionLayout: source,
    archived: id !== directionLayoutDefaults[code],
  });
}

const legacyDimensionBox = (id, x, y, boxWidth, boxHeight, extra = {}) => ({
  id, kind: "textbox", x, y, place: "", roman: "", boxWidth, boxHeight,
  boxPaddingX: 0, boxPaddingY: 0, boxBorderWidth: 10, boxFillMode: "transparent", ...extra,
});

// Use the B-45 frame section and road tools. The cell positions come from
// the photographed approach, see template-sources.md.
function interchangeRow(id, number, place, subtitle, top, isRoute) {
  const green = expresswayPanel.color;
  const ink = isRoute ? green : "#ffffff";
  const fill = isRoute ? "#ffffff" : green;
  return {
    id, kind: "expressway", x: 3390, y: top + 390, size: 200,
    badgeWidth: 870, badgeHeight: 260, badgeBackground: fill, badgeRole: isRoute ? "route" : "ic",
    place, roman: number, subtitle,
    badgeParts: {
      code: { x: -245, y: 0, size: 75, boxWidth: isRoute ? 355 : 295, boxHeight: 160,
        boxAutoFit: false, boxFillMode: "custom", boxFillColor: ink, boxTextColor: fill, boxBorderWidth: 0 },
      name: { x: 162, y: -35, size: 63, boxTextColor: ink, spacing: isRoute ? 14 : 39 },
      subtitle: { x: 162, y: 49, size: isRoute ? 65 : 78, boxTextColor: ink },
    },
  };
}

export const interchangeRows = [
  interchangeRow("highway", "E1A", "伊勢湾岸道", "ISEWANGAN EXP", 820, true),
  interchangeRow("ic", "15", "みえ川越", "Mie-Kawagoe", 1340, false),
];

templates["drawing-mie-kawagoe"] = {
  archived: true, // Preserve the original geometry for saved projects.
  code: "108-A", name: "高速道路名とIC名の併記", description: "みえ川越IC・写真からの推定寸法",
  layoutReference: "mie-kawagoe-b45", referencePage: 116,
  width: 4400, height: 3000, drawingWidth: 4400, drawingHeight: 3000,
  innerFrame: [["M",35,15],["L",4365,15],["C",4376,15,4385,24,4385,35],
    ["L",4385,2965],["C",4385,2976,4376,2985,4365,2985],["L",35,2985],
    ["C",24,2985,15,2976,15,2965],["L",15,35],["C",15,24,24,15,35,15],["Z"]],
  ...fixedLayout([
    drawingPlace("nagoya", "名古屋", "Nagoya", 1373, 103, 100, -30),
    drawingPlace("kuwana", "桑名", "Kuwana", 2600, 103, 100, -30),
    drawingPlace("route-title", "国道1号", "Route", 920, 1328, 100, -30),
    { ...drawingLabel("distance-main", "200m", 2100, 2655, 210), distanceDigits: false },
    { id: "route-national", kind: "route", route: "national", number: "23", x: 2100, y: 1310,
      size: 100, autoSize: true, figureScale: 500 / nationalVisibleHeight },
    ...interchangeRows,
  ],
  arrowPart("straight", [[2100, 2492], [2100, 710]], 150, 150),
  arrowPart("left", [[2100, 2130], [340, 2130]], 150, 150),
  arrowPart("right", [[2100, 2130], [4020, 2130]], 150, 150)),
  textLayouts: {
    "text-nagoya": { ja: [[773, 103, 300, 300, 3, 450]], roman: [[923, 463, 900, 150]] },
    "text-kuwana": { ja: [[2225, 103, 300, 300, 2, 450]], roman: [[2225, 463, 750, 150]] },
    "text-route-title": { ja: [[170, 1328, 300, 300, 4, 400]], roman: [[170, 1688, 750, 150]] },
    "distance-main": { ja: [[1755, 2550, 690, 210]] },
  },
};

// The completed Mie-Kawagoe example uses the text cells and resizable frame
// of 108の3. Keep the two rows and the English Route label independently editable.
const mieBase = templates["drawing-advance-roadname"];
const mieDestination = {
  kind: "text", size: 100, y: 405, dy: -18.131384482144526, x: 865,
  drawingTextPreset: "drawing-advance-roadname/text-first",
  lineGap: -65.76480495114507, spacing: -23, figureScale: 0.9655620517261849,
};
const mieRoute = {
  kind: "text", x: 655, y: 1315, language: "ja", widthScale: 104, japaneseWidthScale: 94,
  drawingTextPreset: "drawing-advance-roadname/text-left", lineGap: -30, spacing: 35,
};
const [mieHighway, mieIC] = interchangeRows;
const mieBadgeWidth = 662.3393226505843;
templates["drawing-mie-kawagoe-ic"] = {
  code: "108-A", name: "高速道路名とIC名の併記", description: "みえ川越IC・作例",
  width: 3400, height: 2800, innerFrame: mieBase.innerFrame,
  drawingWidth: mieBase.drawingWidth, drawingHeight: mieBase.drawingHeight,
  layoutReference: mieBase.layoutReference, drawingPage: mieBase.drawingPage,
  ...fixedLayout([
    { id: "route-straight", kind: "route", x: 1500, y: 1350, dx: 117.2, dy: -10.8,
      size: 100, figureScale: 0.8697001103270942, route: "national", number: "23", autoSize: true },
    { ...mieDestination, id: "text-first", dx: 152.78459335920388, place: "名古屋", roman: "Nagoya" },
    { ...mieRoute, id: "text-left", dx: 68.7, dy: 435.7, size: 100, place: "国道1号", roman: "", latinFont: "regular" },
    { ...drawingLabel("distance", "200m", 1500, 2380, 210), dx: 143.6, dy: 221.9,
      drawingTextPreset: "drawing-advance-roadname/distance" },
    { ...mieDestination, id: "text-1", dx: 1199.1641888148704, place: "桑名", roman: "Kuwana" },
    { ...mieHighway, id: "expressway-1", x: 1981, y: 732, dx: 585.8, dy: 533.5,
      badgeWidth: mieBadgeWidth, badgeHeight: 264.465821018267, subtitle: "ISEWANGAN EXPWY",
      badgeParts: {
        code: { ...mieHighway.badgeParts.code, hidden: true },
        name: { ...mieHighway.badgeParts.name, x: 0, y: -31.47602711919808, size: 92.74010374746533 },
        subtitle: { ...mieHighway.badgeParts.subtitle, x: 17.655425338971327, y: 90.36040347351843,
          size: 118.81110752801439, widthScale: 72 },
      } },
    { ...mieIC, id: "expressway-2", x: 1981, y: 1252, dx: 585.7606773494158, dy: 538,
      badgeWidth: mieBadgeWidth, badgeParts: {
        code: { ...mieIC.badgeParts.code, x: -190.85675275672315, y: 15.51065594310603, size: 69.31983253392458, widthScale: 99 },
        name: { ...mieIC.badgeParts.name, x: 121.15129819122399, y: -28.846530537698982, size: 77.13818636685625, widthScale: 75 },
        subtitle: { ...mieIC.badgeParts.subtitle, x: 122.1767328454182, y: 67.62405584283351, size: 86.06721447438825, widthScale: 98 },
      } },
    { ...mieRoute, id: "text-2", dx: -218.9, dy: 428.4, size: 83, place: "", roman: "Route",
      latinFont: "bold", placeLatinFont: "bold", distanceDigitStyle: "latin" },
  ],
  drawingArrow("straight", [1617.2, 1578.7], [1617.2, 594.6590961856286]),
  drawingArrow("left", [1558.6, 2138.565], [260.6, 2138.565]),
  drawingArrow("right", [1558.6, 2138.565], [2957.0507765969875, 2138.565]),
  drawingRoad("approach", [1617.2, 2454.7], [1617.2, 1578.7])),
};

// 106-A variants keep the route symbol and northbound arrow in their own
// column. The destinations and distances are laid out as evenly spaced rows.
for (const [rows, width, height] of [
  [2, 2200, 1400], [2, 2600, 1400], [2, 2800, 1400], [2, 3000, 1400],
  [3, 2200, 2000], [3, 2600, 1800], [3, 3000, 1800],
]) {
  const id = `drawing-106-a-${rows}r-${width}`;
  const rowNames = rows === 2
    ? width === 2200 ? [["琴似", "Kotoni", "30km"], ["石山", "Ishiyama", "50km"]]
      : [["日本橋", "Nihonbashi", "30km"], ["日比谷", "Hibiya", "50km"]]
    : b31Names(width);
  const b28 = rows === 2 && width === 2800;
  const b31 = rows === 3 && width === 2200;
  const draft = b31 ? "106-a-b31-layout" : rows === 2 && width === 2200 ? "106-a-layout" : b28 ? "106-a-b28-layout" : null;
  const placeX = b28 ? 1240 : Math.round(1045 + (width - 2200) / 2);
  const rowY = rows === 2 ? (b28 ? [405, 1060] : [415, 1075]) : b31 ? [405, 1045, 1685] : [415, 950, 1485];
  const distanceX = width - 105;
  const routeX = b28 ? 337 : 357;
  const items = [
    { id: "route-national", kind: "route", route: "national", number: "12", x: routeX, y: b31 ? 957 : b28 ? 768 : height / 2 + 65,
      size: 100, autoSize: true, figureScale: 500 / nationalVisibleHeight },
    ...(b28 ? drawingLabels["route-confirmation"].filter(item => item.kind === "enclosure") : []),
    ...rowNames.flatMap(([place, roman, distance], index) => [
      { ...drawingPlace(rows === 2 ? ["north", "south"][index] : ["north", "middle", "south"][index],
        place, roman, placeX, rowY[index] - 300, 100, b28 && index === 0 ? 50 : 60), landmarkWidth: b28 ? 1020 : 690 },
      { ...drawingLabel(rows === 2 ? ["distance-north", "distance-south"][index] : `distance-${index + 1}`,
        distance, distanceX, rowY[index] - 150, 300), distanceUnitRight: true },
    ]),
  ];
  dimensionedTemplate(id, "106-A", "方面及び距離", width, height, b31 ? 110 : b28 ? 109 : draft ? 104 : undefined, items,
    arrowPart("straight", [[routeX, b31 ? 1894 : b28 ? 1295 : height - 125], [routeX, b31 ? 106 : 115]], 150, 150));
  if (b31) {
    templates[id].referenceFormat = "svg";
    templates[id].lineFrame = { ...frames.line, inset: 22.5, radius: 13, strokeWidth: 15 };
  }
  Object.assign(templates[id], { distanceLayout: { rows, width }, archived: id !== "drawing-106-a-2r-2200",
    layoutReference: draft, ...(b28 ? { innerFrame: standardContours["route-confirmation"].innerFrame } : {}) });
}
function b31Names(width) {
  return width === 2200
    ? [["琴似", "Kotoni", "30km"], ["石山", "Ishiyama", "12km"], ["上野", "Ueno", "50km"]]
    : [["日本橋", "Nihonbashi", "30km"], ["琴似", "Kotoni", "12km"], ["日比谷", "Hibiya", "50km"]];
}

// 16-101 through 16-112. Two sheets use B-27 and two use B-36.
// Each row lists the occupied Japanese and distance digit cells separately.
const distanceDrawings = [
  [104, "B-22", 2200, 1400, 700, 390, 357, [2, 2], [2, 2]],
  [105, "B-24", 2400, 1400, 735, 390, 380, [2, 2], [3, 2]],
  [106, "B-25", 2500, 1400, 670, 360, 343, [3, 2], [2, 2]],
  [107, "B-27", 2700, 1400, 695, 360, 350, [3, 2], [3, 3]],
  [108, "B-27", 2700, 1400, 785, 360, 357, [3, 3], [2, 2], 1],
  [109, "B-28", 2800, 1400, 730, 360, 337, [3, 3], [3, 3], 1],
  [110, "B-31", 2200, 2000, 700, 390, 357, [2, 2, 2], [2, 2, 2]],
  [111, "B-33", 2400, 2000, 735, 390, 360, [2, 2, 2], [3, 3, 3]],
  [112, "B-34", 2500, 2000, 670, 360, 343, [3, 2, 3], [2, 2, 2]],
  [113, "B-36", 2700, 2000, 695, 360, 350, [3, 2, 3], [3, 3, 3]],
  [114, "B-36", 2700, 2000, 785, 360, 357, [3, 3, 3], [2, 2, 2], 2],
  [115, "B-37", 2800, 2000, 730, 360, 337, [3, 3, 3], [3, 3, 3], 2],
];
for (const [page, model, width, height, left, pitch, routeX, counts, digits, framed] of distanceDrawings) {
  const rows = counts.length;
  const prefix = `drawing-106-a-${rows}r-${width}`;
  const id = page === 108 || page === 114 ? `${prefix}-framed` : prefix;
  if ([104, 109, 110].includes(page)) {
    templates[id].distanceLayout.model = model;
    continue;
  }
  const topByRow = rows === 2 ? (framed ? [105, 760] : [115, 775])
    : framed ? [90, 710, 1360] : [105, 745, 1385];
  const samples = {
    2: [["琴似", "Kotoni"], ["石山", "Ishiyama"], ["上野", "Ueno"]],
    3: [["日本橋", "Nihonbashi"], ["日比谷", "Hibiya"], ["千駄木", "Sendagi"]],
  };
  const items = [{ id: "route-national", kind: "route", route: "national", number: "12", x: routeX,
    y: height / 2 + (rows === 2 ? 70 : -43), size: 100, autoSize: true, figureScale: 500 / nationalVisibleHeight }];
  const textLayouts = {};
  counts.forEach((count, index) => {
    const top = topByRow[index], span = 300 + (count - 1) * pitch;
    const [place, roman] = samples[count][index];
    const name = rows === 2 ? ["north", "south"][index] : ["north", "middle", "south"][index];
    const label = drawingPlace(name, place, roman, left + span / 2, top);
    const digitCount = digits[index];
    const unitX = width - 345, digitWidth = digitCount === 3 ? 510 : 345;
    const distance = { ...drawingLabel(rows === 2 ? `distance-${name}` : `distance-${index + 1}`,
      digitCount === 3 ? `${125 + index * 25}km` : `${30 + index * 15}km`, width - 105, top + 150, 300),
      distanceUnitRight: true };
    items.push(label, distance);
    textLayouts[label.id] = { ja: [[left, top, 300, 300, count, pitch]],
      roman: [[left, top + (framed != null ? 350 : 360), span, 150]] };
    textLayouts[distance.id] = { ja: [[unitX - 30 - digitWidth, top, digitWidth / digitCount, 300, digitCount],
      [unitX, top + 150, 240, 150]], split: "metric" };
    if (index === framed) items.push({ id: "destination-frame", kind: "enclosure",
      x: left + span / 2, y: top + 255, boxWidth: span + 150, boxHeight: 660, boxBorderWidth: 15 });
  });
  dimensionedTemplate(id, "106-A", "方面及び距離", width, height, page, items,
    arrowPart("straight", [[routeX, height - 105], [routeX, topByRow[0]]], 150, 150));
  Object.assign(templates[id], { distanceLayout: { rows, width, model }, textLayouts, archived: true,
    layoutReference: `106-a-page-${page}-layout`, lineFrame: { ...frames.line, inset: 22.5, radius: 13, strokeWidth: 15 } });
}
for (const template of Object.values(templates)) {
  if (!template.distanceLayout || template.distanceLayout.model) continue;
  template.distanceLayout.legacy = true;
  // Apply the 106-A distance proportions to older board sizes without a dedicated sheet.
  if (!template.layoutReference) {
    template.textLayouts = Object.fromEntries(template.layouts.cross.items.filter(item => item.distanceUnitRight).map(item => {
      const top = item.y - 150;
      const unitLeft = item.x - 240;
      return [item.id, { ja: [[unitLeft - 30 - 345, top, 345, 300], [unitLeft, top + 150, 240, 150]], split: "metric" }];
    }));
  }
}
templates["drawing-106-a-b22"] = {
  ...templates["drawing-106-a-2r-2200"], archived: true, hideInStart: true,
};
Object.assign(templates["drawing-route-confirmation"], {
  distanceLayout: { rows: 2, width: 2800 }, layoutReference: "106-a-b28-layout",
});

// Sheet 16-72: overall arrow size is 1.3h × h. The undimensioned
// corners follow the traced proportions of the two closed outlines.
const landmarkArrowHalf = [[0, 0.365], [0.95, 0.365], [0.55, 0], [0.8, 0], [1.3, 0.48], [0, 0.48]];
const roadsideArrowHalf = [[0, 0.38], [0.835, 0.38], [0.45, 0], [0.81, 0], [1.3, 0.48], [0, 0.48]];
function landmarkArrowPaths(x, y, h, span = 1.3 * h, half = landmarkArrowHalf) {
  const headScale = Math.min(h, span / 1.3);
  const shaftExtension = span - 1.3 * headScale;
  return [false, true].map(mirror => [
    ...half.map(([px, py], i) =>
      [i ? "L" : "M", x + (px ? shaftExtension + px * headScale : 0), y + (mirror ? 1 - py : py) * h]),
    ["Z"],
  ]);
}

export function landmarkArrowPart(key, line, width, roadside = false) {
  const [[x, y], [headX, headY]] = line;
  const span = Math.hypot(headX - x, headY - y);
  const ux = (headX - x) / (span || 1), uy = (headY - y) / (span || 1);
  const contourPaths = landmarkArrowPaths(0, -width / 2, width, span, roadside ? roadsideArrowHalf : landmarkArrowHalf)
    .map(path => path.map(([command, px, py]) =>
      command === "Z" ? ["Z"] : [command, x + ux * px - uy * py, y + uy * px + ux * py]));
  return { key, label: "著名地点の矢印", landmarkArrow: true, roadside, line, baseWidth: width, baseAngle: 0,
    head: [ux, uy], tail: [-ux, -uy], headPointIndices: [4, 10], tailIndices: [0, 6],
    contourPaths, points: drawContours(contourPaths).points };
}

// 114-B place-name panel is dimensioned by the standard's character formula:
// H = 2.6h and W = h(1.2n + 5.2), where h is character height and n is count.
const placeSamples = {
  2: ["札幌", "Sapporo"],
  3: ["円山駅", "Maruyama Sta."],
  4: ["大通公園", "Odori Park"],
  5: ["中島公園駅", "Nakajima Koen Sta."],
  6: ["北海道大学前", "Hokkaido University"],
  7: ["札幌市資料館前", "Sapporo Archives"],
  8: ["北海道近代美術館", "Hokkaido Museum of Modern Art"],
  9: ["北海道立総合体育館前", "Hokkaido Sports Center"],
  10: ["札幌市中央図書館入口前", "Sapporo Central Library"],
  11: ["北海道大学総合博物館前", "Hokkaido University Museum"],
  12: ["札幌市青少年科学館正面前", "Sapporo Science Center"],
};

export const landmarkPanelDefault = "drawing-114-a-a3-3";

// Coordinates follow the dimension chains on the corresponding PDF sheets.
// A row gives the first cell's left/top, cell width, count, pitch, optional arrow, and optional pictogram.
const landmarkPanels = [
  ["a1-2", "A-1", 45, 900, 500, 200, [[170, 80, 200, 2, 360]]],
  ["a1-3", "A-1", 45, 900, 500, 200, [[110, 80, 200, 3, 240]]],
  ["a2", "A-2", 45, 1100, 500, 200, [[90, 80, 200, 4, 240]]],
  ["a5", "A-5", 45, 1400, 500, 200, [[120, 80, 200, 5, 240]]],
  ["a3-2", "A-3", 49, 1200, 500, 200, [[160, 80, 200, 2, 360, [840, 1100]]]],
  ["a3-3", "A-3", 49, 1200, 500, 200, [[100, 80, 200, 3, 240, [840, 1100]]]],
  ["a11", "A-11", 55, 1200, 900, 200, [[100, 80, 200, 3, 240, [840, 1100]], [420, 480, 200, 2, 480, [360, 100]]]],
  ["a12", "A-12", 54, 1300, 900, 200, [[510, 80, 200, 3, 240, null, ["train", 110]], [510, 480, 200, 2, 480, null, ["bus", 110]]]],
  ["a13", "A-13", 55, 1400, 900, 200, [[80, 80, 200, 4, 240, [1060, 1320]], [80, 480, 200, 3, 360, [1060, 1320]]]],
  ["a14", "A-14", 54, 1500, 900, 200, [[490, 80, 200, 4, 240, null, ["train", 90]], [490, 480, 200, 3, 360, null, ["bus", 90]]]],
  ["b3-2", "B-3", 82, 1800, 800, 300, [[235, 145, 300, 2, 550, [1260, 1650]]]],
  ["b3-3", "B-3", 82, 1800, 800, 300, [[150, 145, 300, 3, 360, [1260, 1650]]]],
  ["b19", "B-19", 91, 1800, 1400, 300, [[150, 130, 300, 3, 360, [1260, 1650]], [630, 760, 300, 2, 720, [540, 150]]]],
  ["b21", "B-21", 92, 2100, 1400, 300, [[120, 130, 300, 4, 360, [1590, 1980]], [120, 760, 300, 3, 540, [1590, 1980]]]],
  ["b25", "B-25", 93, 2500, 1400, 300, [[620, 130, 300, 5, 360, [530, 140]], [140, 760, 240, 6, 300, [1970, 2360]]]],
];
for (const [key, model, page, width, height, h, rows] of landmarkPanels) {
  const id = `drawing-114-a-${key}`;
  const items = [], arrows = [], textLayouts = {}, symbolBoxes = [];
  rows.forEach(([left, top, cellWidth, count, pitch, ends, icon], index) => {
    const span = (count - 1) * pitch + cellWidth;
    const romanTop = top + 1.2 * h;
    const [place, roman] = icon
      ? (icon[0] === "train" ? { 3: ["札幌駅", "Sapporo Sta."], 4: ["新札幌駅", "Shin-Sapporo Sta."] }
        : { 2: ["バス", "Buses"], 3: ["バス停", "Bus Stop"] })[count]
      : index === 1 && count === 3 ? ["札幌駅", "Sapporo Sta."] : placeSamples[count];
    const name = drawingPlace(`landmark-${index + 1}`, place, roman, left + span / 2, top, h / 3, h / 5);
    items.push(name);
    textLayouts[name.id] = { ja: [[left, top, cellWidth, h, count, pitch]], roman: [[left, romanTop, span, h / 2]] };
    if (icon) {
      const [kind, iconLeft] = icon;
      const size = 1.7 * h;
      items.push({ id: `landmark-icon-${index + 1}`, kind, size: size / 3, x: iconLeft + size / 2, y: top + size / 2 });
      symbolBoxes.push([iconLeft, top, size, size]);
    }
    if (ends) {
      const arrowY = top + h / 2;
      arrows.push(landmarkArrowPart(`landmark-direction-${index + 1}`, ends.map(x => [x, arrowY]), h));
      // Figure 20 adds a distance below the direction arrow.
      const distance = signLabel(`landmark-distance-${index + 1}`, index ? "500m" : "2km",
        (ends[0] + ends[1]) / 2, romanTop + h / 4, h / 3, { distanceDigits: false });
      items.push(distance);
      textLayouts[distance.id] = { ja: [[Math.min(...ends), romanTop, Math.abs(ends[1] - ends[0]), h / 2]] };
    }
  });
  dimensionedTemplate(id, "114-A", "著名地点", width, height, page, items, ...arrows);
  Object.assign(templates[id], {
    archived: id !== landmarkPanelDefault, boardColor: "#ffffff", landmarkFrame: h / 10,
    landmarkLayout: { model, rows: rows.length, counts: rows.map(row => row[3]), symbolBoxes }, textLayouts,
  });
}

for (const h of [100, 200]) {
  for (let n = 2; n <= 12; n++) {
    const width = Math.round(h * (1.2 * n + 5.2));
    const height = 2.6 * h;
    const [place, roman] = placeSamples[n] ?? placeSamples[12];
    const textWidth = h * (1.2 * n - 0.2);
    const id = `drawing-114-b-${h}-${n}`;
    dimensionedTemplate(id, "114-B", `著名地点（${n}文字・h=${h}）`, width, height, 75, [
      { ...drawingPlace("landmark", place, roman, Math.round(2.95 * h + textWidth / 2), Math.round(0.43 * h), h / 3, 60),
        landmarkWidth: textWidth, spacing: 60 },
    ], landmarkArrowPart("right", [[width - 2.15 * h, 0.93 * h], [width - 0.85 * h, 0.93 * h]], h));
    Object.assign(templates[id], { boardColor: "#ffffff", capsuleModule: h,
      archived: h !== 100 || n !== 5, hideInStart: h === 100 && n !== 5,
      ...(n === 5 && h === 100 ? { name: "著名地点（114-B）" } : {}),
      // The five-character sheet is available for comparison. All counts share the same renderer.
      ...(n === 5 ? { layoutReference: "114-b-layout", referenceCharacterCount: 5 } : {}) });
  }
}

const roundedLandmark = templates["drawing-114-b-100-5"];
const roundedLandmarkLayout = roundedLandmark.layouts.cross;
dimensionedTemplate("drawing-114-b-rect", "114-B", "著名地点（114-B・四角型）",
  roundedLandmark.width, roundedLandmark.height, undefined,
  roundedLandmarkLayout.items.map(item => ({ ...item })),
  ...roundedLandmarkLayout.arrowSpecs.map((spec, index) => ({ ...spec, points: roundedLandmarkLayout.arrows[index] })));
Object.assign(templates["drawing-114-b-rect"], {
  boardColor: roundedLandmark.boardColor,
  rectangularLandmarkModule: roundedLandmark.capsuleModule,
  description: "四角型",
});

// Photo-based Sapporo intersection plate. The physical dimensions are estimates.
templates["drawing-sapporo-address"] = {
  code: "札幌市型", name: "交差点名（条丁目・日本語のみ）", description: "写真からの推定寸法",
  width: 1200, height: 300, boardColor: "#ffffff", doubleSided: true, finish: "paint",
  lineFrame: { ...frames.line, inset: 14, radius: 5, strokeWidth: 5 },
  ...fixedLayout([
    { ...drawingLabel("address-left", "北1", 315, 150, 213), dx: 27.87, figureScale: 0.95383 },
    { ...drawingLabel("address-right", "東11", 890, 150, 213), dx: -6.63, figureScale: 0.95383 },
  ]),
  textLayouts: {
    "address-left": { address: true, addressColumns: true, ja: [[70, 43.5, 490, 213]] },
    "address-right": { address: true, addressColumns: true, ja: [[645, 43.5, 490, 213]] },
  },
};

templates["drawing-sapporo-address-locality"] = {
  code: "札幌市型", name: "交差点名（旧型・地名と番地）", description: "写真からの推定寸法",
  width: 1200, height: 300, boardColor: "#ffffff", doubleSided: true, finish: "paint",
  lineFrame: { ...frames.line, inset: 14, radius: 5, strokeWidth: 5 },
  ...fixedLayout([
    { ...drawingLabel("locality-name", "西岡", 320, 150, 213), dx: 41 },
    drawingLabel("locality-number", "7-2", 895, 150, 213),
  ]),
  textLayouts: {
    "locality-name": { address: true, ja: [[65, 43.5, 510, 213]] },
    "locality-number": { address: true, addressNumber: true, ja: [[655, 43.5, 480, 213]] },
  },
};

// Bilingual signal plates, with independently editable direction pairs.
for (const [variant, caption, labels] of [
  ["regular", "細字", [["南19", "South19"], ["西8", "West 8"]]],
  ["bold", "太字", [["北7", "North 7"], ["西2", "West 2"]]],
  ["tall", "余白広め", [["北34", "North34"], ["東1", "East1"]]],
  ["tall-north33", "余白広め・北33東1", [["北33", "North33"], ["東1", "East1"]]],
]) {
  const tall = variant.startsWith("tall");
  const items = [], textLayouts = {};
  labels.forEach(([place, roman], index) => {
    const center = (tall ? [390, 912] : [330, 870])[index];
    const span = index === 0 ? 556 : 360;
    const item = drawingPlace(index === 0 ? "left" : "right", place, roman, center, tall ? 204 : 165, 100, tall ? 48 : 30);
    item.latinFont = variant === "bold" ? "bold" : "regular";
    items.push(item);
    textLayouts[item.id] = tall ? {
      signalAddress: true,
      ja: [[center - span / 2, 98, span, 212]],
      roman: [[center - span / 2, 358, span, 108]],
      romanSpacing: 9,
    } : {
      signalAddress: true,
      ja: [[center - 248, 45, 496, 240]],
      roman: [[center - 251, 315, 502, 125]],
    };
  });
  templates[`drawing-sapporo-address-${variant}`] = {
    code: "札幌市型", name: `交差点名（英語併記・${caption}）`, description: "写真からの推定寸法",
    width: 1200, height: tall ? 560 : 500, boardColor: "#ffffff",
    lineFrame: { ...frames.line, inset: tall ? 26 : 22, radius: 19, strokeWidth: tall ? 9 : 5 },
    ...fixedLayout(items), textLayouts,
  };
}

// Sheet 16-61: the shaped plate and the route number have separate layers.
for (const [key, source] of Object.entries(dimensionedRoutes)) {
  const id = `drawing-${key}`, code = key.toUpperCase();
  const [x, y] = source.center;
  dimensionedTemplate(id, code, "国道番号", source.width, source.height, key === "118-c" ? 65 : 64, [
    { id: "route-national", kind: "route", route: "national", number: "2", x, y, routeDrawing: key },
  ]);
  Object.assign(templates[id], { transparent: true, plateArtwork: source.plate, plateColor: "#d04750" });
}

for (const key of ["119-a", "119-b", "119-c"]) {
  const id = `drawing-${key}`, vertical = key === "119-c";
  const { width, height, paths } = dimensionedRoadnames[key];
  const x = key === "119-a" ? 365 : width / 2;
  dimensionedTemplate(id, key.toUpperCase(), vertical ? "道路通称名（A-38）" : "道路通称名（A-36）", width, height, 67, [
    { ...drawingPlace("street-name", vertical ? "大沼公園" : "石狩街道", vertical ? "" : "Ishikari Kaido", x, vertical ? 400 : 40, 100 / 3, 30),
      landmarkWidth: vertical ? 150 : 490, verticalPlace: vertical },
  ]);
  Object.assign(templates[id], { transparent: true, roadnameBase: paths });
}

// 124/125 stop-sign formats A/B/C.  These are set to the drawing's exact
// external dimensions; icon and wording are ordinary editable objects.
for (const [code, family, wording, page] of [["124", "bus", "バスのりば", 72], ["125", "train", "でんしゃのりば", 73]]) {
  for (const [variant, width, height] of [["a", 420, 810], ["b", 990, 420], ["c", 420, 660]]) {
    const horizontal = variant === "b";
    const icon = legacyDimensionBox(`${family}-icon-frame`, 210, horizontal ? 210 : 225,
      300, 300, { boxBorderWidth: 0 });
    const text = drawingLabel(`${family}-stop-label`, wording,
      horizontal ? 660 : 210, horizontal ? 210 : 510, 150);
    dimensionedTemplate(`drawing-${code}-${variant}`, code, `${wording}（${variant.toUpperCase()}）`, width, height, page, [
      icon, text,
      ...(horizontal ? [arrowPart("right", [[840, 210], [930, 210]], 30, 30)] : []),
    ]);
  }
}

// Emergency call, lay-by and emergency parking signs from sheet 16-60.
for (const [code, caption, kind, x, y, size] of [
  ["116-2", "非常電話", "phone", 300, 350, 500 / 3],
  ["116-3", "待避所", "layby", 290, 365, 100],
  ["116-4", "非常駐車帯", "emergencyBay", 295, 380, 100],
]) {
  dimensionedTemplate(`drawing-${code}`, code, caption, 600, 900, 63, [
    { id: "facility-icon", kind, x, y, size },
    drawingLabel("sign-caption", caption, 300, 760, 140),
  ]);
}

// Vector pictograms are separate movable parts, so the bus/train symbol can
// be replaced or repositioned independently from the stop wording.
function pictogramPart(key, paths, x, y) {
  const transformed = paths.map(path => path.map(([command, ...coords]) => {
    const shifted = [];
    for (let i = 0; i < coords.length; i += 2) shifted.push(coords[i] + x - 150, coords[i + 1] + y - 150);
    return [command, ...shifted];
  }));
  return { key, label: key, contourPaths: transformed, points: drawContours(transformed).points };
}
for (const [id, code] of [["bus", "124"], ["train", "125"]]) {
  const { figure } = dimensionedPictograms[id];
  for (const variant of ["a", "b", "c"]) {
    const template = templates[`drawing-${code}-${variant}`];
    const center = variant === "b" ? [210, 210] : [210, 225];
    const spec = pictogramPart(`${id}-pictogram`, figure, ...center);
    template.archived = true;
    template.layouts.cross.arrows.push(spec.points);
    const { points, ...arrowSpec } = spec;
    template.layouts.cross.arrowSpecs.push(arrowSpec);
  }
}

// B-70 uphill lane (2400 x 900), B-72 traffic-regulation segment (1500²),
// and B-73 bridge/pass-name boards (1700 x 1200).  Text fields use the
// drawing's measured cells and can be replaced directly in the editor.
dimensionedTemplate("drawing-climbing-lane-b70", "117の2-A", "登坂車線（B-70）", 2400, 900, 157, [
  drawingLabel("climbing-lane-ja", "登坂車線", 745, 300, 300),
  drawingLabel("climbing-lane-en", "SLOWER TRAFFIC", 745, 650, 150),
], arrowPart("straight", [[2010, 760], [2010, 180]], 90, 90));

dimensionedTemplate("drawing-regulation-b72", "交通規制区間", "交通規制区間（B-72）", 1500, 1500, 162, [
  drawingLabel("regulation-condition", "異常気象時", 750, 300, 200),
  drawingLabel("regulation-title", "通行規制区間", 750, 650, 300),
  drawingLabel("regulation-start", "起", 500, 1100, 250),
  drawingLabel("regulation-end", "点", 1000, 1100, 250),
]);

function namedPlateItems(main, sub) {
  return [
    drawingPlace("main", main === "橋" ? "豊平橋" : "中山峠", main === "橋" ? "Toyohira Bridge" : "Nakayama Pass", 850, 400),
    drawingLabel("name-sub-first", sub[0], 225, 960, 250),
    drawingLabel("name-sub-second", sub[1], 550, 960, 250),
    drawingLabel("distance-value", main === "橋" ? "120" : "835", 1075, 960, 300),
    drawingLabel("distance-unit", "m", 1480, 960, 240),
  ];
}
dimensionedTemplate("drawing-bridge-name-b73", "橋名", "橋名（B-73）", 1700, 1200, 163, namedPlateItems("橋", "橋長"),
  signRule("panel-divider", [0, 710], [1700, 710]));
dimensionedTemplate("drawing-pass-name-b73", "峠名", "峠名（B-73）", 1700, 1200, 159, namedPlateItems("峠", "標高"),
  signRule("panel-divider", [0, 710], [1700, 710]));

dimensionedTemplate("drawing-tunnel-name-b74", "トンネル名", "トンネル名（B-74）", 2300, 1200, 164, [
  signLabel("text-tunnel-name", "新忍路", 637, 250, 190, { spacing: 42 }),
  signLabel("text-tunnel-suffix", "トンネル", 1699, 275, 141, { spacing: 16 }),
  signLabel("text-tunnel-name-roman", "Shin'oshoro", 637, 535, 84),
  signLabel("text-tunnel-suffix-roman", "Tunnel", 1699, 535, 84),
  drawingLabel("tunnel-length", "延長", 525, 975, 250),
  drawingLabel("distance-length", "850 m", 1500, 950, 300),
]);

dimensionedTemplate("drawing-roadside-station-b76", "道の駅", "道の駅（B-76）", 2700, 1100, 165, [
  drawingLabel("roadside-station-title", "道<size=90>の</size>駅", 1605, 300, 300),
  drawingPlace("roadside-station-place", "七飯", "Nanae", 1475, 770),
  drawingLabel("roadside-station-distance", "2Km", 2300, 805, 220),
  { id: "roadside-station-icon", kind: "roadside", x: 495, y: 550, size: 240 },
], signRule("roadside-station-title-rule", [945, 410], [1935, 410]),
   landmarkArrowPart("straight", [[2325, 605], [2325, 125]], 300, true));
Object.assign(templates["drawing-roadside-station-b76"], {
  boardColor: "#ffffff",
  invertRoadsidePictogram: true,
  lineFrame: { ...frames.line, inset: 35, radius: 24, strokeWidth: 12 },
});
const tunnelSymbol = [
  [["M",0,240],["L",0,112],["C",0,32,76,0,150,0],["C",224,0,300,32,300,112],
    ["L",300,270],["L",0,270],["L",0,250],["L",275,260],["L",275,190],["L",0,216],["Z"]],
];
const carSymbol = [
  [["M",0,185],["L",0,153],["C",0,135,25,120,53,119],["L",86,79],["Q",93,73,110,73],["L",188,73],
    ["Q",199,73,210,84],["L",242,120],["L",284,120],["Q",300,120,300,135],["L",300,185],["Z"]],
  [["M",70,118],["L",95,87],["L",137,87],["L",137,118],["Z"]],
  [["M",149,87],["L",186,87],["L",220,118],["L",149,118],["Z"]],
  ...[54, 245].map(x => [["M",x-30,185],["C",x-30,145,x+30,145,x+30,185],["C",x+30,225,x-30,225,x-30,185],["Z"]]),
];
const radioSymbol = Array.from({ length: 9 }, (_, i) => {
  const x = i * 32, height = Math.min(155, 34 + i * 20);
  return [["M",x,150-height/2],["L",x+16,150-height/2],["Q",x+29,150,x+16,150+height/2],
    ["L",x,150+height/2],["Q",x+10,150,x,150-height/2],["Z"]];
});
const phoneSymbol = [
  [["M",0,0],["L",300,0],["L",300,300],["L",0,300],["Z"]],
  [["M",120,27],["C",87,23,65,52,73,108],["C",81,172,127,231,177,256],
    ["C",201,269,224,261,248,239],["Q",261,227,245,218],["L",210,193],
    ["Q",193,184,185,202],["Q",177,220,165,199],["L",105,106],["Q",99,93,118,96],
    ["Q",143,101,137,81],["L",126,36],["Q",123,28,120,27],["Z"]],
];
const laybySymbol = [
  [["M",125,-155],["L",250,-155],["L",250,465],["L",125,465],["Q",90,465,90,430],
    ["L",90,409],["Q",90,378,58,362],["L",-12,322],["Q",-40,305,-40,274],
    ["L",-40,23],["Q",-40,-7,-12,-24],["L",58,-64],["Q",90,-80,90,-112],["L",90,-127],["Q",90,-155,125,-155],["Z"]],
];
const emergencyBaySymbol = [
  ...laybySymbol,
  ...Array.from({ length: 6 }, (_, i) => {
    const y = -143 + i * 117;
    return [["M",143,y],["L",153,y],["L",153,y+50],["L",143,y+50],["Z"]];
  }),
];
export const pictogramPaths = {
  "landmark-arrow": landmarkArrowPaths(85, 100, 100),
  ...Object.fromEntries(Object.entries(dimensionedPictograms).map(([kind, { tile, figure }]) => [kind, [tile, ...figure]])),
  tunnel: tunnelSymbol, car: carSymbol, radio: radioSymbol, phone: phoneSymbol,
  layby: laybySymbol, emergencyBay: emergencyBaySymbol,
};

dimensionedTemplate("drawing-tunnel-entrance-b78", "トンネル入口", "トンネル入口・点灯（B-78）", 2300, 1200, 167, [
  drawingLabel("tunnel-entry-light", "点灯", 500, 450, 300),
  { id: "tunnel-car", kind: "car", x: 500, y: 890, size: 700 / 3 },
  { id: "tunnel-symbol", kind: "tunnel", x: 1550, y: 640, size: 400 },
]);
dimensionedTemplate("drawing-tunnel-radio-b78", "トンネル入口", "トンネル内AMラジオ（B-78）", 2300, 600, 167, [
  { id: "radio-symbol", kind: "radio", x: 400, y: 300, size: 650 / 3 },
  drawingLabel("radio-label", "AMラジオ", 1550, 300, 250),
]);
dimensionedTemplate("drawing-tunnel-exit-b79", "トンネル出口", "トンネル出口（B-79）", 1500, 500, 167, [
  drawingLabel("tunnel-exit-label", "消灯確認", 750, 250, 300),
]);

dimensionedTemplate("drawing-chain-area-a71", "チェーン着脱場", "チェーン着脱場（A-71）", 600, 900, 158, [
  drawingLabel("chain-area-label", "チェーン", 300, 760, 100),
], arrowPart("straight", [[300, 820], [300, 120]], 75, 75));
dimensionedTemplate("drawing-chain-area-b75", "チェーン着脱場", "チェーン着脱場（B-75）", 1250, 420, 158, [
  drawingLabel("chain-area-label", "チェーン", 850, 210, 150),
], arrowPart("right", [[1020, 210], [1180, 210]], 45, 45));

for (const [id, reference] of Object.entries({
  "drawing-106-a-b22": "106-a-layout",
  "drawing-116-2": "116-2-layout", "drawing-116-3": "116-3-layout", "drawing-116-4": "116-4-layout",
  "drawing-118-b": "118-b-layout", "drawing-118-c": "118-c-layout",
  "drawing-119-a": "119-a-layout", "drawing-119-b": "119-b-layout", "drawing-119-c": "119-c-layout",
  "drawing-bridge-name-b73": "bridge-b73", "drawing-pass-name-b73": "pass-b73",
  "drawing-tunnel-name-b74": "tunnel-b74", "drawing-roadside-station-b76": "roadside-b76",
  "drawing-tunnel-entrance-b78": "tunnel-b78", "drawing-tunnel-radio-b78": "radio-b78",
  "drawing-tunnel-exit-b79": "tunnel-b79", "drawing-chain-area-a71": "chain-a71",
  "drawing-chain-area-b75": "chain-b75", "drawing-regulation-b72": "regulation-b72", "drawing-climbing-lane-b70": "climbing-b70",
})) templates[id].layoutReference = reference;
for (const id of ["drawing-116-2", "drawing-116-4"]) templates[id].boardColor = "#008b49";

// These boards and the three former facility pictogram buttons are omitted
// from new projects; archived drawings remain readable in existing saves.
for (const id of [
  "drawing-116-2", "drawing-116-3", "drawing-116-4",
  "drawing-climbing-lane-b70", "drawing-regulation-b72",
  "drawing-tunnel-entrance-b78", "drawing-tunnel-radio-b78", "drawing-tunnel-exit-b79",
  "drawing-chain-area-a71", "drawing-chain-area-b75",
]) templates[id].archived = true;

export const drawingTextProfiles = Object.create(null);
// Keep the original layout for saved single-line names that are not direction pairs.
drawingTextProfiles["drawing-sapporo-address/address"] = {
  address: true, ja: [[75, 51, 1050, 198]], factor: 1, x: 600, y: 150, size: 132,
};
for (const [id, template] of Object.entries(templates)) {
  const layouts = template.textLayouts ?? drawingTextLayouts[template.layoutReference];
  if (!layouts) continue;
  for (const item of template.layouts.cross.items) {
    // A reused cell retains its source metrics, including the original line gap.
    if (item.drawingTextPreset) continue;
    const profile = layouts[item.id];
    if (!profile) continue;
    item.drawingTextPreset = `${id}/${item.id}`;
    drawingTextProfiles[item.drawingTextPreset] = {
      ...profile, factor: 1, x: item.x, y: item.y, size: item.size, spacing: item.spacing,
      lineGap: item.lineGap,
    };
  }
}
