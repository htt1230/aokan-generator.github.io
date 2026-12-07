const crossPanels = new Set([116, 117, 118, 119, 120, 127, 128, 129, 130, 131]);
const elbowPanels = new Set([123, 134, 135]);
const tPanels = new Set([125, 137]);
const straightWithShield = new Set([142, 148, 151, 153]);
const turnWithShield = new Set([144, 145, 146, 147]);

const pointAt = ([x, y], radius, degrees) => {
  const angle = degrees * Math.PI / 180;
  return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
};

function circularRoad(center, radius, from, to, width = 150) {
  return {
    arc: true, width,
    points: [from, (from + to) / 2, to].map(angle => pointAt(center, radius, angle)),
  };
}

export function directionRoadPrimitives({ page, roads, routes }) {
  // Only the tool parameters go into the editable road. The traced outlines
  // stay in the comparison guide.
  const parts = roads.map(({ points, arrow, arc, width }) => ({ points, arrow, arc, width }));
  const end = i => roads[i].points.at(-1);
  const start = i => roads[i].points[0];
  const set = (i, a, b) => { parts[i] = { ...parts[i], points: [a, b] }; };
  const shieldAt = ([x, y]) => {
    const centers = routes.map(({ box: [l, t, w, h] }) => [l + w / 2, t + h / 2]);
    return centers.reduce((best, center) => !best || Math.hypot(x - center[0], y - center[1]) <
      Math.hypot(x - best[0], y - best[1]) ? center : best, null);
  };
  const horizontal = (arrow, join, x, y) => {
    const [badgeX] = shieldAt(start(arrow));
    set(arrow, [badgeX, y], [end(arrow)[0], y]);
    set(join, [x, y], [badgeX, y]);
  };
  const vertical = (arrow, approach) => {
    const [x, bottom] = start(approach);
    const [, badgeY] = shieldAt(start(arrow));
    set(arrow, [x, badgeY], [x, end(arrow)[1]]);
    set(approach, [x, bottom], [x, badgeY]);
  };

  if (crossPanels.has(page) || elbowPanels.has(page)) {
    const x = start(3)[0];
    const y = crossPanels.has(page) ? (end(1)[1] + end(5)[1]) / 2 : end(1)[1];
    vertical(0, 3);
    horizontal(1, 2, x, y);
    if (crossPanels.has(page)) horizontal(5, 4, x, y);
  } else if (tPanels.has(page)) {
    const [x, bottom] = start(2);
    const y = (end(0)[1] + end(4)[1]) / 2;
    horizontal(0, 1, x, y);
    horizontal(4, 3, x, y);
    set(2, [x, bottom], [x, y]);
  } else if (page === 121 || page === 132) {
    vertical(0, 3);
    const x = start(3)[0], y = (end(1)[1] + end(2)[1]) / 2;
    set(1, [start(1)[0], y], [end(1)[0], y]);
    set(2, [1375, y], [end(2)[0], y]);
    parts.push(circularRoad([x - 74.5, y + 75], 270, 180, 90, 60));
  } else if (page === 122 || page === 133) {
    vertical(0, 5);
    const x = start(5)[0], y = (end(1)[1] + end(2)[1]) / 2;
    set(1, [x - 122, y], [end(1)[0], y]);
    horizontal(2, 3, x + 122, y);
    parts[4] = circularRoad([x - 74.5, y + 75], 270, 180, 90, 60);
  } else if (page === 124 || page === 136) {
    const [x, bottom] = start(2), y = bottom - 210;
    const left = circularRoad([x - 500, y], 500, 0, -75);
    const right = circularRoad([x + 1000, y], 1000, 180, 225);
    set(0, left.points.at(-1), end(0));
    parts[1] = right;
    set(2, [x, bottom], [x, y]);
    set(3, right.points.at(-1), end(3));
    parts.push(left);
  } else if (straightWithShield.has(page)) {
    vertical(1, 0);
  } else if (turnWithShield.has(page)) {
    horizontal(3, 2, start(2)[0], start(2)[1]);
  } else if (page === 154) {
    const a = start(1), b = end(0), center = shieldAt(start(0));
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = ((center[0] - a[0]) * dx + (center[1] - a[1]) * dy) / (dx * dx + dy * dy);
    const joint = [a[0] + t * dx, a[1] + t * dy];
    set(1, a, joint);
    set(0, joint, b);
  }
  return parts;
}
