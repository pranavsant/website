export type Kind =
  | 'Land'
  | 'House'
  | 'Tower'
  | 'Trees'
  | 'Bridge'
  | 'Water'
  | 'Erase'
  | 'Beacon'
  | 'Square'
  | 'Hall'
  | 'SouthHall'
  | 'Library'
  | 'Stadium'
  | 'Gate'
  | 'Glade'
  | 'Walk'
  | 'Fountain'
  | 'Road'
  | 'Plaza'
export type Point = [number, number]
// Painted trees keep exact world coordinates. Old saves without a third field
// still use the original three-tree garden.
export type Grove = { garden: boolean; island?: boolean; points: Point[] }
// A painted street meets the front walk at lane. Individual lots can
// still face the water, including those in older saves.
export type Site = {
  x: number
  z: number
  angle: number
  scale?: number
  lane?: Point
  // A drag may end between lots. Store only the tip, then recheck the
  // ground whenever paths are rebuilt (including after a canal cut).
  end?: Point
}
export type Link = Site & { length: number }
export type Ground = { rows: number[]; site?: Site; link?: Link }
export type City = Record<string, [Kind, number, (Grove | null)?, Ground?]>
export const key = (x: number, z: number) => x + ',' + z
export function initial() {
  const city: City = {}
  // North is -z. Sather Road links the glade, Doe and the Campanile
  // to the gate and Sproul Plaza. Bancroft runs along the south shore.
  const legend: Record<string, City[string]> = {
    t: ['Trees', 1],
    H: ['Hall', 1],
    E: ['Hall', 2],
    V: ['SouthHall', 1],
    D: ['Library', 1],
    C: ['Tower', 2],
    F: ['Fountain', 1],
    g: ['Glade', 1],
    w: ['Walk', 1],
    G: ['Gate', 1],
    P: ['Plaza', 1],
    S: ['Stadium', 1],
    B: ['Bridge', 1],
    L: ['Beacon', 1],
    r: ['Road', 1],
    h: ['House', 2],
    k: ['Square', 1],
  }
  const plan = [
    '  tHEtHt ',
    ' tHggwFHt',
    'tHDDwEhSS',
    'twwwCwgSS',
    ' tHwVFt  ',
    ' tHGwtBBL',
    '  kPHt   ',
    '  rrrr   ',
  ]
  plan.forEach((line, j) =>
    [...line].forEach((v, i) => {
      if (v !== ' ') city[key(i - 4, j - 3)] = [...legend[v]]
    }),
  )
  return city
}
// Each row stores 16 sub-tile samples in a bit mask. Updating a brush
// copies only touched masks so previous strokes remain safe to undo.
export const resolution = 16
export function groundAt(city: City, x: number, z: number) {
  const a = Math.round(x),
    b = Math.round(z)
  const tile = city[key(a, b)]
  const rows = tile?.[3]?.rows
  if (!rows) return !!tile && tile[0] !== 'Bridge' && !tile[2]?.island
  const u = Math.floor((x - a + 0.5) * resolution),
    v = Math.floor((z - b + 0.5) * resolution)
  return !!(rows[v] & (1 << u))
}
const radial = Array.from({ length: 24 }, (_, i) => [
  Math.sin((i * Math.PI) / 12),
  Math.cos((i * Math.PI) / 12),
])
// Look for a dry footprint in the selected parcel. For an exposed lot,
// the weighted direction of nearby water is the front of the house.
export function buildingSite(
  city: City,
  id: string,
  point: Point,
  options: {
    scale?: number
    allowFooting?: boolean
    accepts?: (x: number, z: number) => boolean
  } = {},
): Site | undefined {
  const { scale = 1, accepts, allowFooting } = options
  const [a, b] = id.split(',').map(Number)
  const neighbors: Site[] = []
  for (let dx = -1; dx <= 1; dx++)
    for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue
      const other = city[key(a + dx, b + dz)]
      if (other?.[3]?.site) neighbors.push(other[3].site)
      else if (other && !other[3] && other[0] !== 'Trees')
        neighbors.push({ x: a + dx, z: b + dz, angle: 0 })
    }
  let best: Point | undefined,
    score = Infinity
  function consider(x: number, z: number) {
    if (Math.abs(a - x) > 0.47 || Math.abs(b - z) > 0.47) return
    const distance = Math.hypot(x - point[0], z - point[1])
    if (distance >= score || (!allowFooting && !groundAt(city, x, z))) return
    if (accepts && !accepts(x, z)) return
    if (
      neighbors.some(
        (s) => Math.hypot(s.x - x, s.z - z) < 0.49 * (scale + (s.scale ?? 1)),
      )
    )
      return
    const radius = 0.45 * scale
    const supported = ([dx, dz]: number[]) =>
      groundAt(city, x + dx * radius, z + dz * radius)
    // An infill footing can overhang the shore but must touch the bank.
    if (allowFooting) {
      if (
        !inBounds(
          Math.round(Math.abs(x) + radius),
          Math.round(Math.abs(z) + radius),
        )
      )
        return
      if (!radial.some(supported)) return
    } else if (!radial.every(supported)) return
    best = [x, z]
    score = distance
  }
  consider(...point)
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j <= 4; j++) consider(a + i * 0.11, b + j * 0.11)
  if (!best) return
  const [x, z] = best
  let sx = 0,
    sz = 0
  for (const [dx, dz] of radial) {
    for (let r = 0.5; r <= 1.75; r += 0.125) {
      const px = x + dx * r,
        pz = z + dz * r
      if (groundAt(city, px, pz)) continue
      sx += dx * (1.85 - r)
      sz += dz * (1.85 - r)
      break
    }
  }
  const angle =
    Math.hypot(sx, sz) > 1 ? Math.atan2(sx, sz) : (neighbors[0]?.angle ?? 0)
  return scale === 1 ? { x, z, angle } : { x, z, angle, scale }
}

export function sculpt(
  city: City,
  x: number,
  z: number,
  radius: number,
  add: boolean,
  ownDraft = false,
) {
  let next = city
  for (let a = Math.round(x - radius); a <= Math.round(x + radius); a++) {
    for (let b = Math.round(z - radius); b <= Math.round(z + radius); b++) {
      if (!inBounds(a, b)) continue
      const id = key(a, b),
        tile = city[id]
      if (!tile && !add) continue
      if (tile && !tile[3]) {
        if (tile[0] === 'Bridge') {
          if (!add || ownDraft) continue
        } else if (add) continue
        // A grazing stroke should not knock down the next row of houses.
        if (
          !add &&
          tile[0] !== 'Trees' &&
          Math.hypot(x - a, z - b) > radius + 0.42
        )
          continue
      }
      const rows = tile?.[3]?.rows.length
        ? tile[3].rows.slice()
        : Array<number>(resolution).fill(
            tile && !tile[3] && tile[0] !== 'Bridge'
              ? (1 << resolution) - 1
              : 0,
          )
      let changed = false
      for (let v = 0; v < resolution; v++) {
        const dz = b - 0.5 + (v + 0.5) / resolution - z
        const width = radius * radius - dz * dz
        if (width <= 0) continue
        const half = Math.sqrt(width)
        const lo = Math.max(
          0,
          Math.ceil((x - a + 0.5 - half) * resolution - 0.5),
        )
        const hi = Math.min(
          resolution,
          Math.floor((x - a + 0.5 + half) * resolution - 0.5) + 1,
        )
        if (hi <= lo) continue
        const bits = (1 << hi) - (1 << lo)
        const value = add ? rows[v] | bits : rows[v] & ~bits
        if (rows[v] !== value) {
          rows[v] = value
          changed = true
        }
      }
      if (!changed) continue
      if (!ownDraft && next === city) next = { ...city }
      if (!rows.some(Boolean)) {
        delete next[id]
        continue
      }
      const ground = { ...tile?.[3], rows }
      if (ground.link) {
        next[id] = ['Bridge', 1, null, ground]
        continue
      }
      if (ground.site && tile) {
        const { x: u, z: v } = ground.site
        if (
          add ||
          Math.hypot(x - u, z - v) > radius + 0.44 * (ground.site.scale ?? 1)
        ) {
          next[id] = [tile[0], tile[1], null, ground]
          continue
        }
        delete ground.site
      }
      const trees = tile?.[2]?.points ?? []
      const garden = tile?.[0] === 'Trees' && tile[2]?.garden !== false
      const originals = garden
        ? gardenOffsets.map(([u, v]): Point => [u + a, v + b])
        : []
      const points = [...trees, ...originals].filter(
        ([u, v]) => add || Math.hypot(u - x, v - z) > radius + 0.09,
      )
      if (points?.length)
        next[id] = ['Trees', 1, { garden: false, points }, ground]
      else next[id] = ['Land', 1, null, ground]
    }
  }
  return next
}

// Freehand trees bring a small bank with them. Rasterize connected groves
// only when a terrain brush touches them, so erasing a distant tree still
// removes its own little island. The renderer uses the same operation.
export function withTreeBanks(city: City, x = 0, z = 0, radius = Infinity) {
  const banks = new Set<string>()
  for (const [id, tile] of Object.entries(city)) {
    const grove = tile[2]
    if (
      grove?.island &&
      grove.points.some(([u, v]) => Math.hypot(u - x, v - z) <= radius + 0.46)
    )
      banks.add(id)
  }
  if (!banks.size) return city
  // Include adjacent grove tiles whose banks cross into the affected cells.
  for (const id of banks) {
    const [a, b] = id.split(',').map(Number)
    for (let i = a - 1; i <= a + 1; i++)
      for (let j = b - 1; j <= b + 1; j++) {
        const k = key(i, j)
        if (city[k]?.[2]?.island) banks.add(k)
      }
  }
  const next = { ...city }
  for (const id of banks) delete next[id]
  for (const id of banks)
    for (const [u, v] of city[id][2]!.points) {
      joinShore(next, u, v, 0.46, true)
      sculpt(next, u, v, 0.46, true, true)
    }
  for (const id of banks) {
    const { points } = city[id][2]!
    next[id] = ['Trees', 1, { points, garden: false }, next[id][3]]
  }
  return next
}

// Find the narrowest dry-to-dry crossing through the pointer. Extend the
// deck a little beyond each waterline so both ends rest on the bank.
export function canalLink(city: City, id: string, [x, z]: Point) {
  if ((city[id] && city[id][0] !== 'Land') || groundAt(city, x, z)) return
  let best: Link | undefined
  for (let i = 0; i < 12; i++) {
    const [dx, dz] = radial[i]
    function bank(sign: number) {
      for (let d = 1 / resolution; d <= 5; d += 1 / resolution) {
        const u = x + dx * sign * d,
          v = z + dz * sign * d
        const tile = city[key(Math.round(u), Math.round(v))]
        if (!tile) continue
        if (!tile[3] || tile[0] === 'Bridge') return Infinity
        // Check the deck width, not just the centerline, at each landing.
        if (
          !groundAt(city, u, v) ||
          !groundAt(city, u + 0.15 * dz, v - 0.15 * dx) ||
          !groundAt(city, u - 0.15 * dz, v + 0.15 * dx)
        )
          continue
        const landing = d + 0.14
        const endX = x + dx * sign * landing,
          endZ = z + dz * sign * landing
        if (!groundAt(city, endX, endZ)) return Infinity
        const house = city[key(Math.round(endX), Math.round(endZ))]?.[3]?.site
        if (house && Math.hypot(house.x - endX, house.z - endZ) < 0.47)
          return Infinity
        return landing
      }
      return Infinity
    }
    const left = bank(-1),
      right = bank(1),
      length = left + right
    if (length > 5.3 || length < 0.6 || length >= (best?.length ?? Infinity))
      continue
    best = {
      x: x + (dx * (right - left)) / 2,
      z: z + (dz * (right - left)) / 2,
      length,
      angle: Math.atan2(-dz, dx),
    }
  }
  return best
}
function removeLink(city: City, id: string) {
  const rows = city[id][3]!.rows
  const next = { ...city }
  if (rows.some(Boolean)) next[id] = ['Land', 1, null, { rows }]
  else delete next[id]
  return next
}
// A bank may be several lots from the tap that placed the span.
function trimCrossings(city: City) {
  for (const [id, tile] of Object.entries(city)) {
    const span = tile[3]?.link
    if (!span) continue
    const dx = (Math.cos(span.angle) * span.length) / 2,
      dz = (-Math.sin(span.angle) * span.length) / 2
    if (
      !groundAt(city, span.x - dx, span.z - dz) ||
      !groundAt(city, span.x + dx, span.z + dz) ||
      groundAt(city, span.x, span.z)
    )
      city = removeLink(city, id)
  }
  return city
}
// Bridge tiles store their axis in the second field (1 = east-west, 2 = north-south).
// A pier on the same axis can serve as the landing of a new span.
export function crossing(city: City, id: string) {
  if (city[id]) return
  const [x, z] = id.split(',').map(Number)
  const limit = 5
  let best: { axis: number; cells: string[] } | undefined
  for (const axis of [1, 2]) {
    const at = (i: number) => (axis === 1 ? key(x + i, z) : key(x, z + i))
    const shore = (step: number) => {
      for (let d = 1; d <= limit; d++) {
        const tile = city[at(d * step)]
        if (tile?.[3]) return Infinity
        if (tile) return tile[0] !== 'Bridge' || tile[1] === axis ? d : Infinity
      }
      return Infinity
    }
    const left = shore(-1)
    const length = left + shore(1) - 1
    if (length > limit || length >= (best?.cells.length ?? Infinity)) continue
    best = { axis, cells: Array.from({ length }, (_, i) => at(i + 1 - left)) }
  }
  return best
}

export const levelLimits: Partial<Record<Kind, number>> = {
  House: 7,
  Tower: 4,
}
export function edit(city: City, id: string, tool: Kind, point?: Point) {
  const next = { ...city },
    old = city[id]
  if (old?.[3]?.link) {
    if (tool === 'Erase' || tool === 'Water') return removeLink(city, id)
    return
  }
  if (tool === 'Erase' && old?.[3] && old[0] !== 'Land') {
    next[id] =
      old[1] > 1
        ? [old[0], old[1] - 1, old[2], old[3]]
        : ['Land', 1, null, { rows: old[3].rows }]
  } else if (tool === 'Bridge') {
    const link = point && canalLink(city, id, point)
    if (link) {
      next[id] = ['Bridge', 1, null, { rows: old?.[3]?.rows ?? [], link }]
      return next
    }
    const span = crossing(city, id)
    if (!span) return
    for (const cell of span.cells) next[cell] = ['Bridge', span.axis]
  } else if (tool === 'Water' || tool === 'Erase') {
    if (!old) return
    if (
      tool === 'Water' ||
      old[0] === 'Land' ||
      old[0] === 'Square' ||
      old[0] === 'Bridge' ||
      old[2]?.island
    )
      delete next[id]
    else if (old[1] > 1) next[id] = [old[0], old[1] - 1]
    else next[id] = ['Square', 1]
  } else {
    const limit = levelLimits[tool]
    const height =
      old?.[0] !== tool ? 1 : limit ? (old[1] % limit) + 1 : old[1] + 1
    if (!limit && height > (tool === 'Trees' ? 1 : 7)) return
    if (old?.[3] && limit) {
      const site =
        old[3].site ??
        buildingSite(city, id, point ?? (id.split(',').map(Number) as Point))
      if (!site) return
      next[id] = [tool, height, null, { ...old[3], site }]
    } else next[id] = [tool, height]
  }
  return next
}

export const gardenOffsets: Point[] = [
  [-0.19, -0.14],
  [0.18, 0.1],
  [-0.21, 0.23],
]
export function brushRadius(tool: Kind, size: number) {
  if (tool === 'Land') return [0.55, 1.12, 1.85][size]
  if (tool === 'Water') return [0.34, 0.67, 1.16][size]
  if (tool === 'Trees') return [0.18, 0.62, 1.12][size]
  if (tool === 'Erase') return [0, 1.08, 1.75][size]
  return 0
}
function inBounds(x: number, z: number) {
  return Math.max(Math.abs(x), Math.abs(z)) <= 14
}

export function plant(city: City, x: number, z: number, growBank = false) {
  const a = Math.round(x),
    b = Math.round(z),
    id = key(a, b),
    tile = city[id]
  if (
    !inBounds(a, b) ||
    tile?.[3]?.site ||
    (tile &&
      tile[0] !== 'Land' &&
      tile[0] !== 'Trees' &&
      tile[0] !== 'Square' &&
      tile[0] !== 'Glade')
  )
    return
  const needsBank =
    tile?.[3] &&
    (!groundAt(city, x, z) ||
      ![
        [0.1, 0],
        [-0.1, 0],
        [0, 0.1],
        [0, -0.1],
      ].every(([dx, dz]) => groundAt(city, x + dx, z + dz)))
  if (needsBank && !growBank) return
  // Look across tile edges too, so a stroke crossing a seam stays evenly spaced.
  for (let i = a - 1; i <= a + 1; i++)
    for (let j = b - 1; j <= b + 1; j++) {
      const near = city[key(i, j)]
      if (!near) continue
      if (near[0] === 'Trees') {
        if (
          near[2]?.garden !== false &&
          gardenOffsets.some(
            ([u, v]) => Math.hypot(x - i - u, z - j - v) < 0.36,
          )
        )
          return
        if (near[2]?.points.some(([u, v]) => Math.hypot(x - u, z - v) < 0.36))
          return
      } else if (
        near[0] !== 'Land' &&
        near[0] !== 'Square' &&
        near[0] !== 'Glade' &&
        Math.max(Math.abs(i - x), Math.abs(j - z)) < 0.59
      )
        return
    }
  // A partially painted parcel can contain open water as well as soil.
  // Grow only after spacing checks, so rejected stamps leave no land.
  if (needsBank) {
    joinShore(city, x, z, 0.46, true)
    sculpt(city, x, z, 0.46, true, true)
  }
  const grove = tile?.[2] ?? {
    garden: tile?.[0] === 'Trees',
    island: !tile,
    points: [],
  }
  const planted: Grove = { ...grove, points: [...grove.points, [x, z]] }
  const ground = city[id]?.[3]
  city[id] = ground ? ['Trees', 1, planted, ground] : ['Trees', 1, planted]
  return true
}

// Catch a narrow seam when starting just off a painted shore. Search
// before adding the new stamp, so it cannot snap back to itself.
function joinShore(
  city: City,
  x: number,
  z: number,
  radius: number,
  ownDraft = false,
) {
  if (groundAt(city, x, z)) return city
  for (let d = 0.1; d <= radius + 0.28; d += 0.1) {
    for (const [dx, dz] of radial) {
      const u = x + dx * d,
        v = z + dz * d
      if (!groundAt(city, u, v)) continue
      if (d < radius - 0.14 || !city[key(Math.round(u), Math.round(v))]?.[3])
        return city
      return sculpt(city, u, v, 0.48, true, ownDraft)
    }
  }
  return city
}

// A stroke owns a draft. The caller can publish any intermediate snapshot
// without mutating previous renders, undo history or the saved city.
export class Stroke {
  tool: Kind
  radius: number
  draft: City
  private visited = new Set<string>()
  private started = false
  private lastTree?: Point
  private sequence = 0
  constructor(city: City, tool: Kind, size = 0) {
    this.tool = tool
    this.radius = brushRadius(tool, size)
    this.draft = city
  }
  stamp(id: string, [x, z]: Point) {
    if (this.tool === 'Land' || this.tool === 'Water') {
      const before = this.draft
      const old = before[id]
      const add = this.tool === 'Land'
      if (!add && old?.[0] === 'Bridge') {
        this.draft = edit(before, id, 'Water')!
        return
      }
      // A freestanding pier has no surrounding bank to carve into.
      if (!add && old && !old[3] && !old[2]?.island) {
        const [a, b] = id.split(',').map(Number)
        if (
          ![key(a + 1, b), key(a - 1, b), key(a, b + 1), key(a, b - 1)].some(
            (k) => before[k],
          )
        ) {
          this.draft = edit(before, id, 'Water')!
          return
        }
      }
      const land = withTreeBanks(before, x, z, this.radius)
      const joined =
        add && !this.started ? joinShore(land, x, z, this.radius) : land
      this.started = true
      const shaped = sculpt(joined, x, z, this.radius, add)
      if (shaped !== land) this.draft = shaped
      if (this.draft !== before) this.draft = trimCrossings(this.draft)
      return
    }
    if (this.tool === 'Trees') {
      if (
        this.lastTree &&
        Math.hypot(x - this.lastTree[0], z - this.lastTree[1]) < 0.19
      )
        return
      this.lastTree = [x, z]
      const next = { ...this.draft }
      let changed = plant(next, x, z, true)
      // Rotate each sunflower pattern along the path to avoid regular rows.
      const phase = this.sequence++ * 1.79
      const count = this.radius < 0.3 ? 0 : Math.ceil(12 * this.radius ** 2)
      for (let i = 1; i <= count; i++) {
        const theta = phase + i * 2.39996,
          r = this.radius * Math.sqrt(i / count)
        if (plant(next, x + r * Math.cos(theta), z + r * Math.sin(theta), true))
          changed = true
      }
      if (changed) this.draft = next
      return
    }
    // Fine erasing removes the nearest painted tree, even when multiple
    // trunks share the same storage cell. Never peel off a second layer.
    if (this.tool === 'Erase' && !this.radius) {
      const tile = this.draft[id]
      const grove = tile?.[2]
      if (grove?.points.length) {
        this.visited.add(id)
        const points = grove.points.filter(
          ([u, v]) => Math.hypot(x - u, z - v) > 0.3,
        )
        if (points.length === grove.points.length) return
        this.draft = { ...this.draft }
        if (tile[3])
          this.draft[id] = points.length
            ? ['Trees', 1, { ...grove, points }, tile[3]]
            : ['Land', 1, null, tile[3]]
        else if (points.length)
          this.draft[id] = ['Trees', 1, { ...grove, points }]
        else if (grove.island) delete this.draft[id]
        else this.draft[id] = grove.garden ? ['Trees', 1] : ['Square', 1]
        return
      }
    }
    const [a, b] = id.split(',').map(Number)
    const range = Math.floor(this.radius)
    for (let dx = -range; dx <= range; dx++)
      for (let dz = -range; dz <= range; dz++) {
        if (Math.hypot(dx, dz) > this.radius || !inBounds(a + dx, b + dz))
          continue
        const cell = key(a + dx, b + dz)
        if (this.visited.has(cell)) continue
        this.visited.add(cell)
        const prior = this.draft[cell]
        // Only a deliberate tap may wrap a finished building back to level 1.
        if (prior?.[0] === this.tool && prior[1] === levelLimits[this.tool])
          continue
        this.draft = edit(this.draft, cell, this.tool, [x, z]) ?? this.draft
        if (prior?.[3] && !this.draft[cell])
          this.draft = trimCrossings(this.draft)
      }
  }
}
