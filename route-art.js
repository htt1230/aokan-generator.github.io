// Artwork coordinates follow the supplied 600 × 800 reference images.
// Two numbers describe a line endpoint. Six describe a cubic curve's
// control points and endpoint. Sample the same curves for collision checks.
function shieldShape(segments) {
  const [first, ...rest] = segments;
  const outline = [first];
  for (const segment of rest) {
    if (segment.length === 2) {
      outline.push(segment);
      continue;
    }
    const [x, y] = outline.at(-1);
    const [cx1, cy1, cx2, cy2, ex, ey] = segment;
    for (let step = 1; step <= 20; step++) {
      const t = step / 20;
      const u = 1 - t;
      outline.push([
        u ** 3 * x + 3 * u ** 2 * t * cx1 + 3 * u * t ** 2 * cx2 + t ** 3 * ex,
        u ** 3 * y + 3 * u ** 2 * t * cy1 + 3 * u * t ** 2 * cy2 + t ** 3 * ey,
      ]);
    }
  }
  const path = `M${first.join(" ")} ${rest.map(segment => (segment.length === 2 ? "L" : "C") + segment.join(" ")).join(" ")}Z`;
  return { path, outline };
}

export const shields = {
  national: {
    ...shieldShape([
      [300, 124.5],
      [366, 124.5, 435, 134.5, 494, 150],
      [563, 168.5, 601, 234, 580, 303],
      [539, 440, 474, 553, 386, 641],
      [338, 685, 263, 685, 214, 641],
      [126, 553, 61, 440, 20, 303],
      [-1, 234, 37, 168.5, 106, 150],
      [165, 134.5, 234, 124.5, 300, 124.5],
    ]),
    center: [300, 399],
    numberCenterY: 375,
    digitHeights: [200],
    numberLayouts: {
      1: { centerY: 358, height: 236, width: 1 },
      2: { centerY: 371, height: 252, width: 1 },
      3: { centerY: 324, height: 240, width: 0.88 },
    },
    digits: 3,
  },
  prefectural: {
    ...shieldShape([
      [176, 153], [424, 153],
      [441, 153, 453, 162, 462, 177], [582, 385],
      [592, 401, 594, 414, 582, 434], [462, 642],
      [453, 657, 441, 667, 424, 667], [176, 667],
      [159, 667, 147, 657, 138, 642], [18, 434],
      [6, 414, 8, 401, 18, 385], [138, 177],
      [147, 162, 159, 153, 176, 153],
    ]),
    center: [300, 410],
    numberCenterY: 410,
    digitHeights: [200, 220, 170, 135],
    digits: 4,
  },
};
