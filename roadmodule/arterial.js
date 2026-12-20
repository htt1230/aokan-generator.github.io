import * as T from './three.module.min.js'
import { clamp, mix } from './surface.js'
import { projectNorth } from './north-extension.js'

const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t))

// Survey coordinates use photo pixels. The fixture ties the first section to
// the existing mesh and subsequently uses the surveyed sections and openings.
export function buildArterial(group, survey, project, join, mats, curb, Layer, sidewalk, wall) {
  const rows = survey.sections
  const first = rows[0][0], last = rows.at(-1)[0]
  const centers = rows.map(([,north,south]) => (north+south)/2)
  const slopes = centers.slice(1).map((y,i)=>(y-centers[i])/(rows[i+1][0]-rows[i][0]))
  const tangents = centers.map((_,i) => {
    const a=slopes[i-1] ?? slopes[i], b=slopes[i] ?? slopes[i-1]
    return a*b>0 ? 2*a*b/(a+b) : 0
  })
  const station = (x) => {
    const next = rows.findIndex((row, i) => i > 0 && row[0] >= x)
    const i = next < 0 ? rows.length-1 : next
    const a = rows[i-1], b = rows[i]
    const length = b[0]-a[0]
    const t = clamp((x-a[0])/length)
    const delta = t*(1-t)*length*((1-t)*(tangents[i-1]-slopes[i-1])+t*(slopes[i-1]-tangents[i]))
    return blend(a.slice(1),b.slice(1),t).map(y=>y+delta)
  }
  const useLayers = () => Object.fromEntries(
    ['road','line','walk','concrete','slab','joint'].map(name => [name,new Layer()]),
  )
  function mount(layers) {
    for (const [name, layer] of Object.entries(layers)) {
      if (!layer.positions.length) continue
      const mesh = layer.mesh(name,mats[name])
      mesh.name = 'arterial-' + name
      group.add(mesh)
    }
  }
  function edges(x) {
    const weight = 1 - T.MathUtils.smoothstep(x, first, first + 30)
    return station(x).map((y,i) => {
      const vertex = project([x,y])
      return vertex.map((v,j) => v + (join[i][j]-project([first,rows[0][i+1]])[j])*weight)
    })
  }
  const onGround = ([x,z], height = 0) => [x,height,z]
  function polygon(layer, points, height = 0) {
    const vertices = points.map(p => new T.Vector2(...p))
    for (const face of T.ShapeUtils.triangulateShape(vertices, []))
      layer.triangle(...face.map(i => onGround(points[i],height)))
  }
  function addWall(layer,a,b) {
    wall(layer,onGround(a),onGround(b))
  }
  const cuts = [...new Set([
    ...rows.map(r => r[0]), ...survey.branches.flatMap(b => b.opening), first + 30,
    ...Array.from({length: Math.ceil((last-first)/8)-1},(_,i) => first+(i+1)*8),
    ...Array.from({length: Math.ceil((last-first)/90)-1},(_,i) => first+(i+1)*90),
  ])].sort((a,b)=>a-b)
  const indices = cuts.slice(1).map((b,i) => [cuts[i],b])
  let layers = useLayers()
  let chunkFrom = first
  for (const [a,b] of indices) {
    if (a - chunkFrom >= 88) {
      mount(layers)
      layers = useLayers()
      chunkFrom = a
    }
    const A = edges(a), B = edges(b)
    layers.road.quad(onGround(A[0]),onGround(B[0]),onGround(B[1]),onGround(A[1]))
    for (const side of [0,1]) {
      const branches = survey.branches.filter(item => item.side === side)
      if (branches.some(({opening:[begin,end]}) => a >= begin && b <= end)) continue
      const hasWalk = (row) => Math.hypot(row[side][0]-row[side+2][0],row[side][1]-row[side+2][1]) >= curb.width + 0.25
      if (!hasWalk(A) || !hasWalk(B)) {
        addWall(layers.slab,A[side],B[side])
        continue
      }
      const transition = (d) => Math.min(...branches.flatMap(({opening})=>opening.map(x=>Math.abs(x-d)*survey.metresPerPixel)))
      sidewalk(t => ({
        inner: blend(A[side],B[side],t),
        outer: blend(A[side+2],B[side+2],t),
        amount: clamp(1-transition(mix(a,b,t))/curb.transition),
        low: curb.low,
      }), layers, curb, side, null, [], a, {simple:true,endCap:b===last,endRamp:true})
    }
  }
  addWall(layers.slab,...edges(last).slice(0,2))
  for (const {side,opening:[a,b],cut} of survey.branches) {
    const mouth = cuts.filter(x=>x>=a && x<=b).map(x=>edges(x)[side])
    const aCut = project(cut[0]), bCut = project(cut[1])
    const corners = [mouth[0],mouth.at(-1)].map((p,i) => {
      const q = i ? bCut : aCut
      const control = [p[0]+(i?-1:1)*Math.min(3,Math.abs(q[0]-p[0])/2),p[1]]
      return [0.2,0.4,0.6,0.8,1].map(t=>blend(blend(p,control,t),blend(control,q,t),t))
    })
    const outside = [...corners[1],...corners[0].reverse()]
    polygon(layers.road,[...mouth,...outside])
    const rim = [mouth.at(-1),...outside,mouth[0]]
    rim.slice(1).forEach((p,i)=>addWall(layers.slab,rim[i],p))
  }
  for (const {quad,count,along} of survey.crossings) {
    const [a,b,c,d] = along === 'x' ? quad : [quad[0],quad[3],quad[2],quad[1]]
    for (let i=0;i<count;i++) {
      const lo=i/count, hi=(i+0.58)/count
      polygon(layers.line,[blend(a,b,lo),blend(a,b,hi),blend(d,c,hi),blend(d,c,lo)].map(project),0.001)
    }
  }
  // The observed divided arterial starts at the existing median cut. Keep the
  // median clear of the intermediate crossing and the terminal junction.
  for (const [a,b] of survey.medians ?? [[first,327],[378,1068]]) {
    const center = (x) => {
      const [north,south] = edges(x)
      return blend(north,south,0.5)
    }
    const ends = [a,...cuts.filter(x=>x>a && x<b),b]
    function median(x,side) {
      const c = center(x)
      const width = 0.7 * Math.min(a===first?1:clamp((x-a)/9),clamp((b-x)/9))
      if(x === first) return [survey.westward ? -22.8 : 23.8,-313.05+side*0.7]
      return [c[0],c[1]+width*side]
    }
    ends.slice(1).forEach((x,i)=>{
      const y=ends[i]
      const points=[median(y,-1),median(x,-1),median(x,1),median(y,1)]
      layers.concrete.quad(...points.map(p=>onGround(p,0.14)))
      for(const [p,q] of [[points[0],points[1]],[points[3],points[2]]])
        layers.concrete.quad(onGround(p),onGround(q),onGround(q,0.14),onGround(p,0.14))
    })
  }
  // Lane separators: split at the mapped pedestrian and intersection openings.
  const gaps = survey.lineGaps ?? [[329,377],[707,756],[1069,1163]]
  for (let x=first+10;x<last-2;x+=10/survey.metresPerPixel) {
    const end = Math.min(last,x+5/survey.metresPerPixel)
    if(gaps.some(([a,b])=>x<b && end>a))continue
    for(const fraction of [0.25,0.75]) {
      const point=(s,n)=>{const e=edges(s);const [p,z]=blend(e[0],e[1],fraction);return [p,0.001,z+n]}
      layers.line.quad(point(x,-0.075),point(end,-0.075),point(end,0.075),point(x,0.075))
    }
  }
  mount(layers)
}

export function addEastArterial(group, data, mats, Layer, sidewalk, wall) {
  const existing = data.northExtension
  const survey = data.eastArterial
  const offset = (survey.tileOrigin[1] - existing.tile[1]) * 256
  const project = ([x,y]) => projectNorth(existing,[x+offset,y])
  const north = projectNorth(existing,existing.terminalOutline[5])
  const south = projectNorth(existing,existing.terminalOutline[6])
  const join = [north,south,[north[0],-324.5],projectNorth(existing,[410,153])]
  buildArterial(group,survey,project,join,mats,data.curb,Layer,sidewalk,wall)
}

export function addWestArterial(group, data, mats, Layer, sidewalk, wall) {
  const existing = data.northExtension
  const survey = data.westArterial
  const [,tileX,tileY] = survey.tileOrigin
  const project = ([x,y]) => projectNorth(existing,[(2*tileX-existing.tile[1])*256-2*x,(2*tileY-existing.tile[2])*256+2*y])
  const north = projectNorth(existing,existing.terminalOutline[4])
  const south = projectNorth(existing,existing.terminalOutline[3])
  const join = [north,south,[north[0],-324.5],projectNorth(existing,[303,140])]
  buildArterial(group,survey,project,join,mats,data.curb,Layer,sidewalk,wall)
}
