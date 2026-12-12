import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { key, type City } from './city'
const cube = new T.BoxGeometry().toNonIndexed(),
  ball = new T.DodecahedronGeometry(0.5)
const cylinder = (top: number, n = 12) =>
  new T.CylinderGeometry(top, 0.5, 1, n).toNonIndexed()
const round = cylinder(0.5),
  point = cylinder(0, 4).rotateY(Math.PI / 4),
  spire = cylinder(0, 8),
  trunk = cylinder(0.37)
point.computeVertexNormals()
spire.computeVertexNormals()
const dark = '#374e4f',
  cream = '#fff3cd',
  wood = '#ad6742',
  iron = '#30484b',
  teal = '#46877b'
const greens = ['#609347', '#92b342', '#427c50', '#326747', '#a5bb49']
export function random(x: number, z: number) {
  let s = (x * 71371 + z * 51787 + 98360) >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}
// Bake the small architectural parts into one colored mesh per lot.
export class Model {
  parts: T.BufferGeometry[] = []
  frame = new T.Matrix4()
  local(x: number, y: number, z: number, a: number, fn: () => void) {
    const prev = this.frame
    this.frame = prev
      .clone()
      .multiply(new T.Matrix4().makeRotationY(a).setPosition(x, y, z))
    fn()
    this.frame = prev
  }
  add(
    shape: T.BufferGeometry,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const g = shape.clone(),
      p = g.getAttribute('position'),
      colors = [],
      color = new T.Color(c)
    for (let i = 0; i < p.count; i++) {
      const f = 0.9 + 0.2 * p.getY(i)
      colors.push(color.r * f, color.g * f, color.b * f)
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const light = new Float32Array(p.count)
    if (c === dark || c === '#ffca55') light.fill(1)
    g.setAttribute('lamp', new T.BufferAttribute(light, 1))
    g.deleteAttribute('uv')
    g.scale(w, h, d)
      .rotateX(rx)
      .rotateY(ry)
      .rotateZ(rz)
      .translate(x, y, z)
      .applyMatrix4(this.frame)
    this.parts.push(g)
  }
  box(
    ...args: Parameters<Model['add']> extends [unknown, ...infer A] ? A : never
  ) {
    this.add(cube, ...args)
  }
  mesh<M extends T.Material>(mat: M) {
    const g = mergeGeometries(this.parts)
    const m = new T.Mesh(g, mat)
    m.receiveShadow = m.castShadow = true
    return m
  }
  tree(x: number, z: number, h: number, slim: boolean, r: () => number) {
    this.add(round, wood, x, h * 0.23, z, 0.055, h * 0.46, 0.055)
    const w = slim ? 0.225 : h * 0.62
    this.add(
      ball,
      slim ? '#286345' : greens[Math.floor(r() * 5)],
      x,
      h * 0.63,
      z,
      w,
      h * 0.82,
      w,
      0,
      r() * 3,
    )
    if (!slim)
      this.add(
        ball,
        '#81a73e',
        x + w * 0.22,
        h * 0.55,
        z + 0.09,
        w * 0.72,
        h * 0.5,
        w * 0.74,
      )
  }
  house(floors: number, r: () => number) {
    const wall = [
      '#ffe4b1',
      '#ffbc79',
      '#fff2d8',
      '#f59470',
      '#ffcd80',
      '#f9ecd4',
    ][Math.floor(r() * 6)]
    const roof = ['#cd5030', '#e86a37', '#bc4026', '#ef7948'][
      Math.floor(r() * 4)
    ]
    const shutter = r() > 0.35 ? teal : '#875241'
    const h = 0.46 * floors + 0.05,
      w = 0.69 + r() * 0.14,
      d = 0.67 + r() * 0.12
    this.box(wall, 0, h / 2, 0, w, h, d)
    this.box('#d5b893', 0, 0.047, 0, w + 0.035, 0.094, d + 0.035)
    this.box(cream, 0, h - 0.03, 0, w + 0.045, 0.06, d + 0.045)
    for (let side = 0; side < 4; side++)
      this.local(0, 0, 0, (side * Math.PI) / 2, () => {
        const front = (side % 2 ? w : d) / 2
        this.local(0, 0, front, 0, () => {
          for (let i = 0; i < floors; i++) {
            const y = i * 0.46 + 0.25
            for (const x of [-0.21, 0, 0.21]) {
              if (!i && !x) {
                this.box(shutter, x, 0.16, 0.01, 0.145, 0.32, 0.03)
                this.box(cream, x, 0.33, 0.025, 0.18, 0.03, 0.05)
                continue
              }
              this.box(cream, x, y, 0.006, 0.124, 0.229, 0.02)
              this.box(dark, x, y, 0.019, 0.092, 0.197, 0.015)
              this.box('#7da4a1', x, y + 0.025, 0.028, 0.075, 0.012, 0.01)
              for (const s of [-1, 1])
                this.box(shutter, x + s * 0.072, y, 0.015, 0.029, 0.195, 0.027)
              this.box(cream, x, y - 0.11, 0.027, 0.15, 0.025, 0.07)
            }
            if (i && r() > 0.63) {
              this.box(cream, 0, y - 0.12, 0.06, 0.57, 0.035, 0.145)
              this.box(iron, 0, y - 0.013, 0.127, 0.56, 0.018, 0.016)
              for (let b = -4; b <= 4; b++)
                this.box(iron, b * 0.065, y - 0.065, 0.127, 0.012, 0.1, 0.012)
              this.add(
                ball,
                '#659743',
                0.16,
                y - 0.045,
                0.095,
                0.19,
                0.115,
                0.1,
              )
              this.add(
                ball,
                '#fa4963',
                0.18,
                y + 0.004,
                0.103,
                0.11,
                0.07,
                0.09,
              )
            }
          }
          if (r() > 0.64)
            for (let i = -3; i <= 3; i++) {
              const c = i % 2 ? cream : roof
              this.box(c, i * 0.09, 0.368, 0.078, 0.09, 0.025, 0.18, 0.37)
              this.box(c, i * 0.09, 0.315, 0.157, 0.09, 0.055, 0.019)
            }
        })
      })
    const pitch = 0.31
    this.add(
      point,
      roof,
      0,
      h + pitch / 2,
      0,
      (w + 0.1) * Math.SQRT2,
      pitch,
      (d + 0.1) * Math.SQRT2,
    )
    this.box(roof, 0, h, 0, w + 0.095, 0.047, d + 0.095)
    this.box(wall, -0.2, h + 0.18, -0.09, 0.105, 0.29, 0.12)
    this.box(roof, -0.2, h + 0.33, -0.09, 0.145, 0.047, 0.155)
  }
  tower(n: number, beacon: boolean) {
    const h = (beacon ? 1.09 : 2.02) + (n - 1) * 0.4
    if (beacon) {
      for (let i = 0; i < 5; i++)
        this.add(
          round,
          i % 2 ? '#dc4831' : '#fff8da',
          0,
          ((i + 0.5) * h) / 5,
          0,
          0.52 - i * 0.038,
          h / 5,
          0.52 - i * 0.038,
        )
    } else {
      this.box('#ffd48d', 0, h / 2, 0, 0.56, h, 0.56)
      for (const x of [-0.26, 0.26])
        for (const z of [-0.26, 0.26])
          this.box(cream, x, h / 2, z, 0.065, h, 0.065)
      this.box(cream, 0, h - 0.56, 0, 0.64, 0.073, 0.64)
    }
    for (let i = 0; i < 4; i++)
      this.local(0, 0, 0, (i * Math.PI) / 2, () => {
        if (!beacon) {
          this.add(
            round,
            wood,
            0,
            h - 0.27,
            0.29,
            0.393,
            0.046,
            0.393,
            Math.PI / 2,
          )
          this.add(
            round,
            '#fff8dd',
            0,
            h - 0.27,
            0.319,
            0.342,
            0.02,
            0.342,
            Math.PI / 2,
          )
          for (let j = 0; j < 12; j++)
            this.box(
              iron,
              0.141 * Math.sin(j * 0.524),
              h - 0.27 + 0.141 * Math.cos(j * 0.524),
              0.332,
              0.015,
              0.022,
              0.01,
            )
          this.box(
            iron,
            -0.034,
            h - 0.234,
            0.34,
            0.023,
            0.112,
            0.015,
            0,
            0,
            0.74,
          )
          this.box(
            iron,
            0.047,
            h - 0.248,
            0.34,
            0.022,
            0.122,
            0.015,
            0,
            0,
            -1.16,
          )
        }
        for (let j = 0; j < 3; j++)
          this.box(
            dark,
            0,
            0.22 + j * 0.4,
            beacon ? 0.25 - j * 0.034 : 0.28,
            0.081,
            0.177,
            0.025,
          )
      })
    this.box(cream, 0, h, 0, 0.69, 0.09, 0.69)
    this.add(round, beacon ? '#ffca55' : dark, 0, h + 0.22, 0, 0.44, 0.4, 0.44)
    for (const x of [-0.23, 0.23])
      for (const z of [-0.23, 0.23])
        this.box(beacon ? iron : cream, x, h + 0.22, z, 0.068, 0.44, 0.068)
    this.box(iron, 0, h + 0.44, 0, 0.67, 0.064, 0.67)
    const cap = beacon ? 0.25 : 0.68
    this.add(
      spire,
      beacon ? '#d84428' : '#31877e',
      0,
      h + 0.47 + cap / 2,
      0,
      0.79,
      cap,
      0.79,
    )
    this.add(round, iron, 0, h + 0.55 + cap, 0, 0.024, 0.24, 0.024)
    this.add(ball, '#ffc258', 0, h + 0.68 + cap, 0, 0.085, 0.085, 0.085)
  }
}
export function lot(city: City, x: number, z: number) {
  const [kind, n] = city[key(x, z)],
    m = new Model(),
    r = random(x, z)
  const park = kind === 'Trees',
    beacon = kind === 'Beacon'
  m.box('#bc9979', 0, -0.165, 0, 1, 0.29, 1)
  m.box(park ? '#a5bc5e' : '#ecd4ad', 0, -0.03, 0, 1, 0.06, 1)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    if (city[key(x + Math.round(Math.sin(a)), z + Math.round(Math.cos(a)))])
      continue
    m.local(0, 0, 0, a, () => {
      for (let j = -2; j <= 2; j++)
        m.box(
          j % 2 ? '#deb994' : '#cba989',
          j * 0.2,
          -0.16,
          0.484,
          0.194,
          0.213,
          0.06,
        )
      m.box(cream, 0, -0.015, 0.487, 1, 0.055, 0.077)
      if (park || beacon)
        for (let j = 0; j < 6; j++) {
          const size = 0.14 + r() * 0.28
          m.add(
            ball,
            j % 2 ? '#cab498' : '#ad9683',
            r() - 0.5,
            -0.2,
            0.5 + r() * 0.23,
            size,
            size,
            size,
            0.2,
            r() * 4,
          )
        }
      else
        for (const s of [-0.35, 0.35])
          m.add(round, wood, s, -0.1, 0.53, 0.052, 0.34, 0.052)
    })
  }
  if (park) {
    m.tree(-0.19, -0.14, 0.78 + r() * 0.6, true, r)
    m.tree(0.18, 0.1, 0.59 + r() * 0.52, r() > 0.6, r)
    m.tree(-0.21, 0.23, 0.41 + r() * 0.29, false, r)
    for (let i = 0; i < 10; i++)
      m.add(
        ball,
        greens[i % 5],
        r() * 0.8 - 0.4,
        0.08,
        r() * 0.8 - 0.4,
        0.24,
        0.18,
        0.23,
      )
  } else if (kind === 'House') {
    m.house(n, r)
    if (!city[key(x, z + 1)] && (r() < 0.5 || z === 3)) {
      for (let i = 0; i < 8; i++)
        m.box(
          i % 2 ? '#bd8250' : '#cf905c',
          0,
          -0.064,
          0.55 + i * 0.104,
          0.43,
          0.066,
          0.096,
        )
      for (const a of [-0.19, 0.19])
        for (const b of [0.64, 1.24]) {
          m.add(round, wood, a, -0.095, b, 0.058, 0.36, 0.058)
          m.add(round, cream, a, 0.083, b, 0.059, 0.026, 0.059)
        }
    }
  } else if (kind === 'Square') {
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        m.box('#f3ddbb', i * 0.33, 0.005, j * 0.33, 0.314, 0.01, 0.314)
    m.tree(-0.32, -0.32, 0.78, true, r)
    m.box(wood, 0.23, 0.1, -0.24, 0.41, 0.09, 0.12)
  } else m.tower(n, beacon)
  return m
}
export function boat() {
  const m = new Model()
  m.add(trunk, wood, 0, 0, 0, 0.8, 0.14, 0.3, Math.PI)
  m.add(round, cream, 0, 0.067, 0, 0.8, 0.054, 0.3)
  m.box(wood, 0, 0.5, 0, 0.021, 0.85, 0.021)
  for (const s of [-1, 1]) {
    const g = new T.BufferGeometry()
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [
          0.024 * s,
          0.17,
          0,
          0.355 * s,
          0.17,
          0,
          0.024 * s,
          s > 0 ? 0.74 : 0.89,
          0,
        ],
        3,
      ),
    )
    g.computeVertexNormals()
    m.add(g, s > 0 ? '#fffef3' : '#fff2ce', 0, 0, 0, 1, 1, 1)
  }
  m.box('#ea5032', 0.082, 0.904, 0, 0.163, 0.074, 0.017)
  return m
}
