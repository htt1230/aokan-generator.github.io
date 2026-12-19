import * as T from './three.module.min.js'
import { terrain, pavement } from './surface.js'
import { town, signals, drains, texture } from './town.js'

const $ = (s) => document.querySelector(s)
const initial = await (await fetch('./site.json')).json()
const data = structuredClone(initial)
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(67, 1, 0.035, 620)
const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
const canvas = renderer.domElement
document.body.append(canvas)
renderer.shadowMap.type = T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate = false
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.04
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)
resize()
scene.fog = new T.FogExp2(0xdce6ea, 0.0049)
scene.background = new T.Color(0xb1d8ff)
const sky = new T.Mesh(
  new T.SphereGeometry(440, 48, 32),
  new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { day: { value: 1 } },
    vertexShader:
      'varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 dir;
    uniform float day;
    float hash(vec2 p){return fract(sin(dot(p,vec2(12.989,78.233)))*43758.54);}
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    void main(){
      vec3 d=normalize(dir);
      vec2 p=d.xz/max(.04,d.y)*3.;
      float n=0.,amp=.52;
      for(int i=0;i<6;i++){n+=noise(p)*amp;p=p*2.11+4.;amp*=.5;}
      vec3 col=mix(vec3(.89,.92,.96),vec3(.14,.46,.86),smoothstep(.0,.67,d.y));
      col=mix(col,vec3(.99),smoothstep(.50,.72,n)*smoothstep(.03,.24,d.y));
      gl_FragColor=vec4(col*day,1.);
    }`,
  }),
)
scene.add(sky)
const sun = new T.DirectionalLight(0xffefd6, 2),
  hemi = new T.HemisphereLight(0xe4efff, 0xb2a797, 1.6)
sun.castShadow = true
Object.assign(sun.shadow.camera, { left: -73, right: 73, top: 73, bottom: -73, near: 1, far: 300 })
sun.shadow.normalBias = 0.035
sun.shadow.bias = -0.00015
scene.add(sun, sun.target, hemi)
const lot = new T.Mesh(new T.PlaneGeometry(600, 600), new T.MeshStandardMaterial({ color: 0x767570 }))
lot.rotation.x = -Math.PI / 2 - data.grade.long
lot.position.y = -0.015
lot.receiveShadow = true
scene.add(lot)
const { blocks, lamps } = town(scene, data)
const helpers = new T.Group()
blocks.forEach((b) => helpers.add(new T.Box3Helper(b, 0x00ffff)))
scene.add(helpers)
if (data.models.length) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  for (const model of data.models) {
    const asset = (await new GLTFLoader().loadAsync(model.url)).scene
    asset.position.fromArray(model.position)
    asset.rotation.y = model.yaw || 0
    scene.add(asset)
    blocks.push(new T.Box3().setFromObject(asset))
  }
}
const road = pavement(94, 984),
  walk = pavement(116, 238)
// A second, 38 m texture layer breaks up the repetition of the 4 m stone map.
const wear = texture(2048, 2048, (c) => {
  c.fillStyle = 'white'
  c.fillRect(0, 0, 2048, 2048)
  let seed = 119
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 2400; i++) {
    const x = rand() * 2048,
      y = rand() * 2048,
      r = rand() * 96 + 10
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, '#33281e09')
    g.addColorStop(1, '#33281e00')
    c.fillStyle = g
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  function crack(x, y, angle, n) {
    c.strokeStyle = '#24211f88'
    c.lineWidth = 0.4 + rand() * 1.1
    c.beginPath()
    c.moveTo(x, y)
    for (let j = 0; j < n; j++) {
      angle += (rand() - 0.5) * 0.88
      x += 5 * Math.cos(angle)
      y += 5 * Math.sin(angle)
      c.lineTo(x, y)
    }
    c.stroke()
    if (n > 14) crack(x, y, angle + 1.2, n / 3)
  }
  for (let j = 0; j < 85; j++) crack(rand() * 2048, rand() * 2048, rand() * 6, 10 + rand() * 55)
})
road.onBeforeCompile = (shader) => {
  shader.uniforms.wear = { value: wear }
  shader.fragmentShader =
    'uniform sampler2D wear;\n' +
    shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n diffuseColor.rgb *= texture2D(wear,vMapUv*0.10526).rgb;',
    )
}
const surface = (map, color) =>
  new T.MeshStandardMaterial({ map, color, vertexColors: true, side: T.DoubleSide })
const paintMap = texture(1024, 1024, (c) => {
  c.fillStyle = '#f7f6eb'
  c.fillRect(0, 0, 1024, 1024)
  for (let j = 0; j < 28000; j++) {
    c.fillStyle = j % 3 ? '#acaea7' : '#696967'
    c.fillRect(Math.random() * 1024, Math.random() * 1024, Math.random() * 4, Math.random() * 4)
  }
  for (let j = 0; j < 58; j++) {
    const x = Math.random() * 1024,
      y = Math.random() * 1024
    for (let a = 0; a < 80; a++) c.fillRect(x + Math.random() * 21, y + Math.random() * 53, 4, 5)
  }
})
const tile = texture(128, 128, (c) => {
  c.fillStyle = '#ae7c37'
  c.fillRect(0, 0, 128, 128)
  c.fillStyle = '#ecc064'
  c.fillRect(2, 2, 124, 124)
  c.shadowColor = '#805223'
  c.shadowBlur = 3
  c.shadowOffsetY = 2
  for (let x = 13; x < 128; x += 25)
    for (let y = 13; y < 128; y += 25) {
      c.beginPath()
      c.arc(x, y, 7, 0, Math.PI * 2)
      c.fill()
    }
})
tile.repeat.setScalar(4 / 0.3)
const mats = {
  road,
  walk,
  paint: surface(paintMap, 0xffffff),
  repair: surface(road.map, 0xe1e0db),
  tactile: surface(tile, 0xffffff),
  curb: surface(walk.map, 0xffffff),
}
mats.curb.color.set(data.curb.color).multiplyScalar(3.6)
// Index the actual rendered triangles once per rebuild. A vertical ray only
// needs the triangles sharing its 2 m cell, including both sides of a curb.
const cells = new Map()
const cell = (x, z) => Math.floor(x / 2) * 1024 + Math.floor(z / 2)
function indexGround(mesh) {
  const attr = mesh.geometry.attributes.position
  for (let i = 0; i < attr.count; i += 3) {
    const x0 = Math.min(attr.getX(i), attr.getX(i + 1), attr.getX(i + 2))
    const x1 = Math.max(attr.getX(i), attr.getX(i + 1), attr.getX(i + 2))
    const z0 = Math.min(attr.getZ(i), attr.getZ(i + 1), attr.getZ(i + 2))
    const z1 = Math.max(attr.getZ(i), attr.getZ(i + 1), attr.getZ(i + 2))
    for (let x = Math.floor(x0 / 2); x <= Math.floor(x1 / 2); x++)
      for (let z = Math.floor(z0 / 2); z <= Math.floor(z1 / 2); z++) {
        const key = x * 1024 + z
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key).push(attr, i)
      }
  }
}
const ground = new T.Group(),
  grates = new T.Group()
scene.add(ground, grates)
function rebuild() {
  for (const obj of ground.children) obj.geometry.dispose()
  ground.clear()
  ground.add(...terrain(data, mats))
  cells.clear()
  ground.children.slice(0, 3).forEach(indexGround)
}
function drainage() {
  const disposed = new Set()
  grates.traverse((obj) => {
    if (!obj.isInstancedMesh) return
    obj.dispose()
    if (!disposed.has(obj.material)) obj.material.dispose()
    disposed.add(obj.material)
  })
  grates.clear()
  drains(grates, data)
}
function lighting() {
  const s = data.settings
  const a = ((s.hour - 6) * Math.PI) / 12,
    day = Math.max(0.16, Math.sin(a))
  sky.material.uniforms.day.value = 0.45 + 0.55 * day
  sun.position.set(120 * Math.cos(a), 105 * day, 61)
  sun.intensity = s.sun * day
  hemi.intensity = 1.68 * day + 0.35
  renderer.shadowMap.enabled = !!s.shadow
  if (s.shadow && sun.shadow.mapSize.x !== s.shadow) {
    sun.shadow.map?.dispose()
    sun.shadow.map = null
    sun.shadow.mapSize.setScalar(s.shadow)
  }
  renderer.shadowMap.needsUpdate = true
  for (const mat of [road, walk]) {
    mat.normalScale.setScalar(s.normal)
    mat.roughness = s.rough
  }
  helpers.visible = s.collision
  scene.traverse((obj) => {
    if (obj.isMesh && obj !== sky) obj.material.wireframe = s.wire
  })
}
function update(group) {
  if (!group || group === 'curb') rebuild()
  if (!group || group === 'drain') drainage()
  lighting()
}
update()
const views = [
  ['北西の歩道', -14.6, 1.79, -12.85, 10, 3.45, -8.7],
  ['交差点俯瞰', 0, 73, 0, 0, 0, -0.01],
  ['全域俯瞰', 0, 248, 0, 0, 0, -0.01],
  ['北東の歩道', 14, 1.8, -15, -12, 2, 13],
  ['南東の歩道', 14, 1.8, 15, -12, 2, -14],
  ['南西の歩道', -12, 1.8, 15, 12, 2, -13],
  ['横断歩道', -18.5, 1.7, -9, -18, 1, 12],
  ['乗り入れ部', -8.4, 0.47, -26, -9.65, 0.1, -29.6],
  ['歩道の傾斜', -12, 0.84, -26.5, -9.6, 0.05, -29],
  ['格子蓋', -8.82, 0.74, -16.48, -9.48, 0, -17],
  ['舗装面', -3, 0.43, -10, -2.9, 0, -10.52],
  ['信号と標示', -4, 1.7, -5, -5, 3, -20],
]
views.forEach(([name], i) => $('#view').add(new Option(name, i)))
camera.rotation.order = 'YXZ'
let velocity = 0,
  walking = false
function view() {
  const [, x, y, z, tx, ty, tz] = views[+$('#view').value]
  scene.fog.density = y > 50 ? 0.00065 : 0.0049
  camera.position.set(x, y, z)
  camera.lookAt(tx, ty, tz)
  velocity = 0
}
view()
$('#view').onchange = view
const keys = new Set(),
  ray = new T.Ray()
const triangle = new T.Triangle(),
  hit = new T.Vector3()
function height(x, z) {
  ray.origin.set(x, 4, z)
  ray.direction.set(0, -1, 0)
  const faces = cells.get(cell(x, z)) || []
  let y = z * data.grade.long - 0.015
  for (let n = 0; n < faces.length; n += 2) {
    const attr = faces[n],
      i = faces[n + 1]
    triangle.setFromAttributeAndIndices(attr, i, i + 1, i + 2)
    if (ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, hit)) y = Math.max(y, hit.y)
  }
  return y
}
function step(dt) {
  const s = data.settings,
    p = camera.position
  const input = new T.Vector3(+keys.has('KeyD') - keys.has('KeyA'), 0, +keys.has('KeyS') - keys.has('KeyW'))
  input.normalize().applyAxisAngle(T.Object3D.DEFAULT_UP, camera.rotation.y)
  input.multiplyScalar(dt * s.speed * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 2.4 : 1))
  for (const axis of ['x', 'z']) {
    const old = p[axis]
    p[axis] = T.MathUtils.clamp(old + input[axis], -149, 149)
    if (
      blocks.some(
        (b) => p.x > b.min.x - 0.24 && p.x < b.max.x + 0.24 && p.z > b.min.z - 0.24 && p.z < b.max.z + 0.24,
      )
    )
      p[axis] = old
  }
  const floor = height(p.x, p.z) + s.eye
  velocity -= 9.81 * dt
  p.y += velocity * dt
  if (p.y <= floor) {
    p.y = floor
    velocity = 0
  }
}
function start() {
  $('aside').hidden = true
  $('#toggle').setAttribute('aria-expanded', 'false')
  canvas.requestPointerLock()?.catch(() => {
    $('#play').textContent = '再度クリックして歩く'
  })
}
$('#play').textContent = '歩行を開始'
$('#play').onclick = start
canvas.onclick = start
document.addEventListener('pointerlockchange', () => {
  walking = document.pointerLockElement === canvas
  document.body.classList.toggle('walking', walking)
  keys.clear()
  if (walking) {
    if ([1, 2].includes(+$('#view').value)) {
      $('#view').value = 0
      view()
    }
    const p = camera.position
    p.y = height(p.x, p.z) + data.settings.eye
    velocity = 0
  } else $('#play').textContent = '歩行を再開'
})
document.addEventListener('mousemove', (e) => {
  if (!walking) return
  camera.rotation.y -= e.movementX * 0.002
  camera.rotation.x = T.MathUtils.clamp(camera.rotation.x - e.movementY * 0.002, -1.52, 1.52)
})
window.onkeydown = (e) => {
  if (walking) keys.add(e.code)
}
window.onkeyup = (e) => keys.delete(e.code)
window.onblur = () => keys.clear()
$('#toggle').onclick = $('#close').onclick = () => {
  $('aside').hidden = !$('aside').hidden
  $('#toggle').setAttribute('aria-expanded', String(!$('aside').hidden))
}
const fields = [
  [
    'settings',
    '視点と光源',
    [
      ['speed', '歩行速度 m/s', 0.5, 4, 0.05],
      ['eye', '目線 m', 0.6, 2.4, 0.01],
      ['hour', '時刻', 6, 18, 0.25],
      ['sun', '日射', 0, 5, 0.1],
      ['shadow', '影解像度', [0, 512, 1024, 2048, 4096]],
      ['normal', '凹凸', 0, 2, 0.05],
      ['rough', '粗さ', 0.1, 1, 0.01],
    ],
  ],
  [
    'curb',
    '歩車道境界',
    [
      ['height', '縁石高 m', 0.04, 0.25, 0.005],
      ['walk', '歩道高 m', 0.04, 0.25, 0.005],
    ],
  ],
  [
    'drain',
    '排水設備',
    [
      ['type', '種類', ['格子状', '並列スリット', '細目', '横断側溝', '集水桝', 'コンクリート蓋']],
      ['interval', '設置間隔 m', 6, 60, 1],
      ['width', '幅 m', 0.2, 0.8, 0.01],
      ['length', '長さ m', 0.3, 1.3, 0.01],
      ['gap', '格子間隔 m', 0.02, 0.09, 0.005],
      ['angle', '回転 °', 0, 180, 1],
    ],
  ],
  [
    'signals',
    '信号の仮周期（秒）',
    [
      ['green', '青', 5, 80, 1],
      ['blink', '歩行者点滅', 2, 12, 1],
      ['amber', '黄', 2, 6, 1],
      ['arrow', '右折', 3, 20, 1],
      ['clear', '全赤', 1, 6, 1],
    ],
  ],
  [
    'settings',
    '描画',
    [
      ['fps', 'FPS 表示'],
      ['collision', '建物の当たり判定'],
      ['wire', 'ワイヤーフレーム'],
    ],
  ],
]
const controls = []
for (const [group, title, items] of fields) {
  const header = document.createElement('h3')
  header.textContent = title
  $('form').append(header)
  for (const [key, name, min, max, step] of items) {
    const select = Array.isArray(min),
      check = min === undefined
    const label = document.createElement('label'),
      value = document.createElement('span')
    const input = document.createElement(select ? 'select' : 'input')
    if (select) min.forEach((v, i) => input.add(new Option(v, typeof v === 'number' ? v : i)))
    else if (check) input.type = 'checkbox'
    else Object.assign(input, { type: 'range', min, max, step })
    label.append(name, value, input)
    $('form').append(label)
    const sync = () => {
      const v = data[group][key]
      if (check) input.checked = v
      else input.value = v
      if (!select && !check) value.textContent = v
    }
    controls.push({
      group,
      key,
      sync,
      valid: (v) =>
        check
          ? typeof v === 'boolean'
          : Number.isFinite(v) &&
            (select ? [...input.options].some((o) => +o.value === v) : v >= min && v <= max),
    })
    input.oninput = () => {
      data[group][key] = check ? input.checked : +input.value
      sync()
      update(group)
    }
    sync()
  }
}
function restore(values) {
  if (!controls.every((c) => c.valid(values[c.group]?.[c.key])))
    throw Error('設定の形式または値を確認してください。')
  for (const { group, key, sync } of controls) {
    data[group][key] = values[group][key]
    sync()
  }
  update()
  $('[role=alert]').textContent = ''
}
$('#reset').onclick = () => restore(initial)
$('#save').onclick = () => {
  const link = document.createElement('a'),
    values = {}
  for (const { group, key } of controls) (values[group] ??= {})[key] = data[group][key]
  link.href = URL.createObjectURL(new Blob([JSON.stringify(values, null, 2)], { type: 'application/json' }))
  link.download = 'motomachi.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1500)
}
const file = $('input[type=file]')
$('#load').onclick = () => file.click()
file.onchange = async () => {
  try {
    restore(JSON.parse(await file.files[0].text()))
  } catch {
    $('[role=alert]').textContent = 'JSON の形式または設定値を確認してください。'
  }
  file.value = ''
}
let previous = 0,
  frames = 0,
  stamp = 0
renderer.setAnimationLoop((time) => {
  const dt = Math.min(0.08, (time - previous) / 1000)
  previous = time
  if (walking) {
    scene.fog.density = 0.0049
    step(dt)
  }
  sky.position.copy(camera.position)
  signals(lamps, data.signals, time / 1000)
  renderer.render(scene, camera)
  frames++
  if (time - stamp > 600) {
    $('output').textContent = data.settings.fps ? Math.round((1000 * frames) / (time - stamp)) + ' FPS' : ''
    frames = 0
    stamp = time
  }
})
