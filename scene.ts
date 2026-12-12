import * as T from 'three'
import { boat, lot, Model, random } from './models'
import { type City, key } from './city'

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
  near: 0.1,
  far: 35,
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
const shore = document.createElement('canvas')
shore.width = shore.height = 1024
const ctx = shore.getContext('2d')!,
  texture = new T.CanvasTexture(shore)
const sea = new T.ShaderMaterial({
  uniforms: { shore: { value: texture }, night: { value: 0 } },
  vertexShader: `varying vec2 pos; varying float screen;
 void main(){
 pos=position.xz;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 screen=gl_Position.y;
 }`,
  fragmentShader: `varying vec2 pos; varying float screen; uniform sampler2D shore;uniform float night;
 void main(){
 float f=texture2D(shore,pos*vec2(1.,-1.)/32.+.5).a;
 vec3 water=mix(vec3(.49,.79,.83),vec3(.95,.97,.93),smoothstep(-1.2,1.05,screen));
 water=mix(water,vec3(.24,.78,.73),smoothstep(.01,.36,f));
 water=mix(water,vec3(.86,1.,.95),smoothstep(.31,.44,f));
 water=mix(water,vec3(.05,.17,.28)+vec3(.1,.14,.18)*(screen*.5+.5)+vec3(.01,.2,.17)*f,night);
 gl_FragColor=vec4(water,1.);
 }`,
})
const plane = new T.PlaneGeometry(200, 200).rotateX(-Math.PI / 2)
const water = new T.Mesh(plane, sea),
  shade = new T.Mesh(
    plane,
    new T.ShadowMaterial({ opacity: 0.17, color: 0x145c62 }),
  )
water.position.y = -0.2
shade.position.y = -0.199
shade.receiveShadow = true
scene.add(water, shade)
const lots = new Map<string, T.Mesh>(),
  fleet: T.Mesh[] = []
const ring = new T.Mesh(
  new T.RingGeometry(0.69, 0.728, 4).rotateZ(Math.PI / 4).rotateX(-Math.PI / 2),
  new T.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.97,
    depthTest: false,
  }),
)
ring.renderOrder = 5
scene.add(ring)
ring.visible = false
const r = random(8, 6),
  ripples = new Model()
for (let i = 0; i < 1650; i++) {
  const x = r() * 32 - 16,
    z = r() * 32 - 16
  ripples.box(
    '#ffffff',
    x,
    0,
    z,
    0.06 + r() ** 3 * 0.38,
    0.004,
    0.012 + r() * 0.029,
    0,
    0.52,
  )
}
const foam = ripples.mesh(
  new T.MeshBasicMaterial({ transparent: true, opacity: 0.56 }),
)
foam.position.y = -0.19
foam.castShadow = false
scene.add(foam)
for (let i = 0; i < 4; i++) {
  const ship = boat().mesh(mat)
  scene.add(ship)
  fleet.push(ship)
}
let angle = 0.59,
  pitch = 0.515,
  zoom = 1,
  span = 10
const target = new T.Vector3()
function camera() {
  const aspect = innerWidth / innerHeight
  span =
    Math.max(
      innerHeight < 740 ? 10.35 : 9.65,
      (aspect < 0.8 ? 10.25 : 11.5) / aspect,
    ) / zoom
  cam.top = span / 2
  cam.bottom = -cam.top
  cam.right = (span * aspect) / 2
  cam.left = -cam.right
  target.y =
    0.25 +
    (innerWidth < 700 ? -0.017 : innerHeight < 740 ? -0.02 : 0.006) * span
  cam.position
    .setFromSphericalCoords(35, Math.PI / 2 - pitch, angle)
    .add(target)
  cam.lookAt(target)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
}
export function resize() {
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  renderer.setSize(innerWidth, innerHeight)
  camera()
}
resize()
window.addEventListener('resize', resize)
export function rotate(dx: number, dy: number) {
  angle -= dx * 0.007
  pitch = T.MathUtils.clamp(pitch + dy * 0.005, 0.24, 1.34)
  camera()
}
export function magnify(f: number) {
  zoom = T.MathUtils.clamp(zoom * f, 0.53, 2.6)
  camera()
}
export function home() {
  angle = 0.59
  pitch = 0.515
  zoom = 1
  camera()
}
let city: City = {}
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
export function draw(next: City, changed?: string) {
  // Rebuild only edited lots and neighbors whose exposed edges changed.
  const old = city
  city = next
  for (const [id, m] of lots) {
    const [x, z] = id.split(',').map(Number)
    const edges = [key(x + 1, z), key(x - 1, z), key(x, z + 1), key(x, z - 1)]
    if (old[id] === next[id] && edges.every((k) => !!old[k] === !!next[k]))
      continue
    scene.remove(m)
    m.geometry.dispose()
    lots.delete(id)
  }
  ctx.clearRect(0, 0, 1024, 1024)
  ctx.fillStyle = 'white'
  for (const id of Object.keys(city)) {
    const [x, z] = id.split(',').map(Number)
    ctx.fillRect(496 + x * 32, 496 + z * 32, 32, 32)
    if (lots.has(id)) continue
    const m = lot(city, x, z).mesh(mat)
    m.position.set(x, 0, z)
    m.name = id
    if (changed === id && !reduced.matches) m.userData.start = performance.now()
    scene.add(m)
    lots.set(id, m)
  }
  ctx.filter = 'blur(13px)'
  ctx.globalAlpha = 0.8
  ctx.drawImage(shore, 0, 0)
  ctx.filter = 'none'
  ctx.globalAlpha = 1
  texture.needsUpdate = true
  renderer.shadowMap.needsUpdate = true
  ring.visible = false
}
const ray = new T.Raycaster()
export function pick(x: number, y: number, show = false) {
  ray.setFromCamera(
    new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2),
    cam,
  )
  const hit = ray.intersectObjects([...lots.values(), water])[0]
  ring.visible = false
  if (!hit) return
  const id =
    hit.object === water
      ? key(Math.round(hit.point.x), Math.round(hit.point.z))
      : hit.object.name
  const [a, b] = id.split(',').map(Number)
  if (Math.max(Math.abs(a), Math.abs(b)) > 14) return
  ring.position.set(a, lots.has(id) ? 0.015 : -0.16, b)
  ring.visible = show
  return id
}
export function hide() {
  ring.visible = false
}
let night = 0
export function lighting(dark: boolean) {
  night = +dark
}
const positions = [
  [-4.5, 1.52, 0.94],
  [5.36, 1.48, 0.89],
  [3.15, -3.32, 0.62],
  [-2.05, 4.45, 0.48],
]
mat.onBeforeCompile = (shader) => {
  shader.uniforms.night = sea.uniforms.night
  shader.vertexShader =
    'attribute float lamp; varying float lit;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n lit=lamp;',
    )
  shader.fragmentShader =
    'varying float lit; uniform float night;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n totalEmissiveRadiance+=lit*night*vec3(1.6,.75,.17);',
    )
}
const gulls = [
  [-2.8, 2.18, -2.2],
  [1.8, 2.8, -2.85],
  [2.2, 2.56, -2.52],
  [-3.25, 2.37, -2.5],
].map(([x, y, z], i) => {
  const bird = new Model()
  for (const sign of [-1, 1]) {
    bird.box(
      '#fffdfa',
      sign * 0.079,
      0.036,
      0,
      0.18,
      0.031,
      0.074,
      0,
      0,
      sign * 0.46,
    )
    bird.box(
      '#49575b',
      sign * 0.216,
      0.058,
      0,
      0.13,
      0.02,
      0.044,
      0,
      0,
      -sign * 0.22,
    )
  }
  const m = bird.mesh(mat)
  m.position.set(x, y, z)
  m.scale.setScalar(0.69 + i * 0.061)
  m.castShadow = false
  scene.add(m)
  return m
})
let last = 0
function frame(now: number) {
  requestAnimationFrame(frame)
  const active = [...lots.values()].some((m) => m.userData.start)
  if (!active && now - last < 32) return
  last = now
  const t = reduced.matches ? 0 : now * 0.001
  const u = sea.uniforms.night
  u.value += (night - u.value) * (reduced.matches ? 1 : 0.13)
  sun.intensity = 3.15 - u.value * 2.5
  sky.intensity = 1.96 - u.value * 1.32
  sky.color.setRGB(1 - u.value * 0.85, 0.96 - u.value * 0.67, 1)
  sun.color.setRGB(
    1 - u.value * 0.66,
    0.84 - u.value * 0.35,
    0.61 + u.value * 0.39,
  )
  foam.material.opacity = 0.51 + 0.075 * Math.sin(t * 1.8) - 0.33 * u.value
  foam.position.x = 0.095 * Math.sin(t * 0.8)
  for (const m of lots.values())
    if (m.userData.start) {
      const p = Math.min(1, (now - m.userData.start) / 360)
      m.scale.y = 1 + 2.6 * (p - 1) ** 3 + 1.6 * (p - 1) ** 2
      if (p === 1) delete m.userData.start
      renderer.shadowMap.needsUpdate = true
    }
  fleet.forEach((m, i) => {
    const [x, z, s] = positions[i]
    m.position.set(
      x + 0.18 * Math.sin(t * 0.26 + i),
      -0.163 + 0.014 * Math.sin(t * 1.9 + i),
      z,
    )
    m.scale.setScalar(s)
    m.rotation.set(0.052 * Math.sin(t * 2 + i), 0.38 + i * 0.21, 0)
    m.visible = !city[key(Math.round(m.position.x), Math.round(z))]
  })
  gulls.forEach((g, i) => {
    g.rotation.set(
      0.1,
      0.35 + Math.sin(t * 0.4 + i) * 0.43,
      0.14 * Math.sin(t * 1.8 + i),
    )
    g.position.x =
      [-2.8, 1.8, 2.2, -3.25][i] + 0.53 * Math.sin(t * 0.32 + i * 0.2)
  })
  renderer.render(scene, cam)
}
requestAnimationFrame(frame)
