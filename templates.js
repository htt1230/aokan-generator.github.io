import { arcRoadPart, cornerRoadPart, defaultRoadWidth, maxEndRetraction, roadPart } from "./road-drawing.js";
import { standardContours, drawContours, drawingShields } from "./standard-contours.js";
import { routes as dimensionedRoutes, roadnames as dimensionedRoadnames, junction as dimensionedJunction } from "./dimensioned-sign-art.js";
import { dimensionedPictograms } from "./dimensioned-pictograms.js";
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
    code: "106-A", name: "方面及び距離", description: "直進方向の地名と残り距離", height: 1450,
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
const plaque = (y, roadnameDrawing) => ({
  id: "street-name", kind: "roadname", place: "明治通り",
  x: 1500, y: Math.round(y + 62.5 * 300 / 195), size: 300 / 195 * 100, roadLength: 1200 * 195 / 300,
  roadnameDrawing,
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
    plaque(1852, "advance-roadname"), drawingLabel("distance", "300m", 1500, 2380, 210),
  ],
  "junction-roadname": [
    drawingPlace("first", "岩見沢", "Iwamizawa", 865, 405),
    drawingPlace("second", "倶知安", "Kutchan", 2135, 405),
    drawingPlace("left", "苫小牧", "Tomakomai", 655, 1285),
    drawingPlace("right", "北広島", "Kitahiroshima", 2345, 1285),
    drawingLabel("route-straight", "36", 1500, 1320, 250),
    { ...plaque(1826, "junction-roadname"), y: 1916,
      size: dimensionedRoadnames["junction-roadname"].height / 195 * 100,
      roadLength: dimensionedRoadnames["junction-roadname"].width * 195 / dimensionedRoadnames["junction-roadname"].height },
  ],
  "route-confirmation": [
    { id: "destination-frame", kind: "enclosure", x: 1240, y: 1015, boxWidth: 1170, boxHeight: 660, boxBorderWidth: 15 },
    drawingPlace("first", "岩見沢", "Iwamizawa", 1240, 405),
    drawingPlace("second", "美唄市", "Bibai", 1240, 1060),
    drawingLabel("route-straight", "12", 335, 745, 250),
    { ...drawingLabel("distance-first", "10km", 2575, 255, 300), distanceUnitRight: true },
    { ...drawingLabel("distance-second", "7km", 2575, 910, 300), distanceUnitRight: true },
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

const withLayoutOutline = (part, layoutOutline) => ({ ...part, layoutOutline });
const layoutArrowPaths = id => standardContours[id].shapes[0].paths;
const moveToEnd = command => ["M", ...command.slice(-2)];
function drawnTurn(id, y, bottom) {
  const [path] = layoutArrowPaths(id);
  return drawingTurn(y, bottom).map((part, index) => withLayoutOutline(part, [
    [moveToEnd(path[4]), ...path.slice(5, 14), ["Z"]],
    [path[0], ["L", ...path[3].slice(-2)], path[4], ["L", ...path[13].slice(-2)], path[14], ["Z"]],
    [...path.slice(0, 4), ["Z"]],
  ][index]));
}
const [advanceHead, advanceLeft, advanceStem] = layoutArrowPaths("advance");
const [junctionHead, junctionLeft, junctionStem, junctionRight] = layoutArrowPaths("junction");
const [namedAdvanceHead, namedAdvanceBody] = layoutArrowPaths("advance-roadname");

const drawingArrows = {
  advance: [
    withLayoutOutline(drawingArrow("straight", [2198, 995], [2198, 663]), advanceHead),
    withLayoutOutline(drawingArrow("left", [1178, 1763], [648, 1763]), advanceLeft),
    withLayoutOutline(drawingRoad("approach", [2195, 2126], [2195, 1477]), advanceStem),
  ],
  junction: [
    withLayoutOutline(drawingArrow("straight", [1500, 995], [1500, 663]), junctionHead),
    withLayoutOutline(drawingArrow("left", [735, 1820], [202, 1820]), junctionLeft),
    withLayoutOutline(drawingArrow("right", [2265, 1820], [2798, 1820]), junctionRight),
    withLayoutOutline(drawingRoad("approach", [1500, 2200], [1500, 1477]), junctionStem),
  ],
  "advance-panel": drawnTurn("advance-panel", 928, 1410),
  "junction-panel": drawnTurn("junction-panel", 986.465, 1678.25),
  "advance-roadname": [
    withLayoutOutline(drawingArrow("straight", [1500, 1095], [1500, 763]), namedAdvanceHead),
    withLayoutOutline(drawingArrow("left", [1425, 1858], [202, 1858]),
      [moveToEnd(namedAdvanceBody[11]), ...namedAdvanceBody.slice(12, 27), ["Z"]]),
    withLayoutOutline(drawingArrow("right", [1575, 1858], [2798, 1858]),
      [...namedAdvanceBody.slice(0, 8), ["L", ...namedAdvanceBody[29].slice(-2)], ...namedAdvanceBody.slice(30),]),
    withLayoutOutline(drawingRoad("approach", [1500, 2226], [1500, 1577]),
      [moveToEnd(namedAdvanceBody[8]), ...namedAdvanceBody.slice(9, 12), ["L", ...namedAdvanceBody[26].slice(-2)],
        ...namedAdvanceBody.slice(27, 30), ["Z"]]),
  ],
  "junction-roadname": [
    { ...drawingArrow("straight", [1503, 1095], [1503, 763], 157.5), layoutOutline: dimensionedJunction.upper },
    { ...drawingArrow("left", [1414, 1835], [202, 1835], 182.5), layoutOutline: dimensionedJunction.left },
    { ...drawingArrow("right", [1586, 1835], [2798, 1835], 182.5), layoutOutline: dimensionedJunction.right },
    { ...drawingRoad("approach", [1500, 2194], [1500, 1577], 171.5), layoutOutline: dimensionedJunction.approach },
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
const legacyDimensionBox = (id, x, y, boxWidth, boxHeight, extra = {}) => ({
  id, kind: "textbox", x, y, place: "", roman: "", boxWidth, boxHeight,
  boxPaddingX: 0, boxPaddingY: 0, boxBorderWidth: 10, boxFillMode: "transparent", ...extra,
});

// 106-A variants keep the route symbol and northbound arrow in their own
// column. The destinations and distances are laid out as evenly spaced rows.
for (const [rows, width, height] of [
  [2, 2200, 1400], [2, 2600, 1400], [2, 3000, 1400],
  [3, 2200, 1800], [3, 2600, 1800], [3, 3000, 1800],
]) {
  const id = `drawing-106-a-${rows}r-${width}`;
  const rowNames = rows === 2
    ? [["日本橋", "Nihonbashi", "30km"], ["日比谷", "Hibiya", "50km"]]
    : [["日本橋", "Nihonbashi", "30km"], ["銀座", "Ginza", "12km"], ["日比谷", "Hibiya", "50km"]];
  const placeX = Math.round((690 + width - 340) / 2);
  const rowY = rows === 2 ? [415, 1075] : [300, 860, 1420];
  const items = [
    { id: "route-national", kind: "route", route: "national", number: "12", x: 355, y: height / 2, size: 100, autoSize: true },
    ...rowNames.flatMap(([place, roman, distance], index) => [
      drawingPlace(rows === 2 ? ["north", "south"][index] : ["north", "middle", "south"][index], place, roman, placeX, rowY[index]),
      { ...drawingLabel(rows === 2 ? ["distance-north", "distance-south"][index] : `distance-${index + 1}`,
        distance, width - 155, rowY[index] - 150, 300), distanceUnitRight: true },
    ]),
  ];
  dimensionedTemplate(id, "106-A", `方面及び距離（${rows}行・横幅${width.toLocaleString("ja-JP")}mm）`, width, height, 104, items,
    arrowPart("straight", [[355, height - 210], [355, 210]], 150, 150));
  Object.assign(templates[id], { layoutReference: rows === 2 && width === 2200 ? "106-a-layout" : undefined });
}
templates["drawing-106-a-b22"] = {
  ...templates["drawing-106-a-2r-2200"], archived: true, hideInStart: true,
};

// Sheet 16-72: overall arrow size is 1.3h × h. The undimensioned
// corners follow the traced proportions of the two closed outlines.
const landmarkArrowHalf = [[0, 0.365], [0.95, 0.365], [0.55, 0], [0.8, 0], [1.3, 0.48], [0, 0.48]];
function landmarkArrowPaths(x, y, h, span = 1.3 * h) {
  const headScale = Math.min(h, span / 1.3);
  const shaftExtension = span - 1.3 * headScale;
  return [false, true].map(mirror => [
    ...landmarkArrowHalf.map(([px, py], i) =>
      [i ? "L" : "M", x + (px ? shaftExtension + px * headScale : 0), y + (mirror ? 1 - py : py) * h]),
    ["Z"],
  ]);
}

export function landmarkArrowPart(key, line, width) {
  const [[x, y], [headX]] = line;
  const contourPaths = landmarkArrowPaths(x, y - width / 2, width, headX - x);
  return { key, label: "著名地点の矢印", landmarkArrow: true, line, baseWidth: width, baseAngle: 0,
    head: [1, 0], tail: [-1, 0], headPointIndices: [4, 10], tailIndices: [0, 6],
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
      ...(n === 5 ? { layoutReference: "114-b-layout", referenceCharacterCount: 5 } : {}) });
  }
}

// Sheet 16-61: the shaped plate and the route number have separate layers.
for (const [key, source] of Object.entries(dimensionedRoutes)) {
  const id = `drawing-${key}`, code = key.toUpperCase();
  const [x, y] = source.center;
  dimensionedTemplate(id, code, "国道番号", source.width, source.height, 64, [
    { id: "route-national", kind: "route", route: "national", number: "2", x, y, routeDrawing: key },
  ]);
  Object.assign(templates[id], { transparent: true, plateArtwork: source.plate, plateColor: "#d04750" });
}

// 119-A/B/C road-name boards: the strip outline and text remain editable.
dimensionedTemplate("drawing-119-a", "119-A", "道路通称名（A-36）", 800, 240, 67, [
  { id: "street-name", kind: "roadname", place: "青山通り", roman: "Aoyama-dori", x: 400, y: 197, size: 240 / 195 * 100, roadLength: 650, roadTips: "right", roadnameDrawing: "119-a" },
]);
dimensionedTemplate("drawing-119-b", "119-B", "道路通称名（A-36）", 800, 240, 67, [
  { id: "street-name", kind: "roadname", place: "地名", roman: "Romaji", x: 400, y: 197, size: 240 / 195 * 100, roadLength: 650, roadnameDrawing: "119-b" },
]);
dimensionedTemplate("drawing-119-c", "119-C", "道路通称名（A-38）", 200, 800, 67, [
  { id: "street-name", kind: "roadname", place: "青山通り", x: 100, y: 464, size: 200 / 195 * 100, roadLength: 780, roadAngle: 90, roadnameDrawing: "119-c" },
]);
for (const id of ["drawing-119-a", "drawing-119-b", "drawing-119-c"]) templates[id].transparent = true;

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
  drawingLabel("regulation-start", "起点", 500, 1100, 250),
  drawingLabel("regulation-end", "終点", 1000, 1100, 250),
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
  drawingPlace("tunnel-name", "中山トンネル", "Nakayama Tunnel", 1150, 400),
  drawingLabel("tunnel-length", "延長", 525, 975, 250),
  drawingLabel("distance-length", "850 m", 1500, 950, 300),
]);

dimensionedTemplate("drawing-roadside-station-b76", "道の駅", "道の駅（B-76）", 2700, 1100, 165, [
  drawingLabel("roadside-station-title", "道の駅", 1605, 300, 300),
  drawingLabel("roadside-station-place", "地名", 1605, 805, 250),
  drawingLabel("roadside-station-distance", "2km", 2300, 805, 220),
  { id: "roadside-station-icon", kind: "roadside", x: 495, y: 550, size: 240 },
], signRule("roadside-station-title-rule", [945, 410], [1935, 410]),
   arrowPart("straight", [[2380, 575], [2380, 150]], 90, 90));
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
  arrowPart("right", [[1020, 210], [1180, 210]], 45, 45),
]);

for (const [id, reference] of Object.entries({
  "drawing-106-a-b22": "106-a-layout",
  "drawing-116-2": "116-2-layout", "drawing-116-3": "116-3-layout", "drawing-116-4": "116-4-layout",
  "drawing-118-b": "118-b-layout",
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
