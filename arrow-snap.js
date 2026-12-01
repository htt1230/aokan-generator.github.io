export function boxAnchors({ x1, y1, x2, y2 }) {
  const x = (x1 + x2) / 2, y = (y1 + y2) / 2;
  return [[x1, y1], [x2, y1], [x1, y2], [x2, y2], [x, y]];
}

export function arrowEnds(points, spec) {
  const midpoint = ([i, j]) => points[i].map((value, axis) => (value + points[j][axis]) / 2);
  return { head: spec.head && (spec.headPointIndices ? midpoint(spec.headPointIndices) : points[0]),
    tail: spec.tailIndices && midpoint(spec.tailIndices) };
}

export function arrowAnchors(points, spec, box) {
  const ends = Object.values(arrowEnds(points, spec)).filter(Boolean);
  return { ends, anchors: [...ends, ...boxAnchors(box)] };
}

// An axis restricts the correction to the same line as the drag.
export function snapArrow(sources, targets, delta, tolerance, axis) {
  let joint;
  const alignments = [null, null];
  for (const source of sources.anchors) for (const target of targets.anchors) {
    const gap = [target[0] - source[0] - delta[0], target[1] - source[1] - delta[1]];
    const distance = Math.hypot(...gap);
    if (distance <= tolerance && sources.ends.includes(source) && targets.ends.includes(target)) {
      const perpendicular = axis ? Math.abs(gap[0] * axis[1] - gap[1] * axis[0]) : 0;
      if (perpendicular < 0.11 && (!joint || distance < joint.distance)) {
        joint = { source, target, gap, distance };
      }
    }
    for (const coord of [0, 1]) {
      const component = axis?.[coord] ?? 1;
      if (Math.abs(component) < 0.0001) continue;
      const correction = gap[coord] / component;
      if (Math.abs(correction) > tolerance) continue;
      const best = alignments[coord];
      if (!best || Math.abs(correction) < Math.abs(best.correction) ||
          (Math.abs(correction) === Math.abs(best.correction) && distance < best.distance)) {
        alignments[coord] = { source, target, coord, correction, distance };
      }
    }
  }
  if (joint) {
    const { source, target, gap } = joint;
    const correction = axis ? gap[0] * axis[0] + gap[1] * axis[1] : 0;
    return {
      delta: delta.map((value, i) => value + (axis ? axis[i] * correction : gap[i])),
      matches: [0, 1].map(coord => ({ source, target, coord })),
    };
  }
  const matches = alignments.filter(Boolean);
  if (axis && matches.length) {
    const best = matches.reduce((a, b) => Math.abs(a.correction) <= Math.abs(b.correction) ? a : b);
    return { delta: delta.map((value, i) => value + axis[i] * best.correction), matches: [best] };
  }
  return { delta: delta.map((value, i) => value + (alignments[i]?.correction ?? 0)), matches };
}

export function arrowSnapGuides(matches, dx, dy) {
  return matches.flatMap(({ source, target, coord }) => {
    const moved = [source[0] + dx, source[1] + dy];
    if (Math.abs(moved[coord] - target[coord]) > 0.11) return [];
    const other = 1 - coord;
    const [start, end] = [Math.min(moved[other], target[other]) - 25, Math.max(moved[other], target[other]) + 25];
    const position = target[coord];
    return [coord === 0 ? { x1: position, x2: position, y1: start, y2: end }
      : { y1: position, y2: position, x1: start, x2: end }];
  });
}
