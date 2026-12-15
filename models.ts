import { campus } from './campus'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { key, groundAt, type City } from './city'
import { roadWidth, type Street } from './neighborhood'
const cube = new T.BoxGeometry().toNonIndexed(),
  ball = new T.DodecahedronGeometry(0.5)
const cylinder = (top: number, n = 12) =>
  new T.CylinderGeometry(top, 0.5, 1, n).toNonIndexed()
const round = cylinder(0.5),
  point = cylinder(0, 4).rotateY(Math.PI / 4),
  spire = cylinder(0, 8),
  trunk = cylinder(0.37)
const triangle = new T.Shape()
triangle.moveTo(-0.5, 0)
triangle.lineTo(0, 1)
triangle.lineTo(0.5, 0)
const gable = new T.ExtrudeGeometry(triangle, {
  depth: 1,
  bevelEnabled: false,
}).translate(0, 0, -0.5)
const parasol = new T.CylinderGeometry(0, 0.5, 1, 12, 1, true).toNonIndexed()
parasol.computeVertexNormals()
point.computeVertexNormals()
spire.computeVertexNormals()
const arch = new T.Shape()
arch.moveTo(-0.5, -0.28)
arch.lineTo(-0.5, 0.03)
arch.quadraticCurveTo(0, 0.245, 0.5, 0.03)
arch.lineTo(0.5, -0.28)
arch.lineTo(0.406, -0.28)
arch.bezierCurveTo(0.4, 0.155, -0.4, 0.155, -0.406, -0.28)
arch.closePath()
const spanStone = new T.ExtrudeGeometry(arch, {
  depth: 0.4,
  bevelEnabled: false,
}).translate(0, 0, -0.2)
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
  chimneys: [number, number, number][] = []
  fountain = false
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
    g.setAttribute('wind', new T.BufferAttribute(new Float32Array(p.count), 1))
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
    m.userData.chimneys = this.chimneys
    m.userData.fountain = this.fountain
    m.receiveShadow = m.castShadow = true
    return m
  }
  tree(x: number, z: number, h: number, slim: boolean, r: () => number) {
    this.add(round, wood, x, h * 0.23, z, 0.055, h * 0.46, 0.055)
    const first = this.parts.length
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
    for (const part of this.parts.slice(first)) {
      const wind = part.getAttribute('wind'),
        pos = part.getAttribute('position')
      for (let i = 0; i < wind.count; i++) wind.setX(i, pos.getY(i) ** 2)
    }
  }
  house(
    floors: number,
    r: () => number,
    west: number,
    east: number,
    cafe: boolean,
  ) {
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
    const style = r()
    // Row houses meet at the property line. Keep the street facades centered
    // and omit windows on the floors behind a shared wall.
    const left = west ? 0.5 : w / 2,
      right = east ? 0.5 : w / 2
    const width = left + right,
      offset = (right - left) / 2
    this.local(offset, 0, 0, 0, () => {
      this.box(wall, 0, h / 2, 0, width, h, d)
      this.box('#d5b893', 0, 0.047, 0, width, 0.094, d + 0.035)
      this.box(cream, 0, h - 0.03, 0, width + 0.014, 0.06, d + 0.045)
    })
    for (let side = 0; side < 4; side++)
      this.local(0, 0, 0, (side * Math.PI) / 2, () => {
        const boundary = side === 1 ? east : side === 3 ? west : 0
        const wallPlane = boundary ? 0.5 : (side % 2 ? w : d) / 2
        this.local(0, 0, wallPlane, 0, () => {
          for (let i = 0; i < floors; i++) {
            if (i < boundary) {
              if (i) r() // Preserve balcony choices on the other sides.
              continue
            }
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
          if ((r() > 0.64 || (cafe && side === 0)) && !boundary)
            for (let i = -3; i <= 3; i++) {
              const c = i % 2 ? cream : style < 0.25 ? teal : roof
              this.box(c, i * 0.09, 0.368, 0.078, 0.09, 0.025, 0.18, 0.37)
              this.box(c, i * 0.09, 0.315, 0.157, 0.09, 0.055, 0.019)
            }
        })
      })
    this.local(offset, 0, 0, 0, () => {
      const span = width + (west || east ? 0.014 : 0.09)
      if (style > 0.7 && floors > 1) {
        this.local(0, 0, 0, style > 0.8 ? Math.PI : 0, () =>
          this.terrace(h, width, d),
        )
        return
      }
      if ((style > 0.1 && style < 0.27) || (style > 0.48 && style < 0.67)) {
        const pitch = 0.28
        this.add(gable, wall, 0, h, 0, width, pitch, d)
        for (const s of [-1, 1]) {
          const slope = Math.atan2(pitch * 2, width)
          this.box(
            roof,
            s * span * 0.25,
            h + pitch * 0.52,
            0,
            (span * 0.5) / Math.cos(slope) + 0.018,
            0.048,
            d + 0.09,
            0,
            0,
            -s * slope,
          )
          this.add(
            round,
            cream,
            0,
            h + 0.088,
            s * (d / 2 + 0.007),
            0.148,
            0.02,
            0.148,
            Math.PI / 2,
          )
          this.add(
            round,
            dark,
            0,
            h + 0.088,
            s * (d / 2 + 0.02),
            0.101,
            0.017,
            0.101,
            Math.PI / 2,
          )
        }
        this.add(
          round,
          roof,
          0,
          h + pitch,
          0,
          0.07,
          d + 0.13,
          0.07,
          Math.PI / 2,
        )
        return
      }
      const pitch = 0.25 + style * 0.075
      this.add(
        point,
        roof,
        0,
        h + pitch / 2,
        0,
        span * Math.SQRT2,
        pitch,
        (d + 0.1) * Math.SQRT2,
      )
      this.box(roof, 0, h, 0, span, 0.047, d + 0.095)
      this.box(wall, -0.2, h + 0.18, -0.09, 0.105, 0.29, 0.12)
      const chimney = new T.Vector3(-0.2, h + 0.35, -0.09).applyMatrix4(
        this.frame,
      )
      this.chimneys.push([chimney.x, chimney.y, chimney.z])
      this.box(roof, -0.2, h + 0.33, -0.09, 0.145, 0.047, 0.155)
    })
  }
  terrace(h: number, w: number, d: number) {
    this.local(0, h, 0, 0, () => {
      this.box('#e7bf99', 0, 0.018, 0, w, 0.04, d)
      for (const sign of [-1, 1]) {
        this.box(cream, sign * (w / 2 - 0.023), 0.079, 0, 0.045, 0.11, d)
        this.box(cream, 0, 0.079, sign * (d / 2 - 0.023), w, 0.11, 0.045)
      }
      // Slatted pergola with flowering vines and a potted tree.
      for (const x of [-0.27, 0.13])
        for (const z of [-0.24, 0.065])
          this.box(wood, x, 0.22, z, 0.029, 0.38, 0.029)
      for (let i = 0; i < 7; i++)
        this.box('#bc7950', i * 0.079 - 0.31, 0.42, -0.09, 0.056, 0.035, 0.43)
      for (const z of [-0.235, 0.07])
        this.box(wood, -0.07, 0.396, z, 0.52, 0.036, 0.033)
      for (let i = 0; i < 6; i++) {
        this.add(
          ball,
          greens[i % 3],
          -0.285,
          0.15 + i * 0.062,
          0.056,
          0.161,
          0.18,
          0.14,
        )
        this.add(
          ball,
          '#ea5583',
          -0.27,
          0.18 + i * 0.055,
          0.124,
          0.1,
          0.075,
          0.08,
        )
      }
      this.add(
        trunk,
        '#d86036',
        0.205,
        0.113,
        0.146,
        0.17,
        0.154,
        0.17,
        Math.PI,
      )
      this.add(round, wood, 0.205, 0.226, 0.146, 0.032, 0.14, 0.032)
      this.add(ball, '#799d39', 0.205, 0.346, 0.146, 0.258, 0.235, 0.258)
    })
  }
  plaza(fountain: boolean, paved = true) {
    if (paved)
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          this.box('#f3ddbb', i * 0.33, 0.005, j * 0.33, 0.314, 0.01, 0.314)
    this.fountain = fountain
    if (fountain) {
      this.add(round, '#c7a78a', 0, 0.065, 0, 0.71, 0.118, 0.71)
      this.add(round, cream, 0, 0.128, 0, 0.758, 0.06, 0.758)
      this.add(round, '#50bbbd', 0, 0.161, 0, 0.635, 0.018, 0.635)
      this.add(trunk, cream, 0, 0.225, 0, 0.128, 0.21, 0.128)
      this.add(trunk, cream, 0, 0.341, 0, 0.298, 0.09, 0.298, Math.PI)
      this.add(round, '#45b9bd', 0, 0.39, 0, 0.244, 0.01, 0.244)
      this.add(ball, '#c4fbef', 0, 0.452, 0, 0.083, 0.135, 0.083)
    } else {
      this.add(round, cream, 0, 0.18, 0, 0.29, 0.035, 0.29)
      this.add(round, wood, 0, 0.246, 0, 0.031, 0.48, 0.031)
      for (const s of [-1, 1]) {
        this.box(teal, s * 0.214, 0.106, 0, 0.124, 0.036, 0.136)
        this.box(teal, s * 0.265, 0.148, 0, 0.026, 0.194, 0.142)
      }
      this.add(parasol, '#e85937', 0, 0.497, 0, 0.66, 0.157, 0.66)
      for (let i = 0; i < 12; i += 2) {
        const a = (i * Math.PI) / 6,
          b = a + Math.PI / 6
        const stripe = new T.BufferGeometry()
        stripe.setAttribute(
          'position',
          new T.Float32BufferAttribute(
            [
              0,
              0.577,
              0,
              Math.cos(a) * 0.33,
              0.42,
              Math.sin(a) * 0.33,
              Math.cos(b) * 0.33,
              0.42,
              Math.sin(b) * 0.33,
            ],
            3,
          ),
        )
        stripe.computeVertexNormals()
        this.add(stripe, cream, 0, 0.004, 0, 1, 1, 1)
      }
      this.add(ball, wood, 0, 0.58, 0, 0.041, 0.044, 0.041)
    }
  }
  bridge(axis: number, lamp: boolean) {
    this.local(0, 0, 0, axis === 1 ? 0 : Math.PI / 2, () => {
      this.add(spanStone, '#daaf85', 0, 0, 0, 1, 1, 1)
      for (let i = -5; i <= 5; i++) {
        const x = i / 11,
          y = 0.145 - 0.43 * x * x,
          slope = Math.atan(-0.86 * x)
        this.box(cream, x, y, 0, 0.102, 0.036, 0.44, 0, 0, slope)
        for (const z of [-0.204, 0.204]) {
          this.box(wood, x, y + 0.121, z, 0.105, 0.024, 0.037, 0, 0, slope)
          if (i % 2 === 0) this.box(iron, x, y + 0.066, z, 0.021, 0.122, 0.022)
        }
      }
      if (lamp) {
        this.add(round, iron, 0, 0.355, -0.2, 0.028, 0.415, 0.028)
        this.box('#ffca55', 0, 0.567, -0.2, 0.092, 0.121, 0.092)
        this.add(point, iron, 0, 0.663, -0.2, 0.2, 0.085, 0.2)
        this.box(iron, 0, 0.502, -0.2, 0.118, 0.023, 0.118)
      }
    })
  }
  tower(n: number, beacon: boolean, roof = '#88979d') {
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
      this.box('#f7ead2', 0, h / 2, 0, 0.56, h, 0.56)
      for (const x of [-0.26, 0.26])
        for (const z of [-0.26, 0.26])
          this.box('#fff9eb', x, h / 2, z, 0.065, h, 0.065)
      this.box(cream, 0, h - 0.56, 0, 0.64, 0.073, 0.64)
    }
    for (let i = 0; i < 4; i++)
      this.local(0, 0, 0, (i * Math.PI) / 2, () => {
        if (!beacon) {
          this.add(
            round,
            iron,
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
        if (!beacon) {
          for (const x of [-0.166, 0, 0.166]) {
            this.box('#263745', x, h + 0.221, 0.261, 0.114, 0.355, 0.03)
            this.box('#fff8e5', x + 0.081, h + 0.224, 0.27, 0.041, 0.38, 0.072)
          }
          for (const x of [-0.174, 0.174])
            this.box(
              '#fff9eb',
              x,
              (h - 0.55) / 2,
              0.284,
              0.029,
              h - 0.55,
              0.023,
            )
        }
        for (let j = 0; j < (beacon ? 3 : Math.floor((h - 0.56) / 0.4)); j++)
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
    this.box(beacon ? iron : '#fff8eb', 0, h + 0.44, 0, 0.67, 0.064, 0.67)
    const cap = beacon ? 0.25 : 0.68
    this.add(
      beacon ? spire : point,
      beacon ? '#d84428' : roof,
      0,
      h + 0.47 + cap / 2,
      0,
      beacon ? 0.79 : 0.91,
      cap,
      beacon ? 0.79 : 0.91,
    )
    this.add(round, iron, 0, h + 0.55 + cap, 0, 0.024, 0.24, 0.024)
    this.add(ball, '#ffc258', 0, h + 0.68 + cap, 0, 0.085, 0.085, 0.085)
  }
  path(dx: number, dz: number, start = 0, end = 0) {
    const length = Math.hypot(dx, dz) - start - end
    const count = Math.ceil(length / 0.118)
    this.local(0, 0, 0, Math.atan2(dx, dz), () => {
      for (let j = 0; j < count; j++)
        this.box(
          j % 2 ? '#e8ca9c' : '#f3d9ae',
          0,
          0.006,
          start + ((j + 0.5) * length) / count,
          0.235,
          0.015,
          length / count - 0.004,
        )
    })
  }
  // Cream curbs sit below the asphalt so intersecting pieces join cleanly
  // at corners. Keep doorways connected by the narrower stone paths.
  junction(x: number, z: number) {
    this.add(round, cream, x, 0.004, z, roadWidth, 0.014, roadWidth)
    this.add(
      round,
      '#596977',
      x,
      0.01,
      z,
      roadWidth - 0.1,
      0.012,
      roadWidth - 0.1,
    )
  }
  street(x: number, z: number, { end, via, deadEnd }: Street) {
    const segment = (a: number, b: number, c: number, d: number) => {
      const length = Math.hypot(c - a, d - b)
      this.local(
        (a + c) / 2 - x,
        0,
        (b + d) / 2 - z,
        Math.atan2(c - a, d - b),
        () => {
          this.box(cream, 0, 0.004, 0, roadWidth, 0.014, length)
          this.box('#596977', 0, 0.01, 0, roadWidth - 0.1, 0.012, length)
          for (let z = 0.1; z < length - 0.02; z += 0.37) {
            const dash = Math.min(0.17, length - z)
            this.box(
              '#fff4c1',
              0,
              0.018,
              z + (dash - length) / 2,
              0.025,
              0.003,
              dash,
            )
          }
        },
      )
    }
    if (via) {
      segment(x, z, ...via)
      this.junction(via[0] - x, via[1] - z)
    }
    segment(via?.[0] ?? x, via?.[1] ?? z, ...end)
    if (deadEnd) this.junction(end[0] - x, end[1] - z)
  }
}
export function lot(city: City, x: number, z: number, links?: Street[]) {
  const [kind, n, grove, ground] = city[key(x, z)],
    m = new Model(),
    r = random(x, z)
  if (ground?.link) {
    const { x: u, z: v, angle, length } = ground.link
    const arches = Math.ceil(length / 1.45)
    m.local(u - x, 0, v - z, angle, () => {
      for (let i = 0; i < arches; i++) {
        m.local(((i + 0.5) * length) / arches - length / 2, 0, 0, 0, () => {
          m.frame.scale(new T.Vector3(length / arches, 1, 0.88))
          m.bridge(1, i % 2 === 0)
        })
      }
    })
    return m
  }
  if (ground?.site) {
    const { x: u, z: v, angle, lane, scale = 1 } = ground.site
    if (lane && links) {
      const [a, b] = lane
      m.local(a - x, 0, b - z, 0, () => {
        m.path(u - a, v - b, 0, 0.38 * scale)
        for (const edge of links) m.street(a, b, edge)
        m.junction(0, 0)
      })
    }
    m.local(u - x, 0.025, v - z, angle, () => {
      if (scale !== 1)
        m.frame.scale(new T.Vector3(scale, Math.sqrt(scale), scale))
      // Stone plinth with a short entry walk.
      m.add(round, '#d7b085', 0, -0.088, 0, 0.918, 0.17, 0.918)
      m.add(round, '#f0d2a0', 0, -0.008, 0, 0.9, 0.025, 0.9)
      if (kind === 'Glade') {
        // A shaded bench faces the road, with a clear approach from the walk.
        m.add(round, '#99b953', 0, 0.006, 0, 0.84, 0.019, 0.84)
        m.box('#f1d6a8', 0, 0.018, 0.22, 0.2, 0.012, 0.45)
        m.tree(-0.15, -0.19, 0.86 + r() * 0.23, false, r)
        m.tree(0.22, -0.16, 0.74, true, r)
        for (const side of [-1, 1]) {
          m.box(iron, side * 0.12, 0.066, 0.04, 0.025, 0.11, 0.09)
          m.add(ball, greens[2], side * 0.24, 0.08, 0.2, 0.22, 0.17, 0.2)
          m.add(ball, '#ffb38b', side * 0.24, 0.17, 0.2, 0.08, 0.065, 0.08)
        }
        m.box(wood, 0, 0.12, 0.04, 0.36, 0.038, 0.115)
        m.box(wood, 0, 0.197, -0.016, 0.36, 0.09, 0.027)
        return
      }
      if (kind === 'Fountain' || kind === 'Square') {
        m.plaza(kind === 'Fountain', false)
        return
      }
      m.box(cream, 0, 0.01, 0.385, 0.198, 0.028, 0.142)
      const flowers = random(x + 9, z + 3)
      for (const sign of [-1, 1]) {
        m.add(
          ball,
          greens[sign + 1],
          sign * 0.284,
          0.069,
          0.316,
          0.194,
          0.168,
          0.19,
        )
        m.add(
          ball,
          sign < 0 ? '#ec7583' : '#fff6aa',
          sign * 0.276,
          0.147,
          0.313,
          0.112,
          0.056,
          0.102,
        )
      }
      if (lane && (kind === 'Tower' || flowers() > 0.45)) {
        m.local(-0.29, 0, 0.3, 0, () => {
          m.add(round, iron, 0, 0.222, 0, 0.025, 0.444, 0.025)
          m.box(iron, 0, 0.38, 0, 0.108, 0.022, 0.108)
          m.box('#ffca55', 0, 0.445, 0, 0.082, 0.111, 0.082)
          m.add(point, iron, 0, 0.531, 0, 0.174, 0.064, 0.174)
        })
      }
      if (flowers() > 0.55)
        m.tree(-0.307, -0.281, 0.54 + flowers() * 0.41, true, flowers)
      m.frame.scale(new T.Vector3(0.8, 0.86, 0.8))
      if (kind === 'House') m.house(n, r, 0, 0, true)
      else
        m.tower(
          n,
          false,
          lane ? (r() > 0.45 ? '#377b71' : '#426778') : undefined,
        )
    })
    // Each neighboring pair owns one paved connection. Break paths at water.
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
    ]) {
      const other = city[key(x + dx, z + dz)]?.[3]?.site
      if (!other || lane || other.lane) continue
      const du = other.x - u,
        dv = other.z - v,
        length = Math.hypot(du, dv)
      const steps = Math.ceil(length / 0.07)
      let dry = true
      for (let i = 1; i < steps; i++) {
        if (!groundAt(city, u + (du * i) / steps, v + (dv * i) / steps)) {
          dry = false
          break
        }
      }
      if (!dry) continue
      m.local(u - x, 0, v - z, 0, () =>
        m.path(du, dv, 0.4 * scale, 0.4 * (other.scale ?? 1)),
      )
    }
    return m
  }
  if (kind === 'Bridge') {
    m.bridge(n, (x + z) % 2 === 0)
    return m
  }
  for (const [u, v] of grove?.points ?? []) {
    const seed = random(Math.round(u * 1000), Math.round(v * 1000))
    const slim = seed() > 0.62
    const h = slim ? 0.73 + seed() * 0.56 : 0.47 + seed() * 0.42
    m.local(u - x, 0, v - z, seed() * Math.PI * 2, () => {
      m.tree(0, 0, h, slim, seed)
      m.add(
        ball,
        greens[Math.floor(seed() * greens.length)],
        0.096,
        0.065,
        0.055,
        0.25,
        0.15,
        0.21,
      )
    })
  }
  if (grove?.island || city[key(x, z)][3]) return m
  const park = kind === 'Trees',
    beacon = kind === 'Beacon'
  if (!park) {
    m.box('#bc9979', 0, -0.165, 0, 1, 0.29, 1)
    m.box('#ecd4ad', 0, -0.03, 0, 1, 0.06, 1)
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    const dx = Math.round(Math.sin(a)),
      dz = Math.round(Math.cos(a))
    const neighbor = city[key(x + dx, z + dz)]
    // Retain stonework only along the portions that still face water.
    const exposed = (u: number) =>
      !groundAt(city, x + dx * 0.57 + dz * u, z + dz * 0.57 - dx * u)
    const segments = [-2, -1, 0, 1, 2].filter((j) => exposed(j * 0.2))
    if (!segments.length) continue
    const landing =
      neighbor?.[0] === 'Bridge' && neighbor[1] === (i % 2 ? 1 : 2)
    m.local(0, 0, 0, a, () => {
      for (const j of segments) {
        m.box(cream, j * 0.2, -0.015, 0.487, 0.2, 0.055, 0.077)
        m.box(
          j % 2 ? '#deb994' : '#cba989',
          j * 0.2,
          -0.16,
          0.484,
          0.194,
          0.213,
          0.06,
        )
      }
      if (segments.length !== 5) return
      if ((park || beacon) && !landing)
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
    if (grove?.garden === false) return m
    if (
      !grove &&
      city[key(x - 1, z)]?.[0] === 'Walk' &&
      city[key(x + 1, z)]?.[0] === 'Bridge'
    ) {
      m.box(cream, 0, 0.003, 0, 1, 0.02, 0.29)
      for (const side of [-1, 1]) {
        m.tree(side * 0.21, side * 0.337, side < 0 ? 0.83 : 0.54, true, r)
        m.add(
          ball,
          greens[1],
          -side * 0.22,
          0.091,
          side * 0.36,
          0.36,
          0.22,
          0.27,
        )
      }
      return m
    }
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
    const heightAt = (dx: number) => {
      const lot = city[key(x + dx, z)]
      return lot?.[0] === 'House' && !lot[3] ? lot[1] : 0
    }
    m.house(
      n,
      r,
      heightAt(-1),
      heightAt(1),
      !city[key(x, z + 1)] || city[key(x, z + 1)][0] === 'Square',
    )
    const dock = city[key(x, z + 1)]
    if (
      (!dock ||
        (dock[3] &&
          dock[0] !== 'Bridge' &&
          ![0.6, 0.8, 1, 1.25].some((d) =>
            [-0.2, 0, 0.2].some((u) => groundAt(city, x + u, z + d)),
          ))) &&
      (r() < 0.5 || z === 3)
    ) {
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
    const surrounding = [
      city[key(x + 1, z)],
      city[key(x - 1, z)],
      city[key(x, z + 1)],
      city[key(x, z - 1)],
    ]
    m.plaza(
      surrounding.every(Boolean) &&
        surrounding.filter((t) => t[0] === 'Trees').length >= 2,
    )
  } else if (kind === 'Tower' || beacon) m.tower(n, beacon)
  else campus(m, city, x, z)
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
