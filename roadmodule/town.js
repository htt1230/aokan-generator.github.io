import * as T from './three.module.min.js'
import { point, section } from './surface.js'
import { drawSign } from '../sign.js'

const pi = Math.PI
const cube = new T.BoxGeometry()
const round = new T.CylinderGeometry(0.5, 0.5, 1, 20)
const leaves = new T.PlaneGeometry()
const foliage = texture(256, 256, (c) => {
  for (let i = 0; i < 1900; i++) {
    const a = i * 2.4,
      r = Math.sqrt(Math.random()) * 117
    const x = 128 + Math.cos(a) * r,
      y = 128 + Math.sin(a) * r
    c.fillStyle = 'hsl(75,20%,' + (53 + Math.random() * 24 + (256 - y) * 0.08) + '%)'
    c.beginPath()
    c.ellipse(x, y, 5 + Math.random() * 8, 4, a, 0, pi * 2)
    c.fill()
  }
})
const metal = 0x777975,
  white = 0xf5f3e9,
  red = 0xbe2827
export function texture(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  return map
}
function batch(parent) {
  const groups = new Map()
  const dummy = new T.Object3D()
  function add(x, y, z, w, h, d, color, angle = 0, geo = cube, tilt = 0) {
    dummy.position.set(x, y, z)
    dummy.rotation.set(0, angle, tilt, 'YXZ')
    dummy.scale.set(w, h, d)
    dummy.updateMatrix()
    if (!groups.has(geo)) groups.set(geo, [])
    groups.get(geo).push([dummy.matrix.clone(), color])
  }
  function finish() {
    for (const [geo, items] of groups) {
      const mesh = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ roughness: 0.77 }), items.length)
      items.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new T.Color(color))
      })
      if (geo === leaves) {
        mesh.material.map = foliage
        mesh.material.alphaTest = 0.5
        mesh.material.side = T.DoubleSide
      }
      mesh.castShadow = mesh.receiveShadow = true
      parent.add(mesh)
    }
  }
  return { add, finish }
}
function panel(parent, x, y, z, w, h, angle, map) {
  const plane = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, transparent: true }))
  plane.position.set(x, y, z)
  plane.rotation.y = angle
  parent.add(plane)
  return plane
}
function label(text, color) {
  return texture(768, 128, (c) => {
    c.fillStyle = color
    c.fillRect(0, 0, 768, 128)
    c.fillStyle = 'white'
    c.textAlign = 'center'
    c.font = 'bold 74px sans-serif'
    c.fillText(text, 384, 91, 710)
  })
}
async function guide(names) {
  const { defs, painted } = drawSign({ width: 2800, height: 1500, arrows: [] }, [], [])
  const img = new Image()
  img.src =
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="2800" height="1500">' +
        defs.outerHTML +
        painted.outerHTML +
        '</svg>',
    )
  await img.decode()
  return texture(1120, 600, (c) => {
    c.drawImage(img, 0, 0, 1120, 600)
    c.fillStyle = 'white'
    c.textAlign = 'center'
    c.font = 'bold 84px sans-serif'
    c.fillText(names[0], 560, 125)
    c.fillText(names[1], 230, 290)
    c.fillText(names[2], 890, 290)
    c.strokeStyle = 'white'
    c.lineWidth = 23
    for (const path of [
      [
        [560, 550],
        [560, 180],
      ],
      [
        [505, 234],
        [560, 176],
        [615, 234],
      ],
      [
        [150, 385],
        [970, 385],
      ],
      [
        [208, 327],
        [150, 385],
        [208, 443],
      ],
      [
        [912, 327],
        [970, 385],
        [912, 443],
      ],
    ]) {
      c.beginPath()
      for (const xy of path) c.lineTo(...xy)
      c.stroke()
    }
  })
}

export function town(scene, data) {
  const { add, finish } = batch(scene),
    blocks = [],
    lamps = []
  const pole = (x, z, h, r = 0.18, color = metal) => add(x, h / 2, z, r, h, r, color, 0, round)
  const block = (x, z, w, d, h) =>
    blocks.push(new T.Box3(new T.Vector3(x - w / 2, -1, z - d / 2), new T.Vector3(x + w / 2, h, z + d / 2)))
  const sign = (x, y, z, w, h, angle, text, bg) => panel(scene, x, y, z, w, h, angle, label(text, bg))
  const glass = [0x476073, 0x52687a, 0x304352, 0x8e9da3, 0x344654]
  const walls = [0xdddad0, 0xbcb2a3, 0x998b82, 0xc5c4bc, 0x8e9295]
  function building([x, z, w, d, floors, name], index) {
    const h = floors * 3.2 + 1
    const bank = name === 'bank',
      blue = name === 'glass'
    if (bank) {
      const r = w / 2
      add(x, 2, z, w, 4, w, 0x44545a, 0, round)
      for (const y of [0.4, 4]) add(x, y, z, w + 0.45, 0.74, w + 0.45, 0xc9c4b6, 0, round)
      for (let j = 0; j < 32; j++) {
        const a = (j * pi) / 16
        add(x + r * Math.sin(a), 2, z + r * Math.cos(a), 0.17, 3.6, 0.17, 0xcac7bc, a)
      }
      add(x, 4.4, z, w, 0.12, w, 0x739180, 0, round)
      block(x, z, w, d, h)
      return
    }
    block(x, z, w, d, h)
    add(x, h / 2 - 0.2, z, w, h + 0.4, d, blue ? 0xa79592 : walls[index % 5])
    add(x, h, z, w + 0.23, 0.25, d + 0.23, 0x767672)
    add(x, h + 0.9, z, w * 0.32, 1.8, d * 0.28, 0xadaaa4)
    for (let side = 0; side < 4; side++) {
      const a = (side * pi) / 2,
        span = side % 2 ? d : w,
        depth = (side % 2 ? w : d) / 2
      const face = (u, r) => [x + Math.cos(a) * u + Math.sin(a) * r, z - Math.sin(a) * u + Math.cos(a) * r]
      const cols = Math.max(2, Math.floor(span / 2.75))
      for (let floor = 0; floor < floors; floor++) {
        for (let col = 0; col < cols; col++) {
          const [px, pz] = face(((col + 0.5) / cols - 0.5) * span, depth + 0.04)
          const width = (span / cols) * (floor ? 0.57 + 0.13 * (index % 3) : 0.91)
          const y = floor * 3.2 + 1.87
          add(px, y, pz, width, floor ? 1.65 : 2.81, 0.1, glass[(col * 7 + floor * 3 + index) % 5], a)
          add(px, y, pz, 0.07, floor ? 1.67 : 2.83, 0.14, 0xcccabe, a)
          add(px, y + 0.49, pz, width, 0.05, 0.15, 0xb1ad9f, a)
          if (!floor) {
            add(px, y + 0.97, pz, width, 0.15, 0.13, 0x77858b, a)
            add(px, y - 1.06, pz, width, 0.45, 0.13, 0x666964, a)
          }
          add(px, y - (floor ? 0.88 : 1.44), pz, width + 0.17, 0.105, 0.31, 0xdddcd4, a)
        }
        if (floors > 8 && floor && side % 2 === 0) {
          const [px, pz] = face(0, depth + 0.6)
          add(px, floor * 3.2 + 0.6, pz, span, 0.97, 1.3, 0x88817b, a)
        }
      }
      if (name && !blue && ((z < 0 && side === 0) || (z > 0 && side === 2) || (x > 0 && side === 3))) {
        const [px, pz] = face(0, depth + 0.24)
        sign(
          px,
          3.58,
          pz,
          span,
          1.13,
          a,
          name,
          ['LAWSON', '銀行'].includes(name) ? '#1659a0' : name === '薬局' ? '#087e74' : '#a41b18',
        )
      }
    }
    if (blue) {
      for (let j = 0; j < 10; j++) {
        const a = -pi / 2 + ((j + 0.5) * pi) / 20
        const px = x - 2 + 7 * Math.sin(a),
          pz = z + 2 + 7 * Math.cos(a)
        for (let row = 0; row < 12; row++)
          add(
            px,
            5 + row * 1.65,
            pz,
            1.065,
            1.6,
            0.16,
            [0x236095, 0x3b7aa9, 0x538ab6, 0x315883][(row + j * 3) % 4],
            a,
          )
      }
      sign(x, 3.6, z + d / 2 + 0.26, 9, 0.95, 0, '元町駅前', '#294769')
    }
  }
  data.buildings.forEach(building)
  for (let i = 0; i < 4; i++)
    for (let j = -6; j <= 6; j++) {
      const [x, z] = point(i, j * 28, 193 + Math.sin(j * 7 + i) * 12)
      building([x, z, 14 + Math.abs(j), 19, 2 + ((j * j + i) % 7)], j + 6)
    }
  data.exits.forEach(([x, z], i) => {
    const a = i === 4 ? pi : (Math.sign(-x) * pi) / 2
    const w = i === 4 ? 7 : 4,
      d = i === 4 ? 4 : 7
    add(x, 1.7, z, w, 3.7, d, 0x425760)
    block(x, z, w, d, 4)
    add(x, 3.75, z, w + 0.52, 0.41, d + 0.52, 0xbccac6)
    for (const side of [-1, 1]) add(x + side * w * 0.49, 1.7, z, 0.17, 3.6, d + 0.1, 0xabb3ae)
    sign(
      x + Math.sin(a) * 2.16,
      3.08,
      z + Math.cos(a) * 2.16,
      6.9,
      0.94,
      a,
      '地下鉄　元町駅　' + (i + 1),
      '#0079ad',
    )
  })
  const parking = (x, z, w, d) => {
    add(x, 0.054, z, w, 0.1, d, 0x666664)
    for (let j = 0; j < d - 3; j += 2.6)
      for (const s of [-1, 1]) add(x + s * (w / 2 - 2.6), 0.112, z - d / 2 + j + 1, 0.1, 0.01, 5, white, pi / 2)
  }
  parking(-28, -27, 27, 26)
  parking(30, 45, 30, 17)
  for (const x of [-26, -19]) pole(x, -16, 6, 0.32, 0x25292a)
  add(-22.5, 5.4, -16, 9, 4.6, 0.48, 0x23272d)
  sign(-22.5, 5.45, -15.74, 8.7, 2.1, 0, '札幌　元町', '#293c51')
  function lamp(x, y, z, angle, axis, kind) {
    const map = texture(128, 128, (c) => {
      c.fillStyle = 'white'
      if (kind === 'arrow') {
        c.font = 'bold 106px sans-serif'
        c.fillText('→', 10, 98)
      } else if (kind.startsWith('ped')) {
        c.beginPath()
        c.arc(62, 22, 14, 0, 2 * pi)
        c.fill()
        c.lineWidth = 13
        c.strokeStyle = 'white'
        c.beginPath()
        const step = kind === 'pedGo' ? 24 : 6
        for (const path of [
          [
            [62, 39],
            [62, 77],
          ],
          [
            [62 - step, 114],
            [62, 77],
            [62 + step, 114],
          ],
          [
            [36, 69],
            [62, 43],
            [88, 69],
          ],
        ]) {
          c.moveTo(...path[0])
          for (const p of path.slice(1)) c.lineTo(...p)
        }
        c.stroke()
      } else {
        c.beginPath()
        c.arc(64, 64, 59, 0, 2 * pi)
        c.fill()
      }
    })
    const size = kind.startsWith('ped') ? 0.29 : 0.33
    const lens = panel(scene, x, y, z, size, size, angle, map)
    lamps.push({ axis, kind, lens })
  }
  data.arms.forEach((arm, i) => {
    const a = (-i * pi) / 2
    const pos = (u, d) => point(i, u, d)
    function box(u, y, d, w, h, l, col) {
      const [x, z] = pos(u, d)
      add(x, y, z, w, h, l, col, a)
    }
    const [, l, r] = arm.profile[0]
    const d = arm.cross
    const [x, z] = pos(l - 0.75, d + 3)

    box(l + 1.7, 6.08, d + 3, 5, 0.125, 0.125, metal)
    box(l + 4, 5.53, d + 3, 0.48, 1.36, 0.27, 0x313638)
    box(l + 4.47, 5.94, d + 3, 0.46, 0.45, 0.27, 0x313638)
    for (const [j, kind] of ['red', 'amber', 'green', 'arrow'].entries()) {
      const u = l + 4 + (j === 3 ? 0.47 : 0),
        y = 5.94 - (j % 3) * 0.41
      const [lx, lz] = pos(u, d + 2.852)
      lamp(lx, y, lz, a, i % 2, kind)
      box(u, y + 0.18, d + 2.81, 0.38, 0.04, 0.29, 0x26292c)
    }
    sign(x + Math.sin(a) * 0.17, 4.16, z + Math.cos(a) * 0.17, 2.56, 0.48, a, '北24東15', '#165788')
    for (const s of [-1, 1]) {
      const u = s < 0 ? l - 0.55 : r + 0.55
      const t = d - 2.25
      pole(...pos(u, t), 3.56, 0.115)
      box(u, 2.75, t, 0.23, 0.75, 0.41, 0x343a39)
      const [px, pz] = pos(u - s * 0.12, t)
      lamp(px, 2.93, pz, a - (s * pi) / 2, 1 - (i % 2), 'pedStop')
      lamp(px, 2.59, pz, a - (s * pi) / 2, 1 - (i % 2), 'pedGo')
      for (let j = 0; j < 3; j++) {
        if (s === 1) continue
        const [pd, , pr] = data.arms[(i + 3) % 4].profile[0]
        const start = arm.profile[0][0]
        const f = (j + 0.5) / 3
        const v = l - 0.58 - (pd + l - 0.58) * f * f
        const dist = pr + 0.58 + (start - pr - 0.58) * (1 - f) ** 2
        const [gx, gz] = pos(v, dist)
        const theta = a + Math.atan2((start - pr - 0.58) * (1 - f), (pd + l - 0.58) * f)
        for (let n = 0; n < 4; n++)
          add(
            gx + (n - 1.5) * 0.34 * Math.cos(theta),
            0.82,
            gz - (n - 1.5) * 0.34 * Math.sin(theta),
            0.35,
            0.067,
            0.068,
            n % 2 ? red : white,
            theta,
          )
        for (const b of [-1, 1])
          pole(
            gx + b * 0.65 * Math.cos(theta),
            gz - b * 0.65 * Math.sin(theta),
            0.82,
            0.066,
            b > 0 ? red : white,
          )
      }
      const wires = [pos(s < 0 ? l - 0.75 : r + 0.75, d + 3)]
      if (s > 0) pole(...wires[0], 11.2, 0.25)
      else pole(x, z, 11.2, 0.24)
      for (const dist of data.fixtures.poles) {
        const row = section(arm, dist),
          off = row[s < 0 ? 1 : 2] + s * 0.78
        const [px, pz] = pos(off, dist)
        pole(px, pz, 11.7, 0.29, 0x757370)
        box(off, 10.5, dist, 2.2, 0.13, 0.16, metal)
        box(off - s * 0.9, 8.22, dist, 2, 0.09, 0.12, metal)
        box(off - s * 1.85, 8.18, dist, 0.55, 0.16, 0.82, 0xced1ce)
        wires.push([px, pz])
      }
      const opposite = (i + 2) % 4
      const farArm = data.arms[opposite]
      const lastPole = point(opposite, farArm.profile[0][s > 0 ? 1 : 2] - s * 0.75, farArm.cross + 3)
      if (i < 2) wires.unshift(lastPole)
      for (let j = 0; j < wires.length - 1; j++)
        for (let wire = 0; wire < 5; wire++) {
          const vertices = []
          for (let n = 0; n <= 10; n++) {
            const t = n / 10
            const [px, pz] = wires[j].map((v, k) => v * (1 - t) + wires[j + 1][k] * t)
            vertices.push(
              new T.Vector3(
                px + Math.cos(a) * wire * 0.18,
                10.9 - wire * 0.36 - 2.6 * t * (1 - t),
                pz - Math.sin(a) * wire * 0.18,
              ),
            )
          }
          scene.add(new T.Line(new T.BufferGeometry().setFromPoints(vertices), wireMat))
        }
      for (const dist of data.fixtures.trees) {
        if (arm.cuts.some(([side, b, e]) => s === side && dist > b - 1 && dist < e + 1)) continue
        const u = section(arm, dist)[s < 0 ? 1 : 2] + s * 1.1
        const [px, pz] = pos(u, dist)
        box(u, 0.16 + data.grade.long * pz, dist, 1.35, 0.08, 1.6, 0x514734)
        pole(px, pz, 4, 0.25, 0x554437)
        for (let n = 0; n < 25; n++) {
          const radius = 1.21 * Math.sin((n + 4) * 0.105)
          add(
            px + Math.cos(n * 4) * radius,
            3.4 + n * 0.124,
            pz + Math.sin(n * 4) * radius,
            2.5,
            2.5,
            1,
            [0x446925, 0x689433, 0x507b27, 0x81a345][n % 4],
            n * 1.73,
            leaves,
          )
        }
      }
    }
    const [mx, mz] = pos(3, 34)
    add(
      mx,
      Math.min(3 - section(arm, 34)[1], section(arm, 34)[2] - 3) * data.grade.cross +
        0.019 +
        mz * data.grade.long,
      mz,
      0.68,
      0.019,
      0.68,
      0x343736,
      0,
      round,
    )
    const [sx, sz] = pos(r + 0.75, d + 5)
    pole(sx, sz, 3.5, 0.08)
    panel(
      scene,
      sx,
      3,
      sz,
      0.65,
      0.65,
      a + pi,
      texture(128, 128, (c) => {
        c.fillStyle = 'white'
        c.strokeStyle = '#c92827'
        c.lineWidth = 13
        c.beginPath()
        c.arc(64, 64, 57, 0, 2 * pi)
        c.fill()
        c.stroke()
        c.fillStyle = '#184277'
        c.font = 'bold 60px sans-serif'
        c.fillText(data.fixtures.speed, 29, 86)
      }),
    )
    if (arm.sign) {
      const [bx, bz] = pos(6, 72)
      pole(...pos(10.3, 72), 7.7, 0.29)
      box(8, 7, 72, 5, 0.22, 0.22, metal)
      guide(arm.sign).then((map) => panel(scene, bx, 6.65, bz, 5.6, 3, a + pi, map))
    }
  })
  for (const [x, z] of data.fixtures.hydrants) {
    pole(x, z, 1.03, 0.18, 0xf1b921)
    add(x, 0.86, z, 0.48, 0.16, 0.18, 0xffc531)
  }
  finish()
  return { blocks, lamps }
}
const wireMat = new T.LineBasicMaterial({ color: 0x252527 })
export function signals(lamps, s, t) {
  const half = s.green + s.blink + s.amber * 2 + s.arrow + s.clear
  const phase = t % half,
    axis = Math.floor(t / half) % 2
  const yellow = s.green + s.blink,
    turn = yellow + s.amber
  for (const lamp of lamps) {
    const active = axis === lamp.axis
    const walk = active && (phase < s.green || (phase < yellow && phase % 1 < 0.5))
    const on = {
      green: active && phase < yellow,
      amber:
        active && ((phase >= yellow && phase < turn) || (phase >= turn + s.arrow && phase < half - s.clear)),
      red: !active || (phase >= turn && phase < turn + s.arrow) || phase >= half - s.clear,
      arrow: active && phase >= turn && phase < turn + s.arrow,
      pedGo: walk,
      pedStop: !walk,
    }
    const tint = {
      green: 0x00ffbb,
      amber: 0xffb919,
      red: 0xff3022,
      arrow: 0x32ffaf,
      pedGo: 0x23ffbb,
      pedStop: 0xff3729,
    }
    lamp.lens.material.color.set(on[lamp.kind] ? tint[lamp.kind] : 0x141c20)
  }
}

export function drains(parent, data) {
  const g = data.drain,
    near = new T.Group(),
    far = new T.Group()
  const detailed = batch(near),
    simple = batch(far)
  const w = g.width,
    l = g.length
  simple.add(0, 0, 0, w, 0.012, l, 0x373938)
  detailed.add(0, -0.008, 0, w, 0.016, l, 0x101517)
  for (const s of [-1, 1]) {
    detailed.add(s * (w / 2 - 0.013), 0.005, 0, 0.026, 0.027, l, metal)
    detailed.add(0, 0.005, s * (l / 2 - 0.013), w, 0.027, 0.026, metal)
  }
  if (g.type === 5) detailed.add(0, 0.004, 0, w, 0.03, l, 0xaca99e)
  else {
    const gap = g.gap * [1, 1.4, 0.59, 1.2, 1.1][g.type]
    for (let x = -w / 2 + gap; x < w / 2 - 0.01; x += gap) detailed.add(x, 0.006, 0, 0.011, 0.024, l, 0x888983)
    const step = gap * [1, 20, 2.5, 4, 1.5][g.type]
    for (let z = -l / 2 + step; z < l / 2; z += step) detailed.add(0, 0.005, z, w, 0.023, 0.011, metal)
  }
  detailed.finish()
  simple.finish()
  near.children[0].material.metalness = g.metal
  const list = [...g.extra]
  data.arms.forEach((arm, i) => {
    for (const s of [-1, 1])
      for (let d = g.start; d <= g.end; d += g.interval)
        if (d > arm.cross + 2 && !g.remove.some(([a, b, c]) => a === i && b === s && c === d))
          list.push([i, s, d])
  })
  for (const [i, s, d] of list) {
    const edge = section(data.arms[i], d)[s < 0 ? 1 : 2]
    const [x, z] = point(i, edge - s * g.offset, d)
    const lod = new T.LOD()
    lod.addLevel(near.clone(), 0)
    lod.addLevel(far.clone(), 14)
    lod.position.set(
      x,
      z * data.grade.long + data.grade.cross * g.offset + data.grade.gutter * Math.min(0.42, g.offset) + 0.006,
      z,
    )
    lod.rotation.order = 'YXZ'
    lod.rotation.z = -s * (data.grade.cross + data.grade.gutter)
    lod.rotation.y = (-i * pi) / 2 + (g.angle * pi) / 180 + ((g.axis + (g.type === 3 ? 1 : 0)) * pi) / 2
    parent.add(lod)
  }
}
