import * as T from 'three'
import type { Model } from './models'
import { key, type City } from './city'

const stone = '#f6e5c5',
  marble = '#fff4dc',
  sandstone = '#d0b594'
const glass = '#374e4f',
  copper = '#29766a',
  navy = '#153e68',
  gold = '#ffb822'
const drum = new T.CylinderGeometry(0.5, 0.5, 1, 16).toNonIndexed()
const dome = new T.DodecahedronGeometry(0.5)
const hip = new T.CylinderGeometry(0.28, 0.5, 1, 4)
  .rotateY(Math.PI / 4)
  .toNonIndexed()

// Classical halls, Doe's two bays and South Hall's brick mansard roof.
function hall(
  m: Model,
  floors: number,
  brick: boolean,
  library: boolean,
  join: number,
) {
  const wall = brick ? '#b95839' : library ? marble : stone
  const roof = brick ? '#4b5663' : '#c85132'
  const h = brick ? 0.79 : library ? 0.86 : 0.64 + (floors - 1) * 0.39
  const w = join ? 0.94 : 0.83
  m.local(join * 0.03, 0, 0, 0, () => {
    m.box(wall, 0, h / 2, 0, w, h, 0.68)
    m.box(sandstone, 0, 0.084, 0, w + 0.028, 0.16, 0.72)
    m.box(marble, 0, h - 0.04, 0, w + 0.044, 0.073, 0.75)
    m.box(sandstone, 0, h - 0.104, 0, w + 0.02, 0.026, 0.705)
    for (let side = 0; side < 4; side++) {
      if ((side === 1 && join === 1) || (side === 3 && join === -1)) continue
      m.local(0, 0, 0, (side * Math.PI) / 2, () => {
        const depth = side % 2 ? w / 2 : 0.34
        const colonnade = library && !(side % 2)
        const count = side % 2 ? 3 : 5
        for (let i = 0; i < count; i++) {
          const x = (i - (count - 1) / 2) * (side % 2 ? 0.195 : w / count)
          const rows = library ? 1 : brick ? 2 : floors + 1
          for (let f = 0; f < rows; f++) {
            const dy = (h - 0.24) / rows
            const y = 0.14 + dy * (f + 0.5)
            m.box(glass, x, y, depth, 0.097, dy * 0.72, 0.026)
            m.box(marble, x, y - dy * 0.37, depth + 0.012, 0.125, 0.021, 0.038)
            m.box(
              '#87aaa9',
              x,
              y + dy * 0.112,
              depth + 0.014,
              0.099,
              0.014,
              0.008,
            )
            if (brick)
              m.box(stone, x, y + dy * 0.36, depth + 0.014, 0.132, 0.028, 0.04)
          }
        }
        if (colonnade) {
          for (let i = -2; i <= 2; i++) {
            const x = (i * w) / 5
            m.add(drum, marble, x, 0.435, 0.404, 0.067, 0.54, 0.067)
            for (const y of [0.183, 0.702])
              m.box(stone, x, y, 0.404, 0.098, 0.066, 0.101)
          }
          m.box(marble, 0, h - 0.06, 0.395, w, 0.112, 0.135)
          for (let j = 0; j < 4; j++)
            m.box(
              stone,
              0,
              0.018 + j * 0.039,
              0.478 - j * 0.026,
              w,
              0.038,
              0.055,
            )
        } else if (!(side % 2)) {
          m.box('#78432b', 0, 0.18, 0.36, 0.135, 0.28, 0.035)
          m.box(marble, 0, 0.33, 0.38, 0.229, 0.037, 0.098)
          for (const s of [-1, 1])
            m.box(stone, s * 0.096, 0.17, 0.38, 0.032, 0.29, 0.048)
          for (let j = 0; j < 3; j++)
            m.box(
              stone,
              0,
              0.02 + j * 0.039,
              0.46 - j * 0.031,
              0.274,
              0.04,
              0.061,
            )
        }
      })
    }
    if (library) {
      m.box(sandstone, 0, h + 0.018, 0, w + 0.035, 0.058, 0.74)
      m.box(marble, 0, h + 0.06, 0, w, 0.059, 0.68)
      m.box('#578a92', join * 0.14, h + 0.098, 0, 0.66, 0.065, 0.39)
      for (let i = -2; i <= 2; i++)
        m.box(stone, join * 0.14 + i * 0.137, h + 0.135, 0, 0.025, 0.022, 0.399)
    } else {
      m.add(hip, roof, 0, h + 0.095, 0, 1.32, 0.204, 1.115)
      m.box(roof, 0, h + 0.2, 0, 0.524, 0.026, 0.446)
      if (!brick) {
        m.box('#e06840', 0, h + 0.221, 0, 0.559, 0.026, 0.468)
        for (const side of [-1, 1]) {
          m.box('#df653c', 0, h + 0.036, side * 0.38, 0.939, 0.024, 0.032)
          m.box('#df653c', side * 0.452, h + 0.036, 0, 0.031, 0.024, 0.772)
        }
      }
      m.box(roof, 0, h + 0.012, 0, 0.935, 0.043, 0.79)
      if (brick) {
        for (const x of [-0.29, 0.29]) {
          m.chimneys.push([x, h + 0.34, -0.17])
          m.box(wall, x, h + 0.16, -0.17, 0.094, 0.32, 0.102)
          m.box(stone, x, h + 0.32, -0.17, 0.113, 0.036, 0.127)
          for (const s of [-1, 1]) {
            m.box(stone, x, h + 0.087, s * 0.309, 0.122, 0.165, 0.099)
            m.box(glass, x, h + 0.082, s * 0.36, 0.063, 0.094, 0.01)
          }
        }
        m.box(wall, 0, h + 0.057, 0.33, 0.252, 0.297, 0.153)
        m.add(hip, roof, 0, h + 0.298, 0.33, 0.42, 0.2, 0.291)
        m.add(
          drum,
          marble,
          0,
          h + 0.096,
          0.416,
          0.093,
          0.022,
          0.093,
          Math.PI / 2,
        )
      }
    }
  })
}

function gate(m: Model) {
  for (const s of [-1, 1]) {
    const x = s * 0.361
    m.box(sandstone, x, 0.23, 0, 0.128, 0.46, 0.151)
    for (const y of [0.051, 0.413, 0.477])
      m.box(stone, x, y, 0, 0.162, 0.056, 0.18)
    m.box(copper, x, 0.53, 0, 0.097, 0.087, 0.097)
    m.add(dome, '#ffca55', x, 0.61, 0, 0.094, 0.106, 0.094)
    m.box(copper, s * 0.465, 0.178, 0, 0.082, 0.304, 0.055)
  }
  // Pierced verdigris arch and center seal.
  for (let i = -7; i <= 7; i++) {
    const x = i * 0.044,
      y = 0.49 - 0.96 * x * x
    for (const offset of [0, 0.081])
      m.box(
        copper,
        x,
        y + offset,
        0,
        0.056,
        0.025,
        0.055,
        0,
        0,
        Math.atan(-1.92 * x),
      )
    m.box(copper, x, y + 0.041, 0, 0.013, 0.085, 0.023)
  }
  m.add(drum, copper, 0, 0.54, 0, 0.159, 0.083, 0.159, Math.PI / 2)
  m.add(drum, gold, 0, 0.54, 0, 0.088, 0.087, 0.088, Math.PI / 2)
}

function planter(m: Model, x: number, z: number) {
  m.box(sandstone, x, 0.046, z, 0.222, 0.087, 0.137)
  for (let i = -1; i <= 1; i++) {
    m.add(
      dome,
      i ? '#659441' : '#437542',
      x + 0.066 * i,
      0.126,
      z,
      0.133,
      0.125,
      0.137,
    )
    m.add(
      dome,
      i ? '#ffc344' : '#fb645d',
      x + 0.071 * i,
      0.183,
      z + 0.024,
      0.064,
      0.062,
      0.057,
    )
  }
}

function plaza(m: Model) {
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++)
      m.box(
        (i + j) % 2 ? '#e5b68a' : '#efc99e',
        i * 0.2,
        0.006,
        j * 0.2,
        0.196,
        0.012,
        0.196,
      )
}
function banner(m: Model, x: number, z: number) {
  m.add(drum, '#254653', x, 0.271, z, 0.021, 0.54, 0.021)
  m.add(dome, '#ffca55', x, 0.55, z, 0.068, 0.078, 0.068)
  m.box(navy, x + 0.066, 0.378, z, 0.133, 0.216, 0.019)
  m.box(gold, x + 0.066, 0.293, z, 0.135, 0.028, 0.021)
  m.box(gold, x + 0.066, 0.398, z, 0.058, 0.058, 0.023, 0, 0, 0.785)
}

// A planted roof and masonry walls conceal the full length of a shuttle.
function garage(m: Model, side: number) {
  m.local(side * 0.145, 0, 0, side > 0 ? 0 : Math.PI, () => {
    m.box('#493d39', 0.312, 0.176, 0, 0.052, 0.35, 0.694)
    for (const s of [-1, 1]) {
      m.box(sandstone, 0, 0.184, s * 0.316, 0.678, 0.354, 0.048)
      m.box(stone, -0.318, 0.177, s * 0.316, 0.083, 0.352, 0.075)
      m.box('#ffca55', -0.366, 0.215, s * 0.31, 0.026, 0.087, 0.039)
      for (const x of [-0.19, 0, 0.19])
        m.box(stone, x, 0.162, s * 0.343, 0.033, 0.309, 0.015)
    }
    m.box(stone, 0, 0.345, 0, 0.72, 0.069, 0.749)
    m.box(navy, -0.363, 0.328, 0, 0.02, 0.062, 0.461)
    m.box('#77a34d', 0, 0.391, 0, 0.63, 0.04, 0.66)
    for (const x of [-0.218, 0, 0.218])
      for (const z of [-0.203, 0, 0.203]) {
        m.add(
          dome,
          x === 0 ? '#69913f' : '#508145',
          x,
          0.433,
          z,
          0.253,
          0.155,
          0.241,
        )
        if (z === 0) m.add(dome, gold, x, 0.489, z, 0.084, 0.069, 0.085)
      }
  })
}

// Paint a single handwritten word across four independently editable lots.
// Each patch samples its own quadrant of the same mipmapped texture.
function fieldPaint() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  // Keep the baseline parallel to the yard lines. The camera supplies the perspective.
  ctx.translate(256, 238)
  ctx.scale(0.86, 0.86)
  ctx.translate(-221, -137)
  ctx.lineJoin = ctx.lineCap = 'round'
  const cal = new Path2D(
    'M157 96 C194 8 69 11 44 128 C20 250 119 263 182 167 ' +
      'M270 138 C247 88 178 126 181 198 C184 255 254 230 275 119 ' +
      'C253 238 285 273 358 116 C399 15 350 7 333 98 Q302 307 400 177',
  )
  ctx.strokeStyle = '#082855'
  ctx.lineWidth = 48
  ctx.stroke(cal)
  ctx.strokeStyle = '#ffcb28'
  ctx.lineWidth = 26
  ctx.stroke(cal)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.MeshStandardMaterial({
    map,
    transparent: true,
    depthWrite: false,
  })
}
let paint: T.MeshStandardMaterial | undefined
const patches = new Map<string, T.PlaneGeometry>()
export function midfield(x: number, z: number) {
  const id = key(x, z)
  let patch = patches.get(id)
  if (!patch) {
    patch = new T.PlaneGeometry(0.56, 0.56).rotateX(-Math.PI / 2)
    const uv = patch.getAttribute('uv')
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (uv.getX(i) + x - 3) / 2, (uv.getY(i) - z) / 2)
    patch.translate((3.5 - x) * 0.44, 0.035, (-0.5 - z) * 0.44)
    patches.set(id, patch)
  }
  const mark = new T.Mesh(patch, (paint ??= fieldPaint()))
  mark.receiveShadow = true
  return mark
}

// Each quarter of Memorial Stadium belongs to its own editable lot.
function stadium(m: Model, sx: number, sz: number) {
  m.local(sx * 0.5, 0, sz * 0.5, 0, () => {
    m.box('#69974f', -sx * 0.5, 0.009, -sz * 0.5, 1, 0.018, 1)
    for (let i = 0; i < 6; i++) {
      const z = -sz * (i + 0.5) * 0.115
      m.box(
        i % 2 ? '#529457' : '#64a355',
        -sx * 0.304,
        0.022,
        z,
        0.608,
        0.01,
        0.115,
      )
      m.box(
        marble,
        -sx * 0.304,
        0.029,
        -sz * (i + 1) * 0.115,
        0.608,
        0.006,
        0.012,
      )
    }
    m.box(navy, -sx * 0.304, 0.024, -sz * 0.75, 0.608, 0.012, 0.112)
    m.box(marble, -sx * 0.59, 0.029, -sz * 0.35, 0.013, 0.006, 0.7)
    // Goalposts stand just beyond the end zones.
    m.box(gold, -sx * 0.008, 0.119, -sz * 0.8, 0.016, 0.218, 0.019)
    m.box(gold, -sx * 0.069, 0.212, -sz * 0.8, 0.14, 0.018, 0.019)
    m.box(gold, -sx * 0.136, 0.293, -sz * 0.8, 0.017, 0.17, 0.019)
    for (let i = 0; i < 15; i++) {
      const a = ((i + 0.5) * Math.PI) / 30
      const u = -sx * Math.sin(a),
        v = -sz * Math.cos(a)
      m.local(0, 0, 0, Math.atan2(u, v), () => {
        m.box(sandstone, 0, 0.158, 0.892, 0.101, 0.307, 0.119)
        m.box(stone, 0, 0.309, 0.9, 0.106, 0.054, 0.132)
        m.box(glass, 0, 0.15, 0.955, 0.054, 0.177, 0.013)
        m.box(marble, 0, 0.248, 0.962, 0.066, 0.021, 0.022)
        for (let j = 0; j < 4; j++) {
          const h = 0.083 + j * 0.065
          m.box(
            i % 5 === 2 ? stone : j === 3 ? navy : '#91a6b4',
            0,
            h / 2,
            0.699 + j * 0.047,
            0.093,
            h,
            0.055,
          )
        }
      })
    }
  })
}

export function campus(m: Model, city: City, x: number, z: number) {
  const [kind, n] = city[key(x, z)]
  switch (kind) {
    case 'Hall':
    case 'SouthHall':
    case 'Library': {
      const join =
        kind === 'Library'
          ? city[key(x + 1, z)]?.[0] === 'Library'
            ? 1
            : city[key(x - 1, z)]?.[0] === 'Library'
              ? -1
              : 0
          : 0
      hall(m, n, kind === 'SouthHall', kind === 'Library', join)
      break
    }
    case 'Stadium':
      stadium(m, x === 3 ? 1 : -1, z === -1 ? 1 : -1)
      break
    case 'Gate':
      plaza(m)
      gate(m)
      for (const s of [-1, 1]) planter(m, s * 0.36, 0.167)
      break
    case 'Plaza':
      plaza(m)
      for (const s of [-1, 1]) {
        banner(m, s * 0.36 - 0.057, -0.31)
        m.box('#b47644', s * 0.379, 0.093, 0.105, 0.104, 0.04, 0.347)
        for (const i of [-1, 1])
          m.box(
            '#35464a',
            s * 0.379,
            0.053,
            0.105 + i * 0.124,
            0.069,
            0.091,
            0.041,
          )
      }
      break
    case 'Fountain':
      m.plaza(true)
      break
    case 'Glade':
    case 'Walk': {
      m.box('#8bb04e', 0, 0.002, 0, 1, 0.009, 1)
      const vertical = x === -1 || x === 0
      m.box(
        stone,
        0,
        0.009,
        0,
        vertical ? 0.341 : 1,
        0.011,
        vertical ? 1 : 0.231,
      )
      if (kind === 'Glade' && z === -2) {
        m.box(stone, 0, 0.008, 0.423, 1, 0.011, 0.154)
        m.box(stone, 0, 0.008, -0.423, 1, 0.011, 0.154)
      }
      if (z === 0 && x !== -1) {
        planter(m, 0.274, 0.332)
        planter(m, -0.274, 0.332)
      }
      if (z === 0) m.box(stone, 0, 0.012, 0, 1, 0.01, 0.32)
      if (kind === 'Walk' && (x === -3 || x === 1 || z === -1 || z === 1))
        banner(m, -0.37, -0.34)
      break
    }
    case 'Road':
      m.box('#62717c', 0, 0.01, 0, 1, 0.02, 0.64)
      for (const side of [-1, 1]) {
        m.box(stone, 0, 0.025, side * 0.341, 1, 0.044, 0.044)
        m.box('#fff4c1', side * 0.25, 0.023, 0, 0.232, 0.005, 0.019)
      }
      for (const side of [-1, 1]) {
        if (
          city[key(x + side, z)]?.[0] !== 'Road' &&
          city[key(x - side, z)]?.[0] === 'Road'
        )
          garage(m, side)
      }
      if (x === 0) {
        m.add(drum, navy, 0.111, 0.177, -0.34, 0.019, 0.319, 0.019)
        m.box(navy, 0.111, 0.33, -0.34, 0.145, 0.122, 0.034)
        m.box(gold, 0.111, 0.334, -0.34, 0.099, 0.048, 0.039)
      }
      if (x === -1 && !city[key(x, z + 1)]) {
        // The ferry landing is flush with the south sidewalk.
        for (let j = 0; j < 6; j++) {
          m.box(
            j % 2 ? '#b77950' : '#d49961',
            0,
            -0.018,
            0.527 + j * 0.084,
            0.45,
            0.055,
            0.078,
          )
        }
        for (const u of [-0.193, 0.193])
          for (const v of [0.56, 0.931]) {
            m.add(drum, '#775038', u, -0.099, v, 0.049, 0.369, 0.049)
            m.add(drum, marble, u, 0.087, v, 0.053, 0.024, 0.053)
          }
      }
      if (x === -1)
        for (let i = -3; i <= 3; i++)
          m.box(marble, 0, 0.027, i * 0.083, 0.221, 0.006, 0.046)
      break
  }
}
