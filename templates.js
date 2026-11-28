// Coordinates are millimetres, measured from the upper-left corner of the board.
// Board sizes: MLIT Q&A 4, standard layout illustrations qa502.jpg and qa501.jpg.
// Other dimensions are provisional values informed by the examples' composition.
export const board = {
  width: 2800,
  blue: "#104699",
  white: "#ffffff",
};

export const frames = {
  line: { label: "内側の白線", inset: 20, radius: 50, strokeWidth: 13 },
  edge: { label: "外周の白枠", inset: 13, radius: 75, whiteOutside: true },
};

export const directions = {
  straight: { label: "直進", place: "札幌", roman: "Sapporo", route: "national", number: "12" },
  left: { label: "左折", place: "恵庭", roman: "Eniwa", route: "prefectural", number: "46" },
  right: { label: "右折", place: "江別", roman: "Ebetsu", route: "prefectural", number: "46" },
};

function crossLayout({ top, junction, bottom, sideText, shieldY }) {
  return {
    arrows: [
      [[1400, top], [1560, top + 260], [1460, top + 260], [1460, bottom], [1340, bottom], [1340, top + 260], [1240, top + 260]],
      [[430, junction], [690, junction - 147], [690, junction - 60], [2110, junction - 60], [2110, junction - 147], [2370, junction], [2110, junction + 147], [2110, junction + 60], [690, junction + 60], [690, junction + 147]],
    ],
    positions: {
      straight: { x: 1400, y: 385, shieldX: 1400, shieldY },
      left: { x: 630, y: sideText, shieldX: 961, shieldY: junction },
      right: { x: 2170, y: sideText, shieldX: 1839, shieldY: junction },
    },
  };
}

export const templates = {
  advance: {
    code: "108-A",
    name: "方面及び方向の予告",
    height: 2400,
    distance: { text: "200m", x: 1400, y: 2220 },
    ...crossLayout({ top: 680, junction: 1730, bottom: 1990, sideText: 1290, shieldY: 1250 }),
  },
  junction: {
    code: "108の2-A",
    name: "方面及び方向",
    height: 2200,
    ...crossLayout({ top: 700, junction: 1680, bottom: 2050, sideText: 1240, shieldY: 1220 }),
  },
};
