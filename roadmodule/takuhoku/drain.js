// Local coordinates: distance in from curb, height relative to pavement,
// longitudinal distance. The asphalt generator omits these same rectangles.
export function openings(data, armIndex, side) {
  const d = data.drains,
    arm = data.arms[armIndex]
  const centers = d.points.filter(([i, s]) => i === armIndex && s === side).map((p) => p[2])
  if (d.auto) {
    for (let p = arm.start + 1; p < arm.end; p += d.interval) centers.push(p)
  }
  const result = []
  for (const center of centers) {
    const a = center - d.length / 2,
      b = center + d.length / 2
    if (a < arm.start || b > arm.end || result.some((o) => a < o.b + 0.1 && b > o.a - 0.1)) continue
    result.push({ a, b, left: d.offset, right: d.offset + d.width })
  }
  return result
}

export function drain(layers, d, opening, project) {
  const { a, b, left, right } = opening
  const { type, thickness: h } = d
  const rim = 0.025
  function box(mat, x0, x1, z0, z1, y0, y1, tint = 1) {
    const rect = (y) => [project(x0, z0, y), project(x1, z0, y), project(x1, z1, y), project(x0, z1, y)]
    const top = rect(y1),
      bottom = rect(y0)
    layers[mat].quad(...top, tint)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      layers[mat].quad(top[i], top[j], bottom[j], bottom[i], tint * 0.68)
    }
  }
  const bottom = -0.34
  box('void', left, right, a, b, bottom - 0.025, bottom)
  for (const [x0, x1] of [
    [left, left + rim],
    [right - rim, right],
  ]) {
    box('rust', x0, x1, a, b, bottom, -h)
    box('zinc', x0, x1, a, b, -h, -0.001, 0.74)
  }
  const x0 = left + rim,
    x1 = right - rim,
    z0 = a + rim,
    z1 = b - rim
  for (const [za, zb] of [
    [a, z0],
    [z1, b],
  ]) {
    box('rust', x0, x1, za, zb, bottom, -h)
    box('zinc', x0, x1, za, zb, -h, -0.001, 0.79)
  }
  if (type === 5) {
    const half = (z0 + z1) / 2
    for (const [start, end] of [
      [z0, half - 0.006],
      [half + 0.006, z1],
    ])
      box('concrete', x0 + 0.003, x1 - 0.003, start, end, -h, -0.002, 0.78)
    return
  }
  const gap = d.pitch * (type === 1 ? 0.57 : 1)
  function bars(across, spacing, gauge, top) {
    const lo = across ? z0 : x0,
      hi = across ? z1 : x1
    const n = Math.max(2, Math.round((hi - lo) / spacing))
    for (let j = 1; j < n; j++) {
      const pos = lo + (j * (hi - lo)) / n
      const span = across
        ? [x0, x1, pos - gauge / 2, pos + gauge / 2]
        : [pos - gauge / 2, pos + gauge / 2, z0, z1]
      const value = 0.88 + 0.11 * Math.cos(j * 73 + a)
      box('zinc', ...span, -h, top, value)
    }
  }
  const across = Boolean(d.axis) !== (type === 3)
  bars(across, gap, type === 3 ? 0.012 : 0.007, -0.002)
  if (type !== 2) bars(!across, gap * [1, 2, 1, 4, 1.6][type], 0.006, -0.004)
  if (type === 4) {
    const mid = (a + b) / 2
    box('zinc', x0, x1, mid - 0.014, mid + 0.014, -h, -0.001, 0.65)
    for (const x of [x0 + 0.018, x1 - 0.018])
      box('rust', x - 0.009, x + 0.009, mid - 0.009, mid + 0.009, -0.0015, 0.0005)
  }
}
