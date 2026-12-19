import * as T from '../three.module.min.js'
import { pavement } from '../surface.js'

function pattern(size, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  let seed = 5961
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  paint(ctx, random)
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  map.colorSpace = T.SRGBColorSpace
  return map
}

function agedSurface() {
  return pattern(2048, (ctx, r) => {
    ctx.fillStyle = '#f9f8f6'
    ctx.fillRect(0, 0, 2048, 2048)
    for (let i = 0; i < 3800; i++) {
      const x = r() * 2048,
        y = r() * 2048,
        s = 5 + r() * 78
      const grad = ctx.createRadialGradient(x, y, 0, x, y, s)
      grad.addColorStop(0, '#38251408')
      grad.addColorStop(1, '#38251400')
      ctx.fillStyle = grad
      ctx.fillRect(x - s, y - s, s * 2, s * 2)
    }
    for (let i = 0; i < 105; i++) {
      let x = r() * 2048,
        y = r() * 2048,
        angle = r() * 6.28
      ctx.beginPath()
      ctx.moveTo(x, y)
      for (let j = 0; j < 10 + r() * 26; j++) {
        angle += 0.85 * (r() - 0.5)
        x += 5 * Math.cos(angle)
        y += 5 * Math.sin(angle)
        ctx.lineTo(x, y)
      }
      ctx.lineWidth = 0.3 + r() * 0.85
      ctx.strokeStyle = '#1a171377'
      ctx.stroke()
    }
  })
}

function patchMask(data) {
  const mask = pattern(2048, (ctx, r) => {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 2048, 2048)
    ctx.translate(1024, 1024)
    ctx.scale(42.667, -42.667)
    ctx.strokeStyle = '#999999'
    ctx.lineWidth = 0.033
    ctx.beginPath()
    for (const z of [-4.75, 4.42]) {
      ctx.moveTo(-7.3, z)
      for (let x = -7.3; x < 7.3; x += 0.17) ctx.lineTo(x, z + r() * 0.035)
    }
    ctx.stroke()
    for (const [x, z, w, h] of data.repairs) {
      ctx.fillStyle = '#949494'
      ctx.beginPath()
      const corners = [
        [x - w / 2, z - h / 2],
        [x + w / 2, z - h / 2],
        [x + w / 2, z + h / 2],
        [x - w / 2, z + h / 2],
      ]
      for (let j = 0; j < 4; j++) {
        const a = corners[j],
          b = corners[(j + 1) % 4]
        for (let s = 0; s < 1; s += 0.04)
          ctx.lineTo(
            a[0] + s * (b[0] - a[0]) + (r() - 0.5) * 0.07,
            a[1] + s * (b[1] - a[1]) + (r() - 0.5) * 0.075,
          )
      }
      ctx.closePath()
      ctx.fill()
    }
    for (const [x, z, radius] of data.covers) {
      ctx.fillStyle = '#777777'
      ctx.strokeStyle = '#333333'
      ctx.lineWidth = 0.033
      ctx.beginPath()
      ctx.arc(x, z, radius, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x, z, radius * 0.8, 0, Math.PI * 2)
      ctx.stroke()
      for (let n = 0; n < 8; n++) {
        ctx.beginPath()
        ctx.arc(
          x + Math.cos(n * 0.785) * radius * 0.55,
          z + Math.sin(n * 0.785) * radius * 0.55,
          0.02,
          0,
          Math.PI * 2,
        )
        ctx.stroke()
      }
    }
  })
  mask.colorSpace = T.NoColorSpace
  return mask
}

export function materials(data) {
  const road = pavement(104, 815),
    walk = pavement(131, 609),
    concrete = pavement(173, 941)
  const age = agedSurface(),
    patches = patchMask(data)
  for (const mat of [road, walk]) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.ageMap = { value: age }
      shader.fragmentShader =
        'uniform sampler2D ageMap;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          '#include <map_fragment>\n diffuseColor.rgb*=texture2D(ageMap,vMapUv*0.14).rgb;',
        )
    }
  }
  concrete.normalScale.setScalar(0.34)
  concrete.roughness = 0.86
  concrete.color.set(0xfff7e8)
  const paint = pattern(1024, (c, r) => {
    c.fillStyle = '#f2f1e6'
    c.fillRect(0, 0, 1024, 1024)
    for (let i = 0; i < 78000; i++) {
      const x = r() * 1024,
        y = r() * 1024
      c.fillStyle = i % 4 ? '#797b7466' : '#393734bf'
      c.fillRect(x, y, r() * 4, r() * 5)
    }
    for (let i = 0; i < 190; i++) {
      const x = r() * 1024,
        y = r() * 1024,
        s = 2 + r() * 17
      c.fillStyle = '#585750c9'
      for (let k = 0; k < 95; k++) c.fillRect(x + r() * s, y + r() * s * 1.7, r() * 4, r() * 4)
    }
  })
  const standard = (color, roughness = 1, metalness = 0) =>
    new T.MeshStandardMaterial({ color, side: T.DoubleSide, roughness, metalness })
  const line = standard(0xfbfaf0, 0.85)
  line.map = paint
  line.normalMap = road.normalMap
  line.normalScale.setScalar(0.28)
  line.polygonOffset = true
  line.polygonOffsetFactor = -1
  line.polygonOffsetUnits = -2
  for (const mat of [road, line]) {
    const existing = mat.onBeforeCompile
    const code =
      mat === road
        ? 'diffuseColor.rgb*=mask;'
        : `
 if(mask<.79)discard;
 float loss=smoothstep(0.07,0.21,abs(worldXZ.y));
 if(abs(worldXZ.x)>11.1 && loss<1.0){
 float fade=texture2D(map,vMapUv*0.67).r;
 if(fade<.68)discard;
 diffuseColor.rgb*=.52+.32*loss;
 }`
    mat.customProgramCacheKey = () => (mat === road ? 'roadPatch' : 'paintPatch')
    mat.onBeforeCompile = (shader) => {
      existing.call(mat, shader)
      shader.uniforms.patchMap = { value: patches }
      shader.vertexShader =
        'varying vec2 worldXZ;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n worldXZ=position.xz;',
        )
      shader.fragmentShader =
        'varying vec2 worldXZ; uniform sampler2D patchMap;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n float mask=texture2D(patchMap,worldXZ/48.+.5).r;' + code,
        )
    }
  }
  const zinc = standard(0xc0c5c6, 0.49, 0.74)
  zinc.vertexColors = true
  zinc.roughnessMap = walk.roughnessMap
  zinc.normalMap = walk.normalMap
  zinc.normalScale.setScalar(0.16)
  const slab = standard(0x9a9b9b)
  slab.map = walk.map
  const joint = standard(0x494641)
  return {
    road,
    walk,
    concrete,
    line,
    zinc,
    slab,
    joint,
    void: standard(0x111416),
    rust: standard(0x625b50, 0.76, 0.35),
  }
}
