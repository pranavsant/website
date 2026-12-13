import { walkers, type Pose } from './walks'
import * as T from 'three'
import { boat, Model } from './models'
import { routes, circuit, sailingCourse, type Route } from './routes'
import type { City } from './city'

const blue = '#154e8e',
  gold = '#ffba18',
  ink = '#293344'
const coats = [gold, blue, '#e9432e', '#128578', '#fff3ce', '#b461b1']
const faces = ['#f6b680', '#995238', '#ffd2a6', '#c57c54']
const hair = ['#472c26', '#271f24', '#ab5c27']

// Batch all the pedestrians and their articulated limbs into one draw.
class Batch extends T.InstancedMesh {
  private pose = new T.Object3D()
  private transform = new T.Matrix4()
  private tint = new T.Color()
  constructor(shape: T.BufferGeometry, max: number, opacity = 1) {
    super(
      shape,
      new T.MeshStandardMaterial({
        transparent: opacity < 1,
        opacity,
        depthWrite: opacity === 1,
      }),
      max,
    )
    this.count = 0
    this.frustumCulled = false
    this.receiveShadow = true
    this.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  put(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    parent?: T.Matrix4,
    tilt = 0,
  ) {
    if (this.count >= this.instanceMatrix.count) return
    const pose = this.pose
    pose.position.set(x, y, z)
    pose.rotation.x = tilt
    pose.scale.set(w, h, d)
    pose.updateMatrix()
    this.setMatrixAt(
      this.count,
      parent
        ? this.transform.multiplyMatrices(parent, pose.matrix)
        : pose.matrix,
    )
    this.setColorAt(this.count++, this.tint.set(color))
  }
  flush() {
    this.instanceMatrix.needsUpdate = true
    if (this.instanceColor) this.instanceColor.needsUpdate = true
  }
}

function vehicle(bus: boolean, paint: string, mat: T.Material) {
  const m = new Model()
  const l = bus ? 0.54 : 0.337
  m.box(ink, 0, 0.046, 0, 0.128, 0.049, l)
  m.box(paint, 0, 0.086, 0, 0.156, 0.078, l)
  m.box(
    '#344c5a',
    0,
    bus ? 0.168 : 0.14,
    -0.012,
    0.136,
    bus ? 0.103 : 0.066,
    bus ? l - 0.019 : 0.194,
  )
  m.box(
    bus ? gold : paint,
    0,
    bus ? 0.226 : 0.172,
    -0.012,
    0.149,
    0.022,
    bus ? l : 0.19,
  )
  for (const s of [-1, 1]) {
    m.box('#ffca55', s * 0.048, 0.09, l / 2, 0.038, 0.031, 0.013)
    m.box('#ff5342', s * 0.048, 0.09, -l / 2, 0.031, 0.027, 0.014)
    if (bus) {
      m.box(gold, s * 0.077, 0.089, 0, 0.009, 0.022, l)
      for (let j = -2; j <= 2; j++)
        m.box(blue, s * 0.069, 0.175, j * 0.09, 0.011, 0.091, 0.012)
    }
    for (const j of [-1, 1]) {
      m.add(
        wheel,
        ink,
        s * 0.075,
        0.043,
        j * l * 0.31,
        0.083,
        0.026,
        0.083,
        0,
        0,
        Math.PI / 2,
      )
      m.add(
        wheel,
        '#cecac0',
        s * 0.09,
        0.043,
        j * l * 0.31,
        0.041,
        0.008,
        0.041,
        0,
        0,
        Math.PI / 2,
      )
    }
  }
  return m.mesh(mat)
}
const wheel = new T.CylinderGeometry(0.5, 0.5, 1, 10).toNonIndexed()
function gull(mat: T.Material) {
  const bird = new T.Group(),
    body = new Model()
  body.box('#fff8ed', 0, 0, 0, 0.056, 0.048, 0.184)
  body.box(gold, 0, 0.011, 0.104, 0.025, 0.024, 0.048)
  bird.add(body.mesh(mat))
  for (const s of [-1, 1]) {
    const wing = new Model()
    wing.box(
      '#fffdfa',
      s * 0.084,
      0.026,
      0,
      0.183,
      0.028,
      0.078,
      0,
      0,
      s * 0.33,
    )
    wing.box(
      '#425260',
      s * 0.218,
      0.04,
      -0.011,
      0.122,
      0.022,
      0.051,
      0,
      0,
      -s * 0.21,
    )
    bird.add(wing.mesh(mat))
  }
  return bird
}

export function createLife(scene: T.Scene, mat: T.Material) {
  const crowd = new Batch(new T.BoxGeometry(), 1024)
  const puff = new T.DodecahedronGeometry(0.5)
  const smoke = new Batch(puff, 192, 0.5),
    drops = new Batch(puff, 384)
  const shadows = new Batch(
    new T.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2),
    128,
    0.24,
  )
  const fleet = Array.from({ length: 4 }, () => boat().mesh(mat))
  const gulls = Array.from({ length: 5 }, () => gull(mat))
  const traffic = [blue, '#ec4933', '#fff8de', gold].map((paint, i) =>
    vehicle(i === 0, paint, mat),
  )
  // Keep the static shadow map cached. Small moving objects use contact shadows.
  for (const item of [...fleet, ...gulls, ...traffic])
    item.traverse((m) => (m.castShadow = false))
  scene.add(crowd, smoke, drops, shadows, ...fleet, ...gulls, ...traffic)

  const people = walkers()
  let streets: Route[] = []
  let sail = sailingCourse({})
  let sources: T.Mesh[] = []
  let lastTime = -1
  function layout(
    city: City,
    lots: Map<string, T.Mesh>,
    docks: { x: number; z: number }[],
  ) {
    lastTime = -1
    people.layout(city)
    streets = routes(city)
    sail = sailingCourse(city, docks)
    sources = [...lots.values()].filter(
      (m) => m.userData.chimneys.length || m.userData.fountain,
    )
  }
  const parent = new T.Matrix4()
  function person(
    { id, x, y, z, angle, stride, sit, chat, size }: Pose,
    t: number,
  ) {
    const coat = coats[id % coats.length],
      skin = faces[id % faces.length]
    parent
      .makeRotationY(angle + 0.1 * chat * Math.sin(2 * t + id))
      .scale(new T.Vector3(size, size, size))
      .setPosition(x, y + 0.012 * sit + 0.009 * stride * stride, z)
    shadows.put(ink, x, y + 0.004, z, 0.139 * size, 1, 0.115 * size)
    crowd.put(coat, 0, 0.129, 0, 0.081, 0.099, 0.06, parent)
    crowd.put(skin, 0, 0.209, 0, 0.074, 0.072, 0.07, parent)
    crowd.put(hair[id % 3], 0, 0.242, -0.006, 0.081, 0.037, 0.08, parent)
    if (id % 3 === 1)
      crowd.put(gold, 0, 0.26, 0.018, 0.089, 0.021, 0.102, parent)
    if (id % 2) crowd.put(ink, 0, 0.13, -0.038, 0.063, 0.077, 0.035, parent)
    for (const side of [-1, 1]) {
      const swing = side * stride
      const wave = side > 0 ? chat * (0.7 + 0.39 * Math.sin(4 * t + id)) : 0
      if (sit > 0) {
        crowd.put(
          ink,
          side * 0.023,
          0.083,
          0.035 * sit,
          0.032,
          0.035,
          0.074 * sit,
          parent,
        )
      }
      crowd.put(
        ink,
        side * 0.023,
        0.045,
        swing * 0.019 + 0.07 * sit,
        0.032,
        0.09 - 0.018 * sit,
        0.035,
        parent,
        -swing * 0.48,
      )
      crowd.put(
        coat,
        side * 0.051,
        0.139,
        -swing * 0.018 + 0.032 * Math.sin(wave),
        0.025,
        0.075,
        0.031,
        parent,
        swing * 0.51 - wave,
      )
      crowd.put(
        skin,
        side * 0.051,
        0.16 - 0.065 * Math.cos(wave),
        -swing * 0.039 + 0.07 * Math.sin(wave),
        0.024,
        0.028,
        0.023,
        parent,
      )
    }
  }
  let clock: number | undefined
  function commute(t: number, activity: number) {
    // Start with a campus already in use. Advance only while world time runs.
    let dt = clock === undefined ? 36 : Math.min(1, Math.max(0, t - clock))
    clock = t
    while (dt > 0) {
      const step = Math.min(0.1, dt)
      people.advance(step, activity)
      dt -= step
    }
    for (const pose of people.poses()) person(pose, t)
    let car = 0
    for (const { kind, x, z, length } of streets) {
      if (kind !== 'road') continue
      const n = Math.min(length, traffic.length - car)
      for (let i = 0; i < n; i++) {
        const m = traffic[car++]
        const line = length - 0.84
        const pos = circuit(
          t * 0.58 + ((i + 0.18) / n) * 2 * (line + Math.PI * 0.148),
          line,
          0.148,
        )
        m.visible = true
        m.position.set(x - 0.08 + pos.along, 0.025, z + pos.side)
        m.rotation.y = pos.heading
        parent
          .makeRotationY(pos.heading)
          .setPosition(m.position.x, 0.03, m.position.z)
        shadows.put(ink, 0, 0, 0, 0.221, 1, 0.452, parent)
      }
    }
    for (; car < traffic.length; car++) traffic[car].visible = false
  }
  function particles(t: number) {
    for (const m of sources) {
      const { x, z } = m.position
      if (m.scale.y < 0.98) continue
      for (const [u, y, v] of m.userData.chimneys) {
        for (let i = 0; i < 6; i++) {
          const p = (t * 0.36 + i / 6 + Math.abs(u + v)) % 1
          const w = (0.084 + 0.19 * p) * Math.min(1, (1 - p) * 4)
          smoke.put(
            '#f8f4ed',
            x + u + 0.46 * p * p + 0.035 * Math.sin(t * 2 - p * 6),
            y + p * 0.768,
            z + v + 0.07 * Math.sin(t - p * 4),
            w,
            w * 1.16,
            w,
          )
        }
      }
      if (m.userData.fountain) {
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4
          for (let j = 0; j < 5; j++) {
            const p = (t * 1.46 + j / 5 + i * 0.17) % 1
            const r = 0.025 + 0.233 * p
            drops.put(
              j % 2 ? '#deffff' : '#72ecfc',
              x + r * Math.sin(a),
              0.415 + 0.64 * p - 0.88 * p * p,
              z + r * Math.cos(a),
              0.029,
              0.051,
              0.029,
            )
          }
        }
      }
    }
  }
  function tick(t: number, activity: number) {
    if (t === lastTime) return
    lastTime = t
    for (const batch of [crowd, smoke, drops, shadows]) batch.count = 0
    commute(t, activity)
    particles(t)

    fleet.forEach((m, i) => {
      const { x, z, angle } = sail([0.935, 0.296, 0.471, 0.804][i] + t / 116)
      m.position.set(x, -0.163 + 0.014 * Math.sin(t * 1.9 + i), z)
      m.scale.setScalar([0.92, 0.72, 0.86, 0.63][i])
      m.rotation.set(0.052 * Math.sin(t * 2 + i), angle, 0, 'YXZ')
      parent.makeRotationY(angle).setPosition(x, -0.19, z)
      for (const side of [-1, 1]) {
        for (let j = 0; j < 6; j++) {
          const p = (t * 0.68 + j / 6) % 1
          const size = (1 - p) * m.scale.x
          drops.put(
            '#e6ffff',
            -(0.22 + p * 0.68) * m.scale.x,
            0,
            side * (0.108 + p * 0.165) * m.scale.x,
            0.152 * size,
            0.012,
            0.046 * size,
            parent,
          )
        }
      }
    })
    for (const batch of [crowd, smoke, drops, shadows]) batch.flush()
    gulls.forEach((bird, i) => {
      const a = t * 0.148 + (i < 2 ? 1.46 : 4.67) + i * 0.159
      const rx = 4.16 + (i % 2) * 0.46,
        rz = 3.75 + (i % 2) * 0.33
      bird.position.set(
        Math.sin(a) * rx,
        1.92 +
          i * 0.082 +
          0.14 * Math.sin(t * 0.98 + i) -
          0.43 * Math.max(0, -Math.sin(a)),
        Math.cos(a) * rz,
      )
      bird.rotation.set(
        0,
        Math.atan2(rx * Math.cos(a), -rz * Math.sin(a)),
        0.18 * Math.sin(t + i),
        'YXZ',
      )
      const flap =
        0.57 * Math.sin(t * 6 + i) * Math.max(0, Math.cos(t * 1.18 + i))
      bird.children[1].rotation.z = -flap
      bird.children[2].rotation.z = flap
    })
  }
  return { layout, tick }
}
