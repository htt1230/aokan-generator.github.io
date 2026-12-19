import * as T from '../three.module.min.js'
import { build } from './model.js'
import { materials } from './materials.js'
import { point } from '../surface.js'
import { panel } from './panel.js'

const $ = (selector) => document.querySelector(selector)
const data = await (await fetch('./junction.json')).json()
const scene = new T.Scene()
const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
const canvas = renderer.domElement
const host = $('main')
host.append(canvas)
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.shadowMap.type = T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate = false
scene.background = new T.Color(0x383f48)
const sun = new T.DirectionalLight(0xfff4df, 2.28)
sun.castShadow = true
Object.assign(sun.shadow.camera, { left: -26, right: 26, bottom: -26, top: 26, near: 1, far: 135 })
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.normalBias = 0.003
sun.shadow.bias = -0.000025
scene.add(sun, new T.HemisphereLight(0xe3efff, 0xafbed2, 1.88))
// Studio reflection for the galvanized frame and bearing bars.
const palette = new Uint8Array([
  45, 47, 52, 255, 62, 66, 71, 255, 58, 61, 67, 255, 43, 43, 49, 255, 114, 124, 137, 255, 94, 104, 121, 255,
  133, 141, 149, 255, 91, 103, 115, 255, 188, 206, 219, 255, 229, 238, 249, 255, 190, 204, 223, 255, 162,
  171, 182, 255, 251, 251, 253, 255, 234, 241, 248, 255, 215, 223, 235, 255, 226, 239, 246, 255,
])
const pixels = new Uint8Array(256 * 128 * 4)
for (let i = 0; i < 256 * 128; i++) {
  const index = (Math.floor(i / 8192) * 4 + Math.floor((i % 256) / 64)) * 4
  pixels.set(palette.subarray(index, index + 4), i * 4)
}
const env = new T.DataTexture(pixels, 256, 128)
env.mapping = T.EquirectangularReflectionMapping
env.needsUpdate = true
scene.environment = env
scene.environmentIntensity = 0.45

const plane = new T.Mesh(new T.PlaneGeometry(3000, 3000), new T.MeshBasicMaterial({ color: 0x333a44 }))
plane.rotation.x = -Math.PI / 2
plane.position.y = -0.44
plane.material.onBeforeCompile = (s) => {
  s.uniforms.grid = { value: data.display.grid ? 1 : 0 }
  plane.userData.shader = s
  s.fragmentShader =
    'uniform float grid;\n' +
    s.fragmentShader.replace(
      '#include <color_fragment>',
      `
 vec2 coords=(vMapUv-.5)*3000.;
 vec2 deriv=fwidth(coords);
 vec2 fine=abs(fract(coords+.5)-.5)/max(deriv,vec2(.001));
 vec2 thick=abs(fract(coords/5.+.5)-.5)*5./max(deriv,vec2(.001));
 float minor=1.-min(min(fine.x,fine.y),1.);
 float major=1.-min(min(thick.x,thick.y),1.);
 float radius=length(coords);
 diffuseColor.rgb*=.74+.31*exp(-radius/44.);
 diffuseColor.rgb+=vec3(.019,.024,.028)*(minor+1.1*major)*grid*(1.-smoothstep(24.,106.,radius));
 `,
    )
}
// A neutral map supplies plane UV coordinates for the derivative-based grid.
plane.material.map = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
plane.material.map.needsUpdate = true
const contact = new T.Mesh(plane.geometry, new T.ShadowMaterial({ opacity: 0.36 }))
contact.rotation.copy(plane.rotation)
contact.position.y = -0.4398
contact.receiveShadow = true
scene.add(plane, contact)
const mats = materials(data)
let model,
  dirty = true,
  regenerate = true,
  settingsDirty = true
function apply() {
  const display = data.display
  if (regenerate) {
    const updated = build(data, mats)
    if (model) {
      scene.remove(model)
      model.children.forEach((o) => o.geometry.dispose())
    }
    model = updated
    scene.add(model)
    regenerate = false
  }
  for (const mat of Object.values(mats)) mat.wireframe = display.wire
  for (const mat of [mats.walk, mats.road]) {
    mat.normalScale.setScalar(display.normal)
    mat.roughness = display.roughness
    for (const key of ['map', 'normalMap', 'roughnessMap', 'aoMap'])
      mat[key].repeat.setScalar(1.55 / display.scale)
  }
  const angle = (display.azimuth * Math.PI) / 180
  sun.position.set(50 * Math.sin(angle), 39, -50 * Math.cos(angle))
  renderer.shadowMap.enabled = display.shadow
  renderer.shadowMap.needsUpdate = true
  contact.visible = display.shadow
  if (plane.userData.shader) plane.userData.shader.uniforms.grid.value = +display.grid
}
let drainIndex = 0
panel(data, (group, key) => {
  regenerate ||= group !== 'display'
  settingsDirty = dirty = true
  if (group === 'all') drainIndex = 0
  if (group === 'drains' && typeof key === 'number') drainIndex = key
  if (selected === 4 && (group === 'drains' || group === 'all')) select(4)
})
const perspective = new T.PerspectiveCamera(43, 1, 0.012, 1200)
const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 1200)
let camera = perspective,
  walking = false
const target = new T.Vector3(),
  ray = new T.Raycaster(),
  mouse = new T.Vector2()
const views = [
  [0, 0.04, 0, 39, 37, 49],
  [0, 0, 0, 0, 90, 50],
  [4.28, 0.02, 21.1, 0, 0, 1.55],
  [-4.8, 0.1, -13.7, 136, 13, 3.7],
  [-15.45, 0, -4.33, 32, 45, 1.73],
]
let yaw, pitch, radius, aspect, selected
const buttons = [...document.querySelectorAll('nav button')]
const radians = Math.PI / 180
function resize() {
  const w = host.clientWidth,
    h = host.clientHeight
  aspect = w / h
  renderer.setSize(w, h)
  perspective.aspect = aspect
  perspective.updateProjectionMatrix()
  if (!walking && selected >= 0) select(selected)
  else if (!walking && selected === -1) orbit()
  dirty = true
}
function orbit() {
  const c = Math.cos(pitch)
  camera.clearViewOffset()
  const size = radius / 2
  camera.position
    .set(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c)
    .multiplyScalar(camera === ortho ? 70 : radius)
    .add(target)
  camera.up.set(0, 1, 0)
  if (pitch >= Math.PI / 2 - 0.00001) camera.up.set(-Math.sin(yaw), 0, -Math.cos(yaw))
  camera.lookAt(target)
  const shift =
    camera === ortho ? (pitch > 1.55 ? 0.055 : 0) : 0.151 * Math.min(1, radius / 48) * Math.sin(pitch * 2)
  const w = host.clientWidth,
    h = host.clientHeight
  if (camera === ortho) {
    Object.assign(ortho, { left: -size * aspect, right: size * aspect, top: size, bottom: -size })
    camera.updateProjectionMatrix()
  }
  camera.setViewOffset(w, h, 0, h * shift, w, h)
  dirty = true
}
function mark(n) {
  selected = n
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === n))
}
function select(n) {
  const [x, y, z, az, el, dist] = views[n]
  target.set(x, y, z)
  yaw = az * radians
  pitch = el * radians
  radius = dist / Math.min(1, aspect)
  if (n === 4) {
    const drains = data.drains
    const [i, s, d] = drains.points[drainIndex]
    const u = data.arms[i].edges[s > 0 ? 1 : 0] - s * (drains.offset + drains.width / 2)
    const [px, pz] = point(i, u, d)
    target.set(px, 0.01, pz)
    yaw = (-i * 90 - s * 90 + 32) * radians
    radius = Math.max(radius, drains.length * 2.45)
  }
  camera = n === 1 || n === 2 ? ortho : perspective
  camera.fov = 43
  mark(n)
  orbit()
}
function hit(x, y) {
  const rect = canvas.getBoundingClientRect()
  mouse.set(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2)
  ray.setFromCamera(mouse, camera)
  return ray.intersectObject(model)[0]?.point
}
function floor(x, z) {
  ray.ray.origin.set(x, 2, z)
  ray.ray.direction.set(0, -1, 0)
  const result = ray.intersectObject(model)[0]
  if (!result) return -0.28
  // Shoes bridge the spaces between steel bars.
  return Math.max(0, result.point.y)
}
let drag = null
canvas.onpointerdown = (e) => {
  if (walking || e.button > 1) return
  e.preventDefault()
  canvas.setPointerCapture(e.pointerId)
  drag = { x: e.clientX, y: e.clientY }
}
canvas.onpointerup = canvas.onpointercancel = () => (drag = null)
canvas.onpointermove = (e) => {
  if (!drag || walking) return
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y
  drag = { x: e.clientX, y: e.clientY }
  mark(-1)
  if (e.shiftKey) {
    const scale =
      (camera === ortho ? radius : radius * 2 * Math.tan((43 * radians) / 2)) / host.clientHeight
    const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
    const up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
    target.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale)
  } else {
    if (camera === ortho) {
      camera = perspective
      radius /= 2 * Math.tan((43 * radians) / 2)
    }
    yaw -= dx * 0.007
    pitch = T.MathUtils.clamp(pitch + dy * 0.007, -0.15, Math.PI / 2)
  }
  orbit()
}
canvas.ondblclick = (e) => {
  if (walking) return
  const p = hit(e.clientX, e.clientY)
  if (!p) return
  target.copy(p)
  radius = Math.min(radius, 5)
  mark(-1)
  orbit()
}
canvas.onwheel = (e) => {
  e.preventDefault()
  if (walking) return
  const p = hit(e.clientX, e.clientY)
  const next = T.MathUtils.clamp(radius * Math.exp(Math.sign(e.deltaY) * 0.133), 0.12, 140)
  if (p && next < radius) target.lerp(p, 1 - next / radius)
  radius = next
  mark(-1)
  orbit()
}
const keys = new Set()
let fall = 0
function start() {
  if (walking) return
  if (!$('aside').hidden) $('#close').click()
  canvas.requestPointerLock()?.catch(() => {
    $('#walk').textContent = '再試行'
  })
}
$('#walk').onclick = start
$('#orbit').onclick = () => (walking ? document.exitPointerLock() : select(0))
document.addEventListener('pointerlockchange', () => {
  walking = document.pointerLockElement === canvas
  $('#walk').setAttribute('aria-pressed', walking)
  $('#orbit').setAttribute('aria-pressed', !walking)
  document.body.classList.toggle('walking', walking)
  keys.clear()
  drag = null
  if (walking) {
    const spawn = selected >= 0 && selected < 3 ? new T.Vector3(-5.45, 0, -11.35) : target.clone()
    camera = perspective
    camera.clearViewOffset()
    camera.up.set(0, 1, 0)
    camera.fov = 70
    camera.updateProjectionMatrix()
    camera.position.set(spawn.x, floor(spawn.x, spawn.z) + 1.65, spawn.z)
    camera.rotation.order = 'YXZ'
    camera.lookAt(0, 0.3, 0)
    fall = 0
  } else {
    const forward = camera.getWorldDirection(new T.Vector3())
    target.copy(camera.position).addScaledVector(forward, 3)
    yaw = Math.atan2(-forward.x, -forward.z)
    pitch = Math.asin(-forward.y)
    radius = 3
    camera.fov = 43
    camera.updateProjectionMatrix()
    mark(-1)
    orbit()
  }
})
document.addEventListener('mousemove', (e) => {
  if (!walking) return
  camera.rotation.y -= e.movementX * 0.0021
  camera.rotation.x = T.MathUtils.clamp(camera.rotation.x - e.movementY * 0.0021, -1.55, 1.55)
})
window.onkeydown = (e) => {
  if (walking) keys.add(e.code)
}
window.onkeyup = (e) => keys.delete(e.code)
window.onblur = () => keys.clear()
function walk(dt) {
  const v = new T.Vector3(+keys.has('KeyD') - keys.has('KeyA'), 0, +keys.has('KeyS') - keys.has('KeyW'))
  v.normalize().applyAxisAngle(T.Object3D.DEFAULT_UP, camera.rotation.y)
  const p = camera.position
  p.addScaledVector(v, dt * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3.85 : 1.52))
  p.x = T.MathUtils.clamp(p.x, -27, 27)
  p.z = T.MathUtils.clamp(p.z, -27, 27)
  fall += 9.81 * dt
  const min = floor(p.x, p.z) + 1.65
  p.y -= fall * dt
  if (p.y <= min) {
    p.y = min
    fall = 0
  }
}
function axes() {
  const ctx = $('#axis').getContext('2d')
  ctx.clearRect(0, 0, 224, 224)
  const q = camera.quaternion.clone().invert()
  const axes = [
    ['X', 0, '#ff8087'],
    ['Y', 1, '#8bdc97'],
    ['Z', 2, '#7cb4ff'],
  ]
  const ends = axes.flatMap(([label, index, color]) =>
    [-1, 1].map((sign) => {
      const p = new T.Vector3().setComponent(index, sign).applyQuaternion(q)
      return { x: 112 + p.x * 78, y: 112 - p.y * 78, z: p.z, color, label: sign > 0 ? label : '' }
    }),
  )
  for (const { x, y, color, label } of ends.sort((a, b) => a.z - b.z)) {
    ctx.strokeStyle = ctx.fillStyle = color
    ctx.globalAlpha = label ? 1 : 0.42
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(112, 112)
    ctx.lineTo(x, y)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x, y, label ? 18 : 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#15202b'
    ctx.font = 'bold 23px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(label, x, y + 8)
  }
}
window.addEventListener('resize', resize)
buttons.forEach((b, i) => (b.onclick = () => select(i)))
resize()
select(0)
let previous = 0
renderer.setAnimationLoop((time) => {
  const dt = Math.min(0.066, (time - previous) / 1000)
  previous = time
  if (!dirty && !walking) return
  if (settingsDirty) {
    apply()
    settingsDirty = false
  }
  if (walking) walk(dt)
  renderer.render(scene, camera)
  if (!walking) axes()
  dirty = false
  $('#loading').hidden = true
})
