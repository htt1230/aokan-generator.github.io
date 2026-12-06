// 108の2-A (図16-124), normalized from its 150 mm shaft. Coordinates
// are distance back from the tip and offset across the shaft.
const headProfile = [
  ["M", 220.82, -75],
  ["L", 230.60, -114.08],
  ["C", 233.44, -125.39, 227.38, -130.08, 217.14, -124.48],
  ["L", 7.65, -10.06],
  ["C", -2.59, -4.47, -2.53, 4.57, 7.77, 10.05],
  ["L", 217.02, 121.04],
  ["C", 227.32, 126.51, 233.37, 121.73, 230.46, 110.44],
  ["L", 221.32, 75],
];

export const defaultArrowheadFactor = 0.7;

export function referenceArrowhead(tip, [ux, uy], shaftWidth, span, length = defaultArrowheadFactor, width = defaultArrowheadFactor, sideDirection = 1) {
  const scale = shaftWidth / 150;
  const depthScale = Math.min(scale * length / defaultArrowheadFactor, span / 245);
  const flank = width / defaultArrowheadFactor;
  const commands = headProfile.map(([kind, ...coordinates]) => {
    const values = [];
    for (let i = 0; i < coordinates.length; i += 2) {
      const back = coordinates[i] * depthScale, offset = coordinates[i + 1];
      const side = sideDirection * Math.sign(offset) * (Math.min(75, Math.abs(offset)) + Math.max(0, Math.abs(offset) - 75) * flank) * scale;
      values.push(tip[0] - ux * back - uy * side, tip[1] - uy * back + ux * side);
    }
    return [kind, ...values];
  });
  return { commands, depth: 221.32 * depthScale,
    negativeWing: commands[1].slice(1), positiveWing: commands.at(-2).slice(-2),
    negativeShaft: commands[0].slice(1), positiveShaft: commands.at(-1).slice(1) };
}

export const roadArrowTrim = (width, length) => Math.min(width * 221.32 / 150, length * 0.36);

export function referenceRoadCap(first, tip, last) {
  const center = first.map((value, i) => (value + last[i]) / 2);
  const reach = Math.hypot(tip[0] - center[0], tip[1] - center[1]);
  if (!reach) return { d: "", points: [] };
  const ux = (tip[0] - center[0]) / reach, uy = (tip[1] - center[1]) / reach;
  const shaftWidth = Math.hypot(last[0] - first[0], last[1] - first[1]);
  const side = (first[0] - center[0]) * -uy + (first[1] - center[1]) * ux;
  const head = referenceArrowhead(tip, [ux, uy], shaftWidth, reach * 245 / 221.32,
    defaultArrowheadFactor, defaultArrowheadFactor, side > 0 ? -1 : 1);
  return {
    d: head.commands.map(([command, ...values]) => (command === "M" ? "L" : command) + values.join(" ")).join(" "),
    points: [head.negativeShaft, head.negativeWing, tip, head.positiveWing, head.positiveShaft],
  };
}
