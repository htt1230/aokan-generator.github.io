import { referenceRoadCap, roadArrowTrim } from "./arrow-head.js";

export const defaultRoadWidth = 120;
export const maxEndRetraction = span => span - Math.min(span / 2, 1e-6);
export const roadArrowModes = ["none", "start", "end", "both"];
export const roadWidth = (value, min = 20, max = 600) => Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : defaultRoadWidth;

const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
function direction(a, b) {
  const length = distance(a, b);
  return length ? [(b[0] - a[0]) / length, (b[1] - a[1]) / length] : [0, 0];
}

function projectOnSegment(point, a, b) {
  const [ux, uy] = direction(a, b);
  const t = Math.max(0, Math.min(distance(a, b), (point[0] - a[0]) * ux + (point[1] - a[1]) * uy));
  return [a[0] + t * ux, a[1] + t * uy];
}

function regularize(samples) {
  const lengths = [0];
  for (let i = 1; i < samples.length; i++) lengths.push(lengths.at(-1) + distance(samples[i - 1], samples[i]));
  const length = lengths.at(-1);
  const steps = Math.max(4, Math.min(240, Math.ceil(length / 24)));
  const spacing = length / steps;
  let index = 1;
  const points = Array.from({ length: steps + 1 }, (_, step) => {
    if (step === 0) return samples[0];
    if (step === steps) return samples.at(-1);
    const offset = step * spacing;
    while (lengths[index] < offset) index++;
    const ratio = (offset - lengths[index - 1]) / (lengths[index] - lengths[index - 1]);
    return samples[index - 1].map((value, axis) => value + (samples[index][axis] - value) * ratio);
  });
  // Filter in distance along the stroke so drawing speed does not change the smoothing.
  const radius = Math.max(1, Math.ceil(Math.min(96, length / 6) / spacing));
  const filtered = points.map((point, i) => {
    if (i === 0 || i === steps) return point;
    let x = 0, y = 0, sum = 0;
    for (let j = Math.max(0, i - radius); j <= Math.min(steps, i + radius); j++) {
      const weight = radius + 1 - Math.abs(i - j);
      x += points[j][0] * weight;
      y += points[j][1] * weight;
      sum += weight;
    }
    return [x / sum, y / sum];
  });
  return filtered;
}

export function recognizeRoad(samples, tolerance, panel) {
  if (samples.length < 2) return null;
  const first = samples[0], last = samples.at(-1);
  const reach = Math.max(...samples.map(point => distance(point, first)));
  if (!reach) return null;
  const span = distance(first, last);
  const filtered = regularize(samples);
  const offsets = filtered.map(point => distance(point, projectOnSegment(point, first, last)));
  const peak = Math.max(...offsets);
  const straightTolerance = Math.max(tolerance, Math.min(span * 0.045, 65));
  const deviations = offsets.filter(offset => offset > straightTolerance).length;
  if (span > 0 && peak <= straightTolerance * 1.65 && deviations <= filtered.length * 0.12) {
    const [ux, uy] = direction(first, last);
    const axis = Math.min(Math.abs(ux), Math.abs(uy)) <= Math.sin(Math.PI * 8 / 180)
      ? (Math.abs(ux) > Math.abs(uy) ? 1 : 0) : -1;
    const points = [first, last].map(point => [...point]);
    if (axis >= 0) {
      const coordinates = samples.map(point => point[axis]).sort((a, b) => a - b);
      const median = coordinates[Math.floor(coordinates.length / 2)];
      points.forEach(point => { point[axis] = median; });
    }
    return { kind: "sketch", points, curved: false };
  }
  const closed = span < reach * 0.15;
  if (closed) {
    const points = [first, filtered[Math.round((filtered.length - 1) / 3)], filtered[Math.round((filtered.length - 1) * 2 / 3)]];
    if (circleThrough(points, true)) return { kind: "sketch", points, curved: true, arc: true, closed: true };
  }
  const middle = Math.floor(filtered.length / 2);
  const control = offsets[middle] >= peak * 0.35 ? filtered[middle] : filtered[offsets.indexOf(peak)];
  const points = [first, control, last];
  const fit = circleThrough(points, false);
  if (!fit) return span > 0 ? sketchLine(first, last) : null;
  const sign = Math.sign(fit.sweep);
  for (let steps = Math.round(Math.abs(snapSweep(fit.sweep)) / sweepStep); steps >= 1; steps--) {
    const sweep = steps * sweepStep * sign;
    const chord = subtract(last, first);
    const startAngle = Math.atan2(chord[1], chord[0]) - sweep / 2;
    const halfChord = rotate(chord.map(value => value / 2), snapHeading(startAngle) - startAngle);
    const midpoint = extend(first, chord, 0.5);
    const a = extend(midpoint, halfChord, -1), b = extend(midpoint, halfChord, 1);
    const rounded = fitArcOnPanel([a, arcControl(a, b, sweep), b], panel);
    if (rounded) return { ...sketchArc(...rounded), sweep };
  }
  return span > 0 ? sketchLine(first, last) : null;
}

const cross = ([ax, ay], [bx, by]) => ax * by - ay * bx;
const dot = ([ax, ay], [bx, by]) => ax * bx + ay * by;
const subtract = (a, b) => a.map((value, i) => value - b[i]);
const extend = (point, axis, length) => point.map((value, i) => value + axis[i] * length);
const normal = ([x, y]) => [-y, x];
const rotate = ([x, y], angle) => [Math.cos(angle) * x - Math.sin(angle) * y,
  Math.sin(angle) * x + Math.cos(angle) * y];
const sketchPanel = { width: 10000, height: 10000 };
const onSketchBoard = ([x, y], { width, height } = sketchPanel) => x >= 0 && x <= width && y >= 0 && y <= height;

function fitArcOnPanel(points, { width, height } = sketchPanel) {
  const offsets = [width, height].map((extent, axis) => {
    const values = points.map(point => point[axis]);
    const low = -Math.min(...values), high = extent - Math.max(...values);
    return low <= high ? Math.max(low, Math.min(high, 0)) : NaN;
  });
  return offsets.every(Number.isFinite) ? points.map(point => extend(point, offsets, 1)) : null;
}

function straightLeg(points, tolerance) {
  const start = points[0];
  const length = points.slice(1).reduce((total, point, i) => total + distance(point, points[i]), 0);
  const minimum = Math.max(110, Math.min(360, length * 0.18));
  const parallel = Math.cos(5 * Math.PI / 180);
  let leg;
  for (let i = 2; i < Math.ceil(points.length * 0.6); i++) {
    const end = points[i];
    const span = distance(start, end);
    if (span < minimum) continue;
    const middle = points[Math.floor(i / 2)];
    const gap = Math.min(20, Math.max(7, tolerance * 0.6, span * 0.012));
    if (dot(direction(start, middle), direction(middle, end)) < parallel ||
        points.slice(1, i).some(point => distance(point, projectOnSegment(point, start, end)) > gap)) break;
    const axis = direction(start, points[Math.max(1, Math.floor(i * 0.75))]);
    const onAxis = Math.min(Math.abs(axis[0]), Math.abs(axis[1])) <= Math.sin(4 * Math.PI / 180);
    leg = { axis: onAxis ? (Math.abs(axis[0]) > Math.abs(axis[1]) ? [Math.sign(axis[0]), 0] : [0, Math.sign(axis[1])]) : axis,
      length: span, endIndex: i };
  }
  return leg;
}

const sketchLine = (a, b) => ({ kind: "sketch", points: [a, b], curved: false });
const sketchArc = (a, control, b) => ({ kind: "sketch", points: [a, control, b], curved: true, arc: true });
const sweepStep = Math.PI / 12;
const snapSweep = sweep => Math.sign(sweep) * Math.max(1, Math.min(23, Math.round(Math.abs(sweep) / sweepStep))) * sweepStep;
const snapHeading = angle => Math.round(angle / sweepStep) * sweepStep;
function snappedAxis([x, y]) {
  const angle = snapHeading(Math.atan2(y, x));
  return [Math.cos(angle), Math.sin(angle)].map(value => Math.abs(value) < 1e-12 ? 0 : value);
}

function arcControl(a, b, sweep) {
  const midpoint = a.map((value, axis) => (value + b[axis]) / 2);
  const sagitta = distance(a, b) / 2 * Math.tan(sweep / 4);
  return extend(midpoint, normal(direction(a, b)), -sagitta);
}

export function straightRoadJoin([first, second], width, height) {
  const axes = [first, second].map(({ points: [a, b] }) => direction(a, b));
  const [a, b] = first.points, [c, d] = second.points;
  const [u, v] = axes;
  const determinant = cross(u, v);
  const gap = subtract(c, a);
  if (Math.abs(determinant) < 1e-5) {
    if (Math.abs(cross(u, gap)) > 0.2 || Math.abs(cross(u, subtract(d, a))) > 0.2) return null;
    const stations = [a, b, c, d].map(point => dot(subtract(point, a), u));
    const order = stations.map((_, index) => index).sort((i, j) => stations[i] - stations[j]);
    const [start, nearStart, nearEnd, end] = order;
    if ((start < 2) === (end < 2) || stations[end] - stations[start] < 2) return null;
    const joint = extend(a, u, (stations[nearStart] + stations[nearEnd]) / 2);
    const outer = [start, end].map(index => extend(a, u, stations[index]));
    return { joint, outer, ends: [start, end], minRadius: 0, maxRadius: 0 };
  }
  const joint = extend(a, u, cross(gap, v) / determinant);
  if (joint[0] < 0 || joint[0] > width || joint[1] < 0 || joint[1] > height) return null;
  const ends = [distance(a, joint) >= distance(b, joint) ? 0 : 1, distance(c, joint) >= distance(d, joint) ? 2 : 3];
  const outer = ends.map(index => [a, b, c, d][index]);
  const lengths = outer.map(point => distance(joint, point));
  if (Math.min(...lengths) < 1) return null;
  const rays = outer.map(point => direction(joint, point));
  const halfAngle = Math.acos(Math.max(-1, Math.min(1, dot(...rays)))) / 2;
  const tangent = Math.tan(halfAngle);
  const minRadius = Math.ceil(Math.max(first.width, second.width) / 1.9);
  const maxRadius = Math.floor((Math.min(...lengths) - 1) * tangent);
  return { joint, outer, ends, rays, tangent, halfAngle, minRadius, maxRadius };
}

export function joinedRoadParts(plan, radius = 0) {
  const { joint, outer: [a, b], tangent, rays, halfAngle } = plan;
  if (!radius) return rays ? [[a, joint, b]] : [[a, joint], [joint, b]];
  const ends = rays.map(ray => extend(joint, ray, radius / tangent));
  const bisector = direction([0, 0], rays[0].map((value, i) => value + rays[1][i]));
  const control = extend(joint, bisector, radius * (1 / Math.sin(halfAngle) - 1));
  return [[a, ends[0]], [ends[0], control, ends[1]], [ends[1], b]];
}

function uTurn(start, end, axis, firstLength, lastLength) {
  const gap = subtract(end, start);
  const along = dot(gap, axis);
  const radius = Math.abs(cross(axis, gap)) / 2;
  if (radius < 24) return null;
  const length = Math.max(45 + Math.max(0, along), (firstLength + along + lastLength) / 2);
  const a = extend(start, axis, length), b = extend(end, axis, length - along);
  const midpoint = extend(a, direction(a, b), radius);
  const control = extend(midpoint, axis, radius);
  return [sketchLine(start, a), sketchArc(a, control, b), sketchLine(b, end)];
}

function bendWithTwoLegs(points, first, last) {
  const start = points[0], end = points.at(-1);
  let u = first.axis, v = last.axis.map(value => -value);
  const observedTurn = Math.atan2(cross(u, v), dot(u, v));
  const turn = snapSweep(observedTurn);
  if (!turn) return null;
  const onAxis = axis => axis[0] === 0 || axis[1] === 0;
  if (onAxis(u) || (!onAxis(v) && first.length >= last.length)) {
    u = snappedAxis(u);
    v = rotate(u, turn);
  } else {
    v = snappedAxis(v);
    u = rotate(v, -turn);
  }
  if (Math.abs(turn) === Math.PI) return uTurn(start, end, u, first.length, last.length);
  const determinant = cross(u, v);
  if (Math.abs(determinant) < 0.2) return null;
  const gap = subtract(end, start);
  const before = cross(gap, v) / determinant, after = cross(u, gap) / determinant;
  const expected = ((before - first.length) + (after - last.length)) / 2;
  const limit = Math.min(before, after) - 45;
  if (limit <= 0 || expected < 12) return null;
  const intersection = extend(start, u, before);
  const tangent = Math.tan(Math.abs(turn) / 2);
  const inward = normal(u).map(value => value * Math.sign(turn));
  const halfDirection = rotate(u, turn / 2);
  const bisectorRadius = normal(halfDirection).map(value => value * Math.sign(turn));
  const middleOffset = inward.map((value, i) => value - u[i] * tangent - bisectorRadius[i]);
  const closest = points.reduce((best, point) => distance(point, intersection) < distance(best, intersection) ? point : best, start);
  const measured = dot(subtract(closest, intersection), middleOffset) / dot(middleOffset, middleOffset) * tangent;
  const setback = Math.min(limit, measured > expected * 0.55 && measured < expected * 1.8 ? measured : expected);
  const radius = setback / tangent;
  const a = extend(intersection, u, -setback), b = extend(intersection, v, setback);
  const control = extend(intersection, middleOffset, radius);
  return [sketchLine(start, a), sketchArc(a, control, b), sketchLine(b, end)];
}

function bendWithStartingLeg(points, leg) {
  const start = points[0], end = points.at(-1);
  const axis = snappedAxis(leg.axis);
  const inward = normal(axis);
  const full = subtract(end, start);
  const side = dot(full, inward);
  const along = dot(full, axis);
  if (Math.abs(side) < 15) return null;
  const samples = points.slice(leg.endIndex + 1, -1).map(point => {
    const offset = subtract(point, start);
    return [dot(offset, axis), dot(offset, inward)];
  });
  // A straight-leg estimate can run slightly into the bend. Fit the arc to the remaining samples.
  const error = length => {
    const radius = ((along - length) ** 2 + side ** 2) / (2 * side);
    return samples.reduce((sum, [x, y]) => sum + (Math.hypot(x - length, y - radius) - Math.abs(radius)) ** 2, 0);
  };
  let best = leg.length, lowest = error(best);
  let range = Math.max(96, leg.length * 0.3);
  for (let pass = 0; pass < 2; pass++, range /= 8) {
    const center = best;
    for (let step = -8; step <= 8; step++) {
      const candidate = center + step * range / 8;
      if (candidate < 45) continue;
      const score = error(candidate);
      if (score < lowest) {
        best = candidate;
        lowest = score;
      }
    }
  }
  const sweep = snapSweep(2 * Math.atan2(side, along - best));
  if (Math.abs(sweep) > Math.PI * 1.5) return null;
  const length = along - side / Math.tan(sweep / 2);
  if (length < 45) return null;
  const a = extend(start, axis, length);
  return [sketchLine(start, a), sketchArc(a, arcControl(a, end, sweep), end)];
}

function recognizeRoadParts({ points: samples, tolerance }, panel) {
  const road = recognizeRoad(samples, tolerance, panel);
  if (!road || !road.arc || road.closed || samples.length < 6) return road ? [road] : [];
  const points = regularize(samples);
  const reversed = [...points].reverse();
  const first = straightLeg(points, tolerance), last = straightLeg(reversed, tolerance);
  let parts = first && last && bendWithTwoLegs(points, first, last);
  if (!parts && first) parts = bendWithStartingLeg(points, first);
  if (!parts && last) {
    parts = bendWithStartingLeg(reversed, last)?.reverse().map(part => ({ ...part, points: [...part.points].reverse() }));
  }
  if (!parts || !parts.every(part => part.points.every(point => onSketchBoard(point, panel)))) return [road];
  return parts;
}

function snapOpenArc(points, mainRoads, panel) {
  const tolerance = defaultRoadWidth * 0.9;
  let closest = tolerance, anchor;
  for (const index of [0, 2]) {
    for (const { points: [a, b] } of mainRoads) {
      const point = projectOnSegment(points[index], a, b);
      const delta = subtract(point, points[index]);
      const gap = Math.hypot(...delta);
      if (gap >= closest) continue;
      const translated = points.map(value => extend(value, delta, 1));
      if (!translated.every(value => onSketchBoard(value, panel))) continue;
      anchor = { index, translated };
      closest = gap;
    }
  }
  if (!anchor) return points;
  const { index, translated } = anchor;
  const fixed = translated[index], other = translated[2 - index];
  const axis = direction(fixed, other), originalSpan = distance(fixed, other);
  let best = translated, nearest = tolerance;
  // Stretch along the existing chord when a second road can meet the arc without changing its heading.
  for (const { points: [a, b] } of mainRoads) {
    const v = direction(a, b), gap = subtract(a, fixed);
    const determinant = cross(axis, v);
    const span = Math.abs(determinant) > 1e-8 ? cross(gap, v) / determinant
      : dot(subtract(projectOnSegment(other, a, b), fixed), axis);
    if (span < 1) continue;
    const target = extend(fixed, axis, span);
    if (distance(target, projectOnSegment(target, a, b)) > 1e-6) continue;
    const shift = distance(other, target);
    if (shift >= nearest) continue;
    const stretched = translated.map(point => extend(fixed, subtract(point, fixed), span / originalSpan));
    if (!stretched.every(point => onSketchBoard(point, panel))) continue;
    best = stretched;
    nearest = shift;
  }
  return best;
}

export function recognizeRoadNetwork(strokes, panel) {
  const roads = strokes.flatMap(stroke => recognizeRoadParts(stroke, panel).map(road => stroke.hidden ? { ...road, hidden: true } : road));
  const mainRoads = roads.filter(road => !road.curved && !road.hidden);
  return roads.map(road => {
    const { sweep, ...segment } = road;
    if (!sweep) return road;
    return segment.hidden ? segment : { ...segment, points: snapOpenArc(segment.points, mainRoads, panel) };
  });
}

const tau = 2 * Math.PI;

function circleThrough([a, b, c], closed) {
  const [bx, by] = b.map((value, axis) => value - a[axis]);
  const [cx, cy] = c.map((value, axis) => value - a[axis]);
  const twiceArea = 2 * (bx * cy - by * cx);
  const b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
  if (Math.abs(twiceArea) < Math.max(b2, c2, 1) * 1e-6) return null;
  const center = [a[0] + (b2 * cy - c2 * by) / twiceArea, a[1] + (bx * c2 - cx * b2) / twiceArea];
  const angle = ([x, y]) => Math.atan2(y - center[1], x - center[0]);
  const start = angle(a);
  const relative = point => (angle(point) - start + tau) % tau;
  const end = relative(c);
  const forward = relative(b) <= end;
  return { center, radius: distance(center, a), start,
    sweep: closed ? (forward ? tau : -tau) : (forward ? end : end - tau), closed };
}

const circularPoint = ({ center }, radius, angle) =>
  [center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)];

function circularSamples(circle, radius, from, to) {
  const segments = Math.max(2, Math.ceil(Math.abs(to - from) * 18));
  return Array.from({ length: segments + 1 }, (_, index) => circularPoint(circle, radius, from + (to - from) * index / segments));
}

const arcLength = circle => circle.radius * Math.abs(circle.sweep);
const arcRoadLength = circle => circle.startExtension + arcLength(circle) + circle.endExtension;

export function roadCenterline(spec, tail, head) {
  if (spec.circular) {
    const circle = { ...spec.circular, startExtension: tail, endExtension: head };
    const length = arcRoadLength(circle);
    const steps = Math.max(2, Math.ceil(Math.abs(circle.sweep) / (Math.PI / 36)));
    return Array.from({ length: steps + 1 }, (_, i) => arcRoadPoint(circle, circle.radius, i * length / steps));
  }
  if (!spec.line?.length) return [];
  const line = [...spec.line];
  if (spec.tail) line[0] = extend(line[0], spec.tail, tail);
  if (spec.head) line[line.length - 1] = extend(line.at(-1), spec.head, head);
  return spec.curved ? smooth(line) : line;
}

function arcAngleAt(circle, distance) {
  const offset = Math.max(0, Math.min(arcLength(circle), distance - circle.startExtension));
  return circle.start + Math.sign(circle.sweep) * offset / circle.radius;
}

function arcRoadPoint(circle, radius, distance) {
  const angle = arcAngleAt(circle, distance);
  const point = circularPoint(circle, radius, angle);
  const offset = Math.min(0, distance - circle.startExtension)
    + Math.max(0, distance - circle.startExtension - arcLength(circle));
  const direction = Math.sign(circle.sweep);
  return [point[0] - Math.sin(angle) * direction * offset, point[1] + Math.cos(angle) * direction * offset];
}

function arcCommands(circle, radius, from, to) {
  const count = Math.max(1, Math.ceil(Math.abs(to - from) / Math.PI));
  return Array.from({ length: count }, (_, i) =>
    `A ${radius} ${radius} 0 0 ${to > from ? 1 : 0} ${circularPoint(circle, radius, from + (to - from) * (i + 1) / count).join(" ")}`).join(" ");
}

function arcRoadSide(circle, radius, from, to) {
  const boundaries = [circle.startExtension, circle.startExtension + arcLength(circle)]
    .filter(at => at > Math.min(from, to) && at < Math.max(from, to));
  const stops = [from, ...(from < to ? boundaries : boundaries.reverse()), to];
  const points = [arcRoadPoint(circle, radius, from)];
  const commands = [];
  for (let i = 1; i < stops.length; i++) {
    const startAngle = arcAngleAt(circle, stops[i - 1]), endAngle = arcAngleAt(circle, stops[i]);
    if (startAngle !== endAngle) {
      commands.push(arcCommands(circle, radius, startAngle, endAngle));
      points.push(...circularSamples(circle, radius, startAngle, endAngle).slice(1));
    } else {
      const point = arcRoadPoint(circle, radius, stops[i]);
      commands.push(`L ${point.join(" ")}`);
      points.push(point);
    }
  }
  return { points, d: commands.join(" ") };
}

export function arcRoadPart(key, line, width, closed = false, startExtension = 0, endExtension = 0) {
  const fit = circleThrough(line, closed);
  if (!fit) {
    const end = distance(line[0], line.at(-1)) > 0.01 ? line.at(-1) : line[1];
    return roadPart(key, [line[0], end], width, width);
  }
  const circular = { ...fit, width: Math.min(width, fit.radius * 1.9), startExtension, endExtension };
  const { radius, start, sweep } = circular;
  const end = start + sweep;
  const half = circular.width / 2;
  if (closed) {
    return { key, line, road: true, curved: true, circular, points: arcRoadOutline(circular, "none").points };
  }
  const sign = Math.sign(sweep);
  const length = arcRoadLength(circular);
  const left = arcRoadSide(circular, radius - half * sign, length, 0).points;
  const right = arcRoadSide(circular, radius + half * sign, 0, length).points;
  const n = left.length;
  const head = [-Math.sin(end) * sign, Math.cos(end) * sign];
  const tail = [Math.sin(start) * sign, -Math.cos(start) * sign];
  return { key, line, road: true, curved: true, circular, head, tail, headMin: 0, tailMin: 0,
    points: [arcRoadPoint(circular, radius, length), ...left, arcRoadPoint(circular, radius, 0), ...right],
    headIndices: [0, 1, 2 * n + 1], tailIndices: [n, n + 2, n + 1] };
}

export function arcRoadOutline(circle, mode) {
  const { radius, width, start, sweep, closed } = circle;
  const outer = radius + width / 2, inner = radius - width / 2;
  const end = start + sweep;
  const point = (r, angle) => circularPoint(circle, r, angle);
  if (closed) {
    return { points: [...circularSamples(circle, outer, start, end), ...circularSamples(circle, inner, end, start)],
      d: `M ${point(outer, start).join(" ")} ${arcCommands(circle, outer, start, end)} Z M ${point(inner, end).join(" ")} ${arcCommands(circle, inner, end, start)} Z` };
  }
  const startArrow = mode === "start" || mode === "both", endArrow = mode === "end" || mode === "both";
  const length = arcRoadLength(circle);
  const trim = roadArrowTrim(width, length);
  const from = startArrow ? trim : 0, to = length - (endArrow ? trim : 0);
  const at = (r, along) => arcRoadPoint(circle, r, along);
  const endCap = endArrow ? referenceRoadCap(at(outer, to), at(radius, length), at(inner, to)) : null;
  const startCap = startArrow ? referenceRoadCap(at(inner, from), at(radius, 0), at(outer, from)) : null;
  const outside = arcRoadSide(circle, outer, from, to);
  const inside = arcRoadSide(circle, inner, to, from);
  return {
    points: [...outside.points, ...(endCap?.points ?? []), ...inside.points, ...(startCap?.points ?? [])],
    d: `M ${outside.points[0].join(" ")} ${outside.d} ${endCap?.d ?? ""} L ${inside.points[0].join(" ")} ${inside.d} ${startCap?.d ?? ""} Z`,
  };
}

function smooth(points) {
  const result = [points[0]];
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index];
    const incoming = direction(points[index - 2] ?? a, b);
    const outgoing = direction(a, points[index + 1] ?? b);
    const length = distance(a, b);
    const steps = Math.max(2, Math.min(24, Math.ceil(length / 24)));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, u = 1 - t;
      result.push(a.map((value, coord) => u * u * (1 + 2 * t) * value + t * t * (3 - 2 * t) * b[coord]
        + length * (u * u * t * incoming[coord] - u * t * t * outgoing[coord])));
    }
  }
  return result.filter((point, i) => i === 0 || distance(point, result[i - 1]) > 0.01);
}

export function roadPart(key, line, startWidth, endWidth, curved = false) {
  const centerline = curved ? smooth(line) : line;
  const lengths = [0];
  const vectors = centerline.slice(1).map((point, i) => {
    lengths.push(lengths[i] + distance(centerline[i], point));
    return direction(centerline[i], point);
  });
  const total = lengths.at(-1);
  const edges = centerline.map(([x, y], i) => {
    const [ax, ay] = vectors[i] ?? vectors[i - 1];
    const [bx, by] = vectors[i - 1] ?? vectors[i];
    const halfWidth = (startWidth + (endWidth - startWidth) * lengths[i] / total) / 2;
    const miter = halfWidth / Math.max(0.6, 1 + ax * bx + ay * by);
    return [[x - (ay + by) * miter, y + (ax + bx) * miter],
      [x + (ay + by) * miter, y - (ax + bx) * miter]];
  });
  const n = edges.length;
  const [tx, ty] = vectors[0];
  const room = Math.max(0, Math.floor(total - 24));
  const headMin = -Math.min(200, curved ? Math.floor(distance(centerline.at(-2), centerline.at(-1)) / 2) : Math.floor(room / 2));
  const tailMin = -Math.min(600, curved ? Math.floor(distance(centerline[0], centerline[1]) / 2) : room + headMin);
  return {
    key, line, curved, road: true,
    points: [centerline.at(-1), ...edges.map(edge => edge[0]).reverse(), centerline[0], ...edges.map(edge => edge[1])],
    head: vectors.at(-1), headIndices: [0, 1, 2 * n + 1],
    tail: [-tx, -ty], tailIndices: [n, n + 2, n + 1], headMin, tailMin,
  };
}

export function cornerRoadPart(key, line, startWidth, endWidth) {
  const part = roadPart(key, line, startWidth, endWidth);
  const [a, joint, b] = line;
  const u = direction(a, joint), v = direction(joint, b);
  const determinant = cross(u, v);
  if (Math.abs(determinant) < 1e-5) return part;
  const cut = sign => {
    const before = extend(joint, normal(u), sign * startWidth / 2);
    const after = extend(joint, normal(v), sign * endWidth / 2);
    const t = cross(subtract(after, before), v) / determinant;
    const limit = Math.max(startWidth, endWidth) * 2;
    return extend(before, u, Math.max(-limit, Math.min(limit, t)));
  };
  part.points[2] = cut(1);
  part.points[6] = cut(-1);
  return part;
}

function outlineEdge(side, curved) {
  if (!curved) return side.slice(1, -1).map(point => `L ${point.join(" ")}`).join(" ");
  return side.slice(1, -1).map((point, i) => {
    const next = side[i + 2];
    const middle = [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2];
    return `Q ${point.join(" ")} ${middle.join(" ")}`;
  }).join(" ");
}

export function curvedRoadPath(points) {
  const n = (points.length - 2) / 2;
  return `M ${points[0].join(" ")} L ${points[1].join(" ")} ${outlineEdge(points.slice(1, n + 1), true)} `
    + `L ${points[n].join(" ")} L ${points[n + 1].join(" ")} L ${points[n + 2].join(" ")} `
    + `${outlineEdge(points.slice(n + 2), true)} L ${points.at(-1).join(" ")} Z`;
}

export function roadArrowOutline(points, mode, curved) {
  const n = (points.length - 2) / 2;
  const left = points.slice(1, n + 1).reverse(), right = points.slice(n + 2);
  const midpoint = (a, b) => a.map((value, axis) => (value + b[axis]) / 2);
  const centers = left.map((point, i) => midpoint(point, right[i]));
  const lengths = [0];
  for (let i = 1; i < n; i++) lengths.push(lengths.at(-1) + distance(centers[i - 1], centers[i]));
  const length = lengths.at(-1);
  if (length <= 0) return null;
  const firstArrow = mode === "start" || mode === "both", lastArrow = mode === "end" || mode === "both";
  const depth = (a, b) => roadArrowTrim(distance(a, b), length);
  const from = firstArrow ? depth(left[0], right[0]) : 0;
  const to = length - (lastArrow ? depth(left.at(-1), right.at(-1)) : 0);
  const cut = (edge, at) => {
    if (at === 0) return edge[0];
    if (at === length) return edge.at(-1);
    const i = lengths.findIndex(value => value >= at);
    const ratio = (at - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
    return edge[i - 1].map((value, axis) => value + (edge[i][axis] - value) * ratio);
  };
  const section = edge => [cut(edge, from), ...edge.filter((_, i) => lengths[i] > from && lengths[i] < to), cut(edge, to)];
  const a = section(left), b = section(right).reverse();
  const start = firstArrow ? referenceRoadCap(b.at(-1), centers[0], a[0]) : null;
  const end = lastArrow ? referenceRoadCap(a.at(-1), centers.at(-1), b[0]) : null;
  return { points: [...a, ...(end?.points ?? []), ...b, ...(start?.points ?? [])],
    d: `M ${a[0].join(" ")} ${outlineEdge(a, curved)} ${end?.d ?? ""} L ${b[0].join(" ")} `
      + `${outlineEdge(b, curved)} ${start?.d ?? ""} Z` };
}
