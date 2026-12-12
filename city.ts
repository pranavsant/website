export type Kind =
  | 'House'
  | 'Tower'
  | 'Trees'
  | 'Bridge'
  | 'Water'
  | 'Erase'
  | 'Beacon'
  | 'Square'
export type Point = [number, number]
// Painted trees keep exact world coordinates. Old saves without a third field
// still use the original three-tree garden.
export type Grove = { garden: boolean; island?: boolean; points: Point[] }
export type City = Record<string, [Kind, number, Grove?]>
export const key = (x: number, z: number) => x + ',' + z
export function initial() {
  const city: City = {}
  const plan = [
    '  t23t   ',
    ' t2t432t ',
    't22C3t22 ',
    ' 1tS2S1t ',
    ' t21StBBL',
    '   t1t   ',
  ]
  plan.forEach((line, j) =>
    [...line].forEach((v, i) => {
      if (v != ' ')
        city[key(i - 4, j - 2)] = [
          v == 't'
            ? 'Trees'
            : v == 'C'
              ? 'Tower'
              : v == 'B'
                ? 'Bridge'
                : v == 'L'
                  ? 'Beacon'
                  : v == 'S'
                    ? 'Square'
                    : 'House',
          +v || 1,
        ]
    }),
  )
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

export function edit(city: City, id: string, tool: Kind) {
  const next = { ...city },
    old = city[id]
  if (tool === 'Bridge') {
    const span = crossing(city, id)
    if (!span) return
    for (const cell of span.cells) next[cell] = ['Bridge', span.axis]
  } else if (tool === 'Water' || tool === 'Erase') {
    if (!old) return
    if (
      tool === 'Water' ||
      old[0] === 'Square' ||
      old[0] === 'Bridge' ||
      old[2]?.island
    )
      delete next[id]
    else if (old[1] > 1) next[id] = [old[0], old[1] - 1]
    else next[id] = ['Square', 1]
  } else {
    const height = old?.[0] === tool ? old[1] + 1 : 1
    if (height > (tool === 'Trees' ? 1 : tool === 'Tower' ? 4 : 7)) return
    next[id] = [tool, height]
  }
  return next
}

export const gardenOffsets: Point[] = [
  [-0.19, -0.14],
  [0.18, 0.1],
  [-0.21, 0.23],
]
export function brushRadius(tool: Kind, size: number) {
  if (tool === 'Trees') return [0.18, 0.62, 1.12][size]
  if (tool === 'Erase' || tool === 'Water') return [0, 1.08, 1.75][size]
  return 0
}
function inBounds(x: number, z: number) {
  return Math.max(Math.abs(x), Math.abs(z)) <= 14
}

function plant(city: City, x: number, z: number) {
  const a = Math.round(x),
    b = Math.round(z),
    id = key(a, b),
    tile = city[id]
  if (!inBounds(a, b) || (tile && tile[0] !== 'Trees' && tile[0] !== 'Square'))
    return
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
        near[0] !== 'Square' &&
        Math.max(Math.abs(i - x), Math.abs(j - z)) < 0.59
      )
        return
    }
  const grove = tile?.[2] ?? {
    garden: tile?.[0] === 'Trees',
    island: !tile,
    points: [],
  }
  city[id] = ['Trees', 1, { ...grove, points: [...grove.points, [x, z]] }]
  return true
}

// A stroke owns a draft. The caller can publish any intermediate snapshot
// without mutating previous renders, undo history or the saved city.
export class Stroke {
  tool: Kind
  radius: number
  draft: City
  private visited = new Set<string>()
  private lastTree?: Point
  private sequence = 0
  constructor(city: City, tool: Kind, size = 0) {
    this.tool = tool
    this.radius = brushRadius(tool, size)
    this.draft = city
  }
  stamp(id: string, [x, z]: Point) {
    if (this.tool === 'Trees') {
      if (
        this.lastTree &&
        Math.hypot(x - this.lastTree[0], z - this.lastTree[1]) < 0.19
      )
        return
      this.lastTree = [x, z]
      const next = { ...this.draft }
      let changed = plant(next, x, z)
      // Rotate each sunflower pattern along the path to avoid regular rows.
      const phase = this.sequence++ * 1.79
      const count = this.radius < 0.3 ? 0 : Math.ceil(12 * this.radius ** 2)
      for (let i = 1; i <= count; i++) {
        const theta = phase + i * 2.39996,
          r = this.radius * Math.sqrt(i / count)
        if (plant(next, x + r * Math.cos(theta), z + r * Math.sin(theta)))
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
        if (points.length) this.draft[id] = ['Trees', 1, { ...grove, points }]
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
        this.draft = edit(this.draft, cell, this.tool) ?? this.draft
      }
  }
}
