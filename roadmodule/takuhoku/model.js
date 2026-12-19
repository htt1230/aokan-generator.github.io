import * as T from '../three.module.min.js'
import { point, clamp, mix } from '../surface.js'
import { openings, drain } from './drain.js'

const xyz = ([x, z], y) => [x, y, z]
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const interpolate = (a, b, k) => a.map((v, i) => mix(v, b[i], k))
const base = -0.44
class Layer {
  positions = []
  uv = []
  colors = []
  triangle(a, b, c, tint = 1) {
    const normal = new T.Triangle(...[a, b, c].map((p) => new T.Vector3(...p))).getNormal(new T.Vector3())
    if (!normal.lengthSq()) return
    if (normal.y < 0) [a, c] = [c, a]
    for (const [x, y, z] of [a, b, c]) {
      this.positions.push(x, y, z)
      if (Math.abs(normal.y) > 0.55) this.uv.push(x / 4, z / 4)
      else this.uv.push((Math.abs(normal.x) > 0.7 ? z : x) / 4, y / 4)
      this.colors.push(tint, tint, tint)
    }
  }
  quad(a, b, c, d, tint) {
    this.triangle(a, b, c, tint)
    this.triangle(a, c, d, tint)
  }
  mesh(name, mat) {
    const geo = new T.BufferGeometry()
    for (const [key, data, size] of [
      ['position', this.positions, 3],
      ['uv', this.uv, 2],
      ['color', this.colors, 3],
    ])
      geo.setAttribute(key, new T.Float32BufferAttribute(data, size))
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, mat)
    mesh.name = name
    mesh.castShadow = name !== 'line'
    mesh.receiveShadow = true
    return mesh
  }
}

function paintRoad(road, line, data) {
  // Clip each stripe to individual road triangles. Barycentric interpolation
  // preserves the exact surface height even where the crossfall changes.
  function clip(poly, axis, limit, sign) {
    const out = []
    for (let j = 0; j < poly.length; j++) {
      const a = poly[j],
        b = poly[(j + 1) % poly.length]
      const va = sign * (a[axis] - limit),
        vb = sign * (b[axis] - limit)
      if (va >= 0) out.push(a)
      if (va * vb < 0) out.push(interpolate(a, b, va / (va - vb)))
    }
    return out
  }
  const { stripe, pitch, stopWidth, centerWidth } = data.markings
  data.arms.forEach((arm, i) => {
    const [d, length, offset, count] = arm.cross
    const [stop, w] = arm.stop
    const rects = [
      [arm.center, arm.center + w, stop - stopWidth / 2, stop + stopWidth / 2],
      [arm.center - centerWidth / 2, arm.center + centerWidth / 2, d + length / 2, arm.end],
    ]
    for (let n = 0; n < count; n++) {
      const u = offset + (n - (count - 1) / 2) * pitch
      rects.push([u - stripe / 2, u + stripe / 2, d - length / 2, d + length / 2])
    }
    const u = point(i, 1, 0),
      v = point(i, 0, 1)
    const p = road.positions
    for (let j = 0; j < p.length; j += 9) {
      const tri = [j, j + 3, j + 6].map((k) => [
        u[0] * p[k] + u[1] * p[k + 2],
        v[0] * p[k] + v[1] * p[k + 2],
        p[k + 1],
      ])
      if (tri.every((t) => t[1] < d - length / 2)) continue
      for (const [left, right, near, far] of rects) {
        let poly = clip(tri, 0, left, 1)
        poly = clip(poly, 0, right, -1)
        poly = clip(poly, 1, near, 1)
        poly = clip(poly, 1, far, -1)
        const points = poly.map(([x, z, h]) => xyz(point(i, x, z), h + 0.0006))
        for (let k = 2; k < points.length; k++) line.triangle(points[0], points[k - 1], points[k])
      }
    }
  })
}

function ramp(arm, s, d, k) {
  let amount = clamp(1 - Math.max(0, Math.abs(d - arm.cross[0]) - arm.cross[1] / 2) / k.transition)
  let low = k.low
  for (const [side, start, end] of arm.drive) {
    if (s !== side) continue
    const blend = clamp(1 - Math.max(0, start - d, d - end) / k.transition)
    if (blend > amount) {
      amount = blend
      low = Math.min(0.05, k.low + 0.02)
    }
  }
  return { amount, low }
}

function sidewalk(path, layers, k, center = null) {
  // Arc length, rather than curve parameter, sets the block joints.
  const samples = [{ ...path(0), length: 0 }]
  for (let i = 1; i <= 160; i++) {
    const sample = path(i / 160),
      prev = samples.at(-1)
    samples.push({ ...sample, length: prev.length + distance(sample.inner, prev.inner) })
  }
  const total = samples.at(-1).length
  const stations = [0, total]
  for (let d = 0.14; d < total; d += 0.14) stations.push(d)
  for (let d = k.length; d < total; d += k.length) stations.push(d - k.joint, d - k.joint * 0.5, d)
  let idx = 1
  function section(d) {
    while (samples[idx].length < d && idx < 160) idx++
    const a = samples[idx - 1],
      b = samples[idx]
    const t = (idx - 1 + (d - a.length) / (b.length - a.length)) / 160
    const { inner, outer, amount, low } = path(t)
    const width = distance(inner, outer)
    const inset =
      Math.max(0, 1 - Math.abs((d % k.length) - (k.length - k.joint * 0.5)) / (k.joint * 0.5)) * 0.0035
    const h = mix(k.height, low, amount) - inset
    const bevel = Math.min(h * 0.42, k.bevel)
    const at = (x, y) => xyz(interpolate(inner, outer, x / width), y)
    const rear = mix(k.walk, low, amount)
    const rim = [
      at(0, 0),
      at(inset, h - bevel),
      at(bevel + inset, h),
      at(k.width - bevel, h),
      at(k.width, rear),
    ]
    const top = [rim.at(-1)]
    for (const f of [0.2, 0.48, 0.75, 1]) {
      const run = (width - k.width) * f
      const target = k.walk + run * 0.012
      top.push(at(k.width + run, mix(target, mix(low, target, clamp(run / 2.3)), amount)))
    }
    return { rim, top }
  }
  let prev = null,
    lastD = 0
  for (const d of stations.sort((a, b) => a - b)) {
    if (prev && d - lastD < 0.00001) continue
    const row = section(d)
    if (prev) {
      if (center) layers.road.triangle(center, prev.rim[0], row.rim[0])
      const joint = ((d + lastD) / 2) % k.length > k.length - k.joint
      for (let j = 0; j < 4; j++) {
        const shade = 0.86 + 0.1 * Math.cos(Math.floor(d / k.length) * 42)
        layers[joint ? 'joint' : 'concrete'].quad(
          prev.rim[j],
          prev.rim[j + 1],
          row.rim[j + 1],
          row.rim[j],
          shade * (j === 0 ? 0.75 : 1),
        )
        layers.walk.quad(
          prev.top[j],
          prev.top[j + 1],
          row.top[j + 1],
          row.top[j],
          0.93 + 0.05 * Math.cos(d * 0.7),
        )
      }
      wall(layers.slab, prev.top.at(-1), row.top.at(-1))
    }
    if (!center && d === total) {
      for (let j = 1; j < row.top.length; j++) wall(layers.slab, row.top[j - 1], row.top[j])
      const bottom = [row.rim[0][0], -0.18, row.rim[0][2]]
      const rear = [row.rim[4][0], -0.18, row.rim[4][2]]
      for (let j = 1; j < row.rim.length; j++)
        layers.concrete.triangle(bottom, row.rim[j - 1], row.rim[j], 0.85)
      layers.concrete.triangle(bottom, row.rim[4], rear, 0.85)
      wall(layers.slab, bottom, rear)
    }
    prev = row
    lastD = d
  }
}
function wall(layer, a, b) {
  layer.quad(a, b, [b[0], base, b[2]], [a[0], base, a[2]])
}

export function build(data, mats) {
  const layers = Object.fromEntries(Object.keys(mats).map((name) => [name, new Layer()]))
  const { road, slab } = layers
  const k = data.curb
  const peak = 0.018 + 4.5 * data.slope
  const center = [0, peak, 0]
  data.arms.forEach((arm, i) => {
    const next = data.arms[(i + 1) % 4],
      corner = data.corners[i],
      prior = data.corners[(i + 3) % 4]
    const at = (u, d) => point(i, u, d)
    const [l, r] = arm.edges,
      mid = (l + r) / 2
    const height = (x) => data.slope * x + 0.018 * Math.min(1, x / 1.2)
    for (const side of [-1, 1]) {
      const j = side < 0 ? 0 : 1
      const edge = arm.edges[j],
        reach = Math.abs(mid - edge)
      const outerStart = side < 0 ? prior.cut[1] : corner.cut[0]
      const pos = (x, d, y = 0) => xyz(at(edge - side * x, d), height(x) + y)
      const holes = openings(data, i, side)
      const ds = [arm.start, arm.end, ...holes.flatMap((o) => [o.a, o.b])].sort((a, b) => a - b)
      const xs = [
        ...new Set([0, 0.06, 0.28, 0.63, 1.2, reach, ...holes.flatMap((o) => [o.left, o.right])]),
      ].sort((a, b) => a - b)
      for (let col = 1; col < xs.length; col++) {
        const x0 = xs[col - 1],
          x1 = xs[col]
        road.triangle(center, pos(x0, arm.start), pos(x1, arm.start))
        wall(slab, pos(x0, arm.end), pos(x1, arm.end))
        for (let n = 1; n < ds.length; n++) {
          const a = ds[n - 1],
            b = ds[n]
          if (holes.some((o) => x0 >= o.left && x1 <= o.right && a >= o.a && b <= o.b)) continue
          road.quad(
            pos(x0, a),
            pos(x1, a),
            pos(x1, b),
            pos(x0, b),
            x1 <= 0.28 ? 0.68 : x1 <= 0.63 ? 0.85 : 1,
          )
        }
      }
      for (const hole of holes) drain(layers, data.drains, hole, pos)
      sidewalk(
        (t) => {
          const d = mix(arm.start, arm.end, t)
          return {
            inner: at(edge, d),
            outer: at(arm.back[j], mix(outerStart, arm.end, t)),
            ...ramp(arm, side, d, k),
          }
        },
        layers,
        k,
      )
    }
    const [h0, h1] = corner.handles
    const [a, b] = corner.cut
    const other = -next.edges[0]
    const curve = (t) => {
      const q = 1 - t
      const u = r + (next.start - r) * t * t * (3 - 2 * t) - 3 * h1 * q * t * t
      const d = arm.start + (other - arm.start) * t * t * (3 - 2 * t) - 3 * h0 * q * q * t
      const cut = interpolate([arm.back[1], a], [b, -next.back[0]], t)
      const first = ramp(arm, 1, d, k),
        second = ramp(next, -1, u, k)
      const drop = first.amount > second.amount ? first : second
      return { inner: at(u, d), outer: at(...cut), ...drop }
    }
    sidewalk(curve, layers, k, center)
  })
  paintRoad(road, layers.line, data)
  const group = new T.Group()
  for (const [name, layer] of Object.entries(layers))
    if (layer.positions.length) group.add(layer.mesh(name, mats[name]))
  return group
}
