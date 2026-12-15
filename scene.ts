import { midfield } from './campus'
import { createLife } from './life'
import { world } from './motion'
import { pop } from './details'
import { bounds, framing, type Extent } from './framing'
import {
  decoration,
  animateDetails,
  docks,
  terrain,
  rebuildTerrain,
} from './terrain'
import {
  addSea,
  alignReflection,
  seaLight,
  sunsetLight,
  updateSea,
  updateShore,
  water,
} from './sea'
import * as T from 'three'
import { lot, Model } from './models'
import {
  streets,
  roadEnds,
  nearestEnd,
  houseSpot,
  type Street,
} from './neighborhood'
import {
  levelLimits,
  buildingSite,
  withTreeBanks,
  type City,
  key,
  crossing,
  canalLink,
  type Kind,
  type Point,
  brushRadius,
} from './city'

export const renderer = new T.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true,
})
const canvas = renderer.domElement
document.body.prepend(canvas)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate = false
const scene = new T.Scene(),
  cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
const sun = new T.DirectionalLight(0xffebcc, 2.1),
  sky = new T.HemisphereLight(0xfffaff, 0xffdddf, 1.77)
sun.position.set(-6, 10, 5)
sun.castShadow = true
Object.assign(sun.shadow.camera, {
  left: -10,
  right: 10,
  top: 10,
  bottom: -10,
  near: -15,
  far: 63,
})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.bias = -0.00018
sun.shadow.normalBias = 0.009
scene.add(sun, sky)
const mat = new T.MeshStandardMaterial({
  vertexColors: true,
  side: T.DoubleSide,
})
addSea(scene)
scene.add(terrain, decoration)
const lots = new Map<string, T.Mesh>()
const life = createLife(scene, mat)
const ring = new T.Mesh(
  new T.RingGeometry(0.69, 0.728, 4).rotateZ(Math.PI / 4).rotateX(-Math.PI / 2),
  new T.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.97,
    depthTest: false,
  }),
)
ring.layers.set(1)
cam.layers.enable(1)
ring.renderOrder = 5
scene.add(ring)
ring.visible = false
const circle = new T.Mesh(
  new T.RingGeometry(0.92, 1, 64).rotateX(-Math.PI / 2),
  ring.material,
)
circle.layers.set(1)
circle.renderOrder = 5
circle.visible = false
scene.add(circle)
const footprint = Array.from({ length: 8 }, () => {
  const part = ring.clone()
  scene.add(part)
  return part
})
const homeAngle = 0.59,
  homePitch = 0.515
let returning:
  | { start: number; angle: number; pitch: number; zoom: number }
  | undefined
let angle = homeAngle,
  pitch = homePitch,
  zoom = 1,
  span = 10
const target = new T.Vector3()
let extents: Extent[] = []
let fit = framing(extents, innerWidth, innerHeight)
let motion: { from: typeof fit; to: typeof fit; start: number } | undefined
function desired() {
  return framing(extents, innerWidth, innerHeight, angle, pitch)
}
export function frameCity(city: City, animate = true) {
  if (returning) finishHome()
  extents = bounds(city)
  const range = extents.reduce(
    (r, item) => Math.max(r, Math.hypot(item.x, item.z) + item.top + 1),
    10,
  )
  const shadow = sun.shadow.camera
  if (shadow.right !== range) {
    shadow.right = shadow.top = range
    shadow.left = shadow.bottom = -range
    shadow.updateProjectionMatrix()
    renderer.shadowMap.needsUpdate = true
  }
  const to = desired()
  motion = undefined
  if (animate && !reduced.matches) {
    if (
      Object.keys(to).every(
        (k) =>
          Math.abs(fit[k as keyof typeof fit] - to[k as keyof typeof fit]) <
          0.001,
      )
    )
      return
    motion = { from: { ...fit }, to, start: performance.now() + 110 }
  } else {
    fit = to
    camera()
  }
}
function advanceCamera(now: number) {
  if (returning) {
    const t = T.MathUtils.clamp((now - returning.start) / 540, 0, 1)
    if (t === 1) return finishHome()
    const ease = 1 - (1 - t) ** 3 * (1 + 3 * t)
    angle = T.MathUtils.lerp(returning.angle, homeAngle, ease)
    pitch = T.MathUtils.lerp(returning.pitch, homePitch, ease)
    zoom = T.MathUtils.lerp(returning.zoom, 1, ease)
    fit = desired()
    hide()
    camera()
    return
  }
  if (!motion || surfaces || now < motion.start) return
  const { from, to, start } = motion
  const t = Math.min(1, (now - start) / 430),
    smooth = t * t * (3 - 2 * t)
  for (const k of ['x', 'y', 'z', 'span'] as const)
    fit[k] = T.MathUtils.lerp(from[k], to[k], smooth)
  if (t === 1) motion = undefined
  hide()
  camera()
}
let viewChanged = true
function camera() {
  viewChanged = true
  const aspect = innerWidth / innerHeight
  span = fit.span / zoom
  cam.top = span / 2
  cam.bottom = -cam.top
  cam.right = (span * aspect) / 2
  cam.left = -cam.right
  target.set(fit.x, fit.y, fit.z)
  cam.position
    .setFromSphericalCoords(46, Math.PI / 2 - pitch, angle)
    .add(target)
  cam.lookAt(target)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  alignReflection(cam, target)
}
export function resize() {
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  renderer.setSize(innerWidth, innerHeight)
  if (returning) return finishHome()
  motion = undefined
  fit = desired()
  camera()
}
resize()
window.addEventListener('resize', resize)
export function rotate(dx: number, dy: number) {
  dismissLevel()
  returning = undefined
  angle -= dx * 0.007
  pitch = T.MathUtils.clamp(pitch + dy * 0.005, 0.24, 1.34)
  motion = undefined
  fit = desired()
  camera()
}
export function magnify(f: number) {
  returning = undefined
  zoom = T.MathUtils.clamp(zoom * f, 0.53, 2.6)
  camera()
}
export function home() {
  dismissLevel()
  motion = undefined
  if (
    reduced.matches ||
    (angle === homeAngle && pitch === homePitch && zoom === 1)
  )
    return finishHome()
  // Take the short way back even after multiple complete revolutions.
  const offset = angle - homeAngle
  returning = {
    start: performance.now(),
    angle: homeAngle + Math.atan2(Math.sin(offset), Math.cos(offset)),
    pitch,
    zoom,
  }
}
function finishHome() {
  returning = undefined
  angle = homeAngle
  pitch = homePitch
  zoom = 1
  motion = undefined
  fit = desired()
  camera()
}
let city: City = {}
let banks: City = {}
let paths = streets(city)
let ends = roadEnds(city, paths)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let previewingTerrain = false
export function draw(next: City, changed?: string, preview = false) {
  // The last preview can already be the exact draft being committed.
  const finishTerrain = previewingTerrain && !preview
  previewingTerrain = preview
  if (city === next && !finishTerrain) {
    hide()
    return
  }
  // Rebuild only edited lots and neighbors whose exposed edges changed.
  dismissLevel()
  const old = city
  city = next
  const ids = Object.keys({ ...old, ...city })
  const land = (tile: City[string]) =>
    tile?.[2]?.island
      ? tile
      : (tile?.[3]?.rows ?? Boolean(tile && tile[0] !== 'Bridge'))
  const previous = banks
  banks = withTreeBanks(city)
  const priorPaths = paths
  paths = streets(city)
  ends = roadEnds(city, paths)
  if (
    finishTerrain ||
    ids.some(
      (k) =>
        land(old[k]) !== land(city[k]) ||
        old[k]?.[0] !== city[k]?.[0] ||
        old[k]?.[3]?.site !== city[k]?.[3]?.site ||
        old[k]?.[3]?.link !== city[k]?.[3]?.link,
    )
  )
    updateShore(
      rebuildTerrain(
        banks,
        city,
        paths,
        preview,
        !reduced.matches &&
          (!!changed || finishTerrain || Object.keys(old).length > 0),
      ),
    )
  const growing = new Map<string, number>()
  const sameLot = (id: string) => {
    const site = old[id]?.[3]?.site
    return (
      site &&
      (site === next[id]?.[3]?.site ||
        (site.lane && site.lane === next[id]?.[3]?.site?.lane)) &&
      old[id][0] === next[id][0] &&
      old[id][1] === next[id][1]
    )
  }
  for (const [id, m] of lots) {
    const [x, z] = id.split(',').map(Number)
    const edges = [key(x + 1, z), key(x - 1, z), key(x, z + 1), key(x, z - 1)]
    const before = priorPaths.get(id),
      after = paths.get(id)
    if (
      old[id] === next[id] &&
      before?.length === after?.length &&
      !before?.some(({ end, via, deadEnd }, i) => {
        const next = after?.[i]
        return (
          end[0] !== next?.end[0] ||
          end[1] !== next.end[1] ||
          deadEnd !== next.deadEnd ||
          via?.[0] !== next.via?.[0] ||
          via?.[1] !== next.via?.[1]
        )
      }) &&
      (next[id][2]?.island || edges.every((k) => previous[k] === banks[k]))
    )
      continue
    // A new neighbor can extend the pavement on a still-growing lot.
    // Rebuild the mesh without snapping its roof to full height.
    if (m.userData.start !== undefined && sameLot(id))
      growing.set(id, m.userData.start)
    scene.remove(m)
    m.geometry.dispose()
    lots.delete(id)
  }
  for (const id of Object.keys(city)) {
    const [x, z] = id.split(',').map(Number)
    if (lots.has(id) || city[id][0] === 'Land') continue
    const m = lot(banks, x, z, paths.get(id)).mesh(mat)
    if (city[id][0] === 'Stadium') m.add(midfield(x, z))
    m.position.set(x, 0, z)
    m.updateMatrixWorld()
    m.name = id
    if (growing.has(id)) m.userData.start = growing.get(id)
    else if (
      changed &&
      !sameLot(id) &&
      (changed === id || !old[id] || old[id][0] === 'Land') &&
      !(old[id]?.[0] === 'Trees' && city[id][0] === 'Trees') &&
      !reduced.matches
    ) {
      m.userData.start = world.time
      const kind = city[id][0]
      if (levelLimits[kind] && old[id]?.[0] === kind) {
        // Grow from the previous roofline, with a small settling motion on wrap.
        const height = (level: number) =>
          kind === 'Tower' ? 2.7 + 0.4 * level : 0.35 + 0.46 * level
        m.userData.fromScale = Math.min(
          1.22,
          height(old[id][1]) / height(city[id][1]),
        )
      }
    }
    scene.add(m)
    lots.set(id, m)
  }
  // New streets only add to the map. Replan pedestrian and boat trips
  // once on release instead of doing it on the critical preview frame.
  if (!preview || !changed || !city[changed]?.[3]?.site)
    life.layout(city, lots, docks, paths)
  viewChanged = true
  renderer.shadowMap.needsUpdate = true
  hide()
}
// One short-lived label follows the roof through growth and automatic framing.
let level:
  | { mesh: T.Mesh; label: HTMLElement; anchor: T.Vector3; timer: number }
  | undefined
function dismissLevel() {
  if (!level) return
  clearTimeout(level.timer)
  level.label.classList.remove('visible')
  level = undefined
}
export function showLevel(id: string) {
  const mesh = lots.get(id)
  if (!mesh) return
  dismissLevel()
  const site = city[id][3]?.site ?? mesh.position
  mesh.geometry.computeBoundingBox()
  const anchor = new T.Vector3(site.x, mesh.geometry.boundingBox!.max.y, site.z)
  const label = document.getElementById('level')!
  label.textContent = 'Level ' + city[id][1]
  level = { mesh, label, anchor, timer: window.setTimeout(dismissLevel, 1350) }
  positionLevel()
  label.classList.add('visible')
}
function positionLevel() {
  if (!level) return
  const { mesh, label, anchor } = level
  const p = anchor.clone()
  p.y *= mesh.scale.y
  p.project(cam)
  const x = ((1 + p.x) * innerWidth) / 2
  const y = ((1 - p.y) * innerHeight) / 2
  const gap = (innerHeight / span) * 0.48 + 6
  const width = label.offsetWidth
  const left = x + gap + width < innerWidth - 8 ? x + gap : x - gap - width
  label.style.left =
    Math.round(T.MathUtils.clamp(left, 8, innerWidth - width - 8)) + 'px'
  label.style.top =
    Math.round(T.MathUtils.clamp(y - 12, 8, innerHeight - 32)) + 'px'
}
const ray = new T.Raycaster()
const plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
const ground = new T.Vector3()
export function sampleStep() {
  // Sample at least six times per projected tile, including shallow views.
  return Math.max(1, (innerHeight * Math.sin(pitch)) / (span * 6))
}
// Fix the hit surfaces at stroke start. Newly placed roofs must not block
// later samples, and an erased building must not expose a second target.
let surfaces: T.Mesh[] | undefined
export function beginPicking() {
  if (returning) finishHome()
  surfaces = [...lots.values(), water]
}
export function endPicking() {
  surfaces = undefined
  hide()
}
let roadTip: T.Mesh | undefined
export function showRoadTip({ start, edge }: { start: Point; edge: Street }) {
  const m = new Model()
  m.street(...start, edge)
  roadTip = m.mesh(mat)
  roadTip.position.set(start[0], 0, start[1])
  roadTip.castShadow = false
  scene.add(roadTip)
  viewChanged = true
}
export function hide() {
  if (roadTip) {
    scene.remove(roadTip)
    roadTip.geometry.dispose()
    roadTip = undefined
    viewChanged = true
  }
  ring.rotation.y = 0
  ring.visible = circle.visible = false
  for (const item of footprint) item.visible = false
}
export function pick(
  x: number,
  y: number,
  tool: Kind,
  size: number,
  show = false,
  painting = false,
) {
  if (show) hide()
  ray.setFromCamera(
    new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2),
    cam,
  )
  if (
    tool === 'Trees' ||
    tool === 'Land' ||
    (painting && (tool === 'Water' || levelLimits[tool]))
  ) {
    if (!ray.ray.intersectPlane(plane, ground)) return
    const { x: a, z: b } = ground
    if (Math.max(Math.abs(a), Math.abs(b)) >= 14.5) return
    const id = key(Math.round(a), Math.round(b))
    if (show) {
      circle.scale.setScalar(levelLimits[tool] ? 0.2 : brushRadius(tool, size))
      circle.position.set(a, 0.025, b)
      circle.visible = true
    }
    return { id, point: [a, b] as Point }
  }
  const hit = ray.intersectObjects(
    surfaces ?? [...lots.values(), water],
    false,
  )[0]
  if (!hit) return
  let id =
    hit.object === water || (tool === 'Bridge' && hit.point.y < 0.09)
      ? key(Math.round(hit.point.x), Math.round(hit.point.z))
      : hit.object.name
  const onPlane = ray.ray.intersectPlane(plane, ground)
  // Paths share a mesh with a building, sometimes two parcels away.
  // Clicking the paving should target the ground under the pointer.
  const road = hit.point.y < 0.02 && !!city[id]?.[3]?.site?.lane
  if (onPlane && road) id = key(Math.round(onPlane.x), Math.round(onPlane.z))
  if (hit.object === water && onPlane) {
    const at = key(Math.round(onPlane.x), Math.round(onPlane.z))
    if (city[at]?.[3] || city[id]?.[3]) id = at
  }
  const [a, b] = id.split(',').map(Number)
  if (Math.max(Math.abs(a), Math.abs(b)) > 14) return
  if (
    levelLimits[tool] &&
    onPlane &&
    (road || hit.object === water || city[id]?.[0] === 'Trees')
  ) {
    const point: Point = [onPlane.x, onPlane.z]
    const end = nearestEnd(ends, point)
    // Bare ground can share a parcel with a displaced roof. Only an
    // actual building hit should add a floor to that neighbor.
    const tile = city[id]
    const gap =
      tool === 'House' &&
      (road || hit.object === water) &&
      (!tile || (tile[3] && !tile[3].link))
    const spot = gap ? houseSpot(city, point, paths) : undefined
    if (end || spot || (gap && tile)) {
      if (show && end) {
        circle.position.set(end.point[0], 0.03, end.point[1])
        circle.scale.setScalar(0.3)
        circle.visible = true
      } else if (show && spot) {
        circle.position.set(spot.site.x, 0.03, spot.site.z)
        circle.scale.setScalar(0.45 * (spot.site.scale ?? 1))
        circle.visible = true
      }
      return { id, point, road: !!end, gap, spot }
    }
  }
  if (levelLimits[tool] && city[id]?.[3]) {
    const p = hit.object === water && onPlane ? onPlane : hit.point
    const point: Point = [p.x, p.z]
    if (show) {
      const site = city[id][3]?.site ?? buildingSite(city, id, point)
      if (site) {
        circle.position.set(site.x, 0.03, site.z)
        circle.scale.setScalar(0.45 * (site.scale ?? 1))
        circle.visible = true
      }
    }
    return { id, point }
  }
  if (tool === 'Water' && onPlane) {
    // A tap can target an elevated roof. Held strokes always trace the
    // ground plane, so passing a tall building cannot kink the canal.
    const roof = [
      'House',
      'Tower',
      'Beacon',
      'Library',
      'Hall',
      'SouthHall',
      'Gate',
      'Fountain',
      'Stadium',
    ].includes(city[id]?.[0])
    const p = roof ? (city[id]?.[3]?.site ?? { x: a, z: b }) : onPlane
    if (show) {
      circle.scale.setScalar(brushRadius(tool, size))
      circle.position.set(p.x, roof ? hit.point.y + 0.025 : 0.025, p.z)
      circle.visible = true
    }
    return {
      id:
        city[id]?.[0] === 'Bridge' ? id : key(Math.round(p.x), Math.round(p.z)),
      point: [p.x, p.z] as Point,
    }
  }
  const sample = tool === 'Bridge' && onPlane ? onPlane : hit.point
  const result = { id, point: [sample.x, sample.z] as Point }
  if (tool === 'Erase' && !size && city[id]?.[2]?.points.length) {
    if (show) {
      circle.scale.setScalar(0.3)
      circle.position.set(hit.point.x, 0.025, hit.point.z)
      circle.visible = true
    }
    return result
  }
  if (!show) return result
  ring.position.set(a, lots.has(id) ? 0.015 : -0.16, b)
  ring.scale.set(1, 1, 1)
  if (tool === 'Bridge') {
    const link = canalLink(city, id, result.point)
    if (link) {
      ring.position.set(link.x, 0.04, link.z)
      ring.rotation.y = link.angle
      ring.scale.set(link.length, 1, 0.4)
      ring.visible = true
      return result
    }
    const crossingHere = crossing(city, id)
    if (!crossingHere) return result
    const [u, v] = crossingHere.cells[0].split(',').map(Number)
    const width = crossingHere.cells.length
    ring.scale.set(
      crossingHere.axis === 1 ? width : 0.5,
      1,
      crossingHere.axis === 2 ? width : 0.5,
    )
    ring.position.set(
      u + (crossingHere.axis === 1 ? (width - 1) / 2 : 0),
      0.04,
      v + (crossingHere.axis === 2 ? (width - 1) / 2 : 0),
    )
  } else if (size) {
    const radius = brushRadius(tool === 'Water' ? 'Erase' : tool, size)
    let i = 0
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        if (!(dx || dz) || Math.hypot(dx, dz) > radius) continue
        const part = footprint[i++]
        part.position.set(a + dx, 0.015, b + dz)
        part.visible = true
      }
  }
  ring.visible = true
  return result
}
export type Light = 'day' | 'sunset' | 'night'
let mode: Light = 'day'
const windows = { value: 0 }
export function lighting(next: Light) {
  mode = next
}
function updateLight(step: number) {
  const approach = (value: number, target: number) =>
    Math.abs(value - target) < 0.003 ? target : value + (target - value) * step
  const prior = sunsetLight.value
  const dusk = (sunsetLight.value = approach(prior, Number(mode === 'sunset')))
  const dark = (seaLight.value = approach(
    seaLight.value,
    Number(mode === 'night'),
  ))
  windows.value = dark + 0.26 * dusk
  sun.intensity = 3.15 - 2.5 * dark + 0.44 * dusk
  sky.intensity = 1.96 - 1.32 * dark - 0.33 * dusk
  sky.color.setRGB(
    1 - 0.85 * dark - 0.16 * dusk,
    0.96 - 0.67 * dark - 0.27 * dusk,
    1,
  )
  sun.color.setRGB(
    1 - 0.66 * dark,
    0.84 - 0.35 * dark - 0.43 * dusk,
    0.61 + 0.39 * dark - 0.49 * dusk,
  )
  if (prior !== dusk) {
    sun.position.set(-6 - dusk * 4, 10 - 5.2 * dusk, 5 - 3.8 * dusk)
    renderer.shadowMap.needsUpdate = true
    return true
  }
  return false
}
const breeze = { value: 0 }
mat.onBeforeCompile = (shader) => {
  shader.uniforms.breeze = breeze
  shader.uniforms.night = windows
  shader.vertexShader =
    'uniform float breeze; attribute float wind; attribute float lamp; varying float lit;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      lit=lamp;
      transformed.x += wind*.039*sin(breeze*1.7+modelMatrix[3].x+position.z);
      transformed.z += wind*.021*cos(breeze*2.+modelMatrix[3].z);`,
    )
  shader.fragmentShader =
    'varying float lit; uniform float night;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n totalEmissiveRadiance+=lit*night*vec3(1.6,.75,.17);',
    )
}
let last = 0,
  animating = false
function frame(now: number) {
  requestAnimationFrame(frame)
  if (world.paused && !viewChanged) return
  if (!viewChanged && !animating && now - last < 32) return
  viewChanged = false
  const elapsed = world.tick(now)
  const moving = animateDetails(world.time, reduced.matches)
  if (moving) renderer.shadowMap.needsUpdate = true
  const active =
    moving || [...lots.values()].some((m) => m.userData.start !== undefined)
  animating = active
  if (!world.paused) advanceCamera(now)
  const lightChanged =
    !world.paused &&
    updateLight(reduced.matches ? 1 : 1 - Math.exp(-elapsed / 210))
  last = now
  const t = reduced.matches ? 0 : world.time * 0.001
  breeze.value = t
  for (const m of lots.values())
    if (m.userData.start !== undefined) {
      const p = Math.min(1, (world.time - m.userData.start) / 360)
      m.scale.y = T.MathUtils.lerp(m.userData.fromScale ?? 0, 1, pop(p))
      if (p === 1) delete m.userData.start
      renderer.shadowMap.needsUpdate = true
    }
  positionLevel()
  life.tick(t, 1 - 0.43 * sunsetLight.value - 0.8 * seaLight.value)
  updateSea(
    renderer,
    scene,
    t,
    active || lightChanged || renderer.shadowMap.needsUpdate,
  )
  renderer.render(scene, cam)
}
requestAnimationFrame(frame)
