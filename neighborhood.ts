import {
  buildingSite,
  groundAt,
  key,
  plant,
  resolution,
  sculpt,
  type City,
  type Kind,
  type Link,
  type Point,
  type Site,
} from './city.ts'
import { sequence } from './motion.ts'

const parcel = (x: number, z: number) => key(Math.round(x), Math.round(z))
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

function nearDeck(span: Link, x: number, z: number, margin: number) {
  const u = x - span.x,
    v = z - span.z
  const c = Math.cos(span.angle),
    s = Math.sin(span.angle)
  return (
    Math.abs(u * c - v * s) < span.length / 2 + margin &&
    Math.abs(u * s + v * c) < 0.2 + margin
  )
}

// Test the width of the paving too. A canal cut later can break a street
// without disturbing the lots or leaving stepping stones over the water.
function dry(city: City, a: Point, b: Point) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1]
  const length = Math.hypot(dx, dz)
  if (!length) return false
  const steps = Math.ceil(length * resolution)
  for (let i = 0; i <= steps; i++) {
    const x = a[0] + (dx * i) / steps,
      z = a[1] + (dz * i) / steps
    const trunk = city[parcel(x, z)]?.[2]?.points
    if (trunk?.some(([u, v]) => Math.hypot(x - u, z - v) < 0.15)) return false
    for (const side of [-0.11, 0, 0.11]) {
      const u = x + (side * dz) / length,
        v = z - (side * dx) / length
      if (!groundAt(city, u, v) || !city[parcel(u, v)][3]) return false
    }
  }
  return true
}

export type Street = { end: Point; via?: Point }
export type Streets = Map<string, Street[]>

// At a tight turn, take the paving around the inside cottage. The same
// elbow is used for the visible path and for the pedestrians' route.
function street(
  city: City,
  sites: Site[],
  a: Point,
  b: Point,
): Street | undefined {
  const d = distance(a, b)
  if (!d || d > 2.25) return
  // Drop the long side of a triangle to avoid paving across every bend.
  if (
    sites.some(
      ({ lane }) => lane && distance(a, lane) < d && distance(b, lane) < d,
    )
  )
    return
  function clear(p: Point, q: Point) {
    const length = distance(p, q)
    const dx = (q[0] - p[0]) / length,
      dz = (q[1] - p[1]) / length
    for (const { x, z } of sites) {
      const along = Math.max(
        0,
        Math.min(length, (x - p[0]) * dx + (z - p[1]) * dz),
      )
      if (Math.hypot(x - p[0] - along * dx, z - p[1] - along * dz) < 0.49)
        return false
    }
    return dry(city, p, q)
  }
  if (clear(a, b)) return { end: b }
  for (const offset of [0.32, -0.32, 0.59, -0.59, 0.82, -0.82]) {
    const via: Point = [
      (a[0] + b[0]) / 2 + ((b[1] - a[1]) * offset) / d,
      (a[1] + b[1]) / 2 - ((b[0] - a[0]) * offset) / d,
    ]
    if (clear(a, via) && clear(via, b)) return { end: b, via }
  }
}

// Join nearby porches, including different strokes that meet. Each
// connection belongs to just one lot for both rendering and walking.
export function streets(city: City) {
  const stops = new Map<string, Point>()
  const sites: Site[] = []
  for (const [id, tile] of Object.entries(city)) {
    const site = tile[3]?.site
    if (!site) continue
    sites.push(site)
    if (site.lane && dry(city, [site.x, site.z], site.lane))
      stops.set(id, site.lane)
  }
  const links: Streets = new Map()
  for (const [id, a] of stops) {
    const edges: Street[] = []
    links.set(id, edges)
    for (const [other, b] of stops) {
      if (other <= id) continue
      const edge = street(city, sites, a, b)
      if (edge) edges.push(edge)
    }
  }
  return links
}

type Building = 'House' | 'Tower'
type Stop = Building | 'Fountain' | 'Square'

// A held drag sketches a street down its centerline. Sample by distance in
// the world, independently of zoom, pointer event rate and grid crossings.
export class Neighborhood {
  tool: Building
  draft: City
  lastBuilt?: string
  private original: City
  private previous?: Point
  private anchor!: Point
  private remaining = 0
  private count = 0
  private houses = 0
  private squares = 0
  private sites: (Site & { kind: Kind })[] = []
  private spans: Link[] = []

  constructor(city: City, tool: Building) {
    this.tool = tool
    this.original = this.draft = city
    for (const [id, [kind, , , soil]] of Object.entries(city)) {
      if (soil?.link) {
        this.spans.push(soil.link)
        continue
      }
      if (kind === 'Land') continue
      const [x, z] = id.split(',').map(Number)
      this.sites.push({ kind, ...(soil?.site ?? { x, z, angle: 0 }) })
    }
  }

  extend(to: Point) {
    // Plant the first lot as soon as the hold completes. The street starts
    // at the pointer, with the front door facing it. No heading needed yet.
    if (!this.previous) {
      this.previous = this.anchor = to
      this.remaining = this.place(to, 0, -1)
      return
    }
    const from = this.previous
    const length = distance(from, to)
    if (!length) return
    const dx = (to[0] - from[0]) / length,
      dz = (to[1] - from[1]) / length
    while (this.remaining <= length) {
      const x = from[0] + dx * this.remaining,
        z = from[1] + dz * this.remaining
      const heading = Math.atan2(z - this.anchor[1], x - this.anchor[0])
      this.anchor = [x, z]
      this.remaining += this.place(
        this.anchor,
        -Math.sin(heading),
        Math.cos(heading),
      )
    }
    this.previous = to
    this.remaining -= length
  }

  private place(lane: Point, nx: number, nz: number) {
    const [x, z] = lane
    const retry = 0.12
    const lot = this.draft[parcel(x, z)]
    if (Math.max(Math.abs(x), Math.abs(z)) > 13.9 || (lot && !lot[3]))
      return retry
    // Keep earlier work intact, including the banks and decks of bridges.
    const offshore = !this.original[parcel(x, z)]
    if (this.spans.some((s) => nearDeck(s, x, z, offshore ? 1.8 : 0.15)))
      return retry
    let tower = this.tool === 'Tower'
    let nearFountain = false
    for (const site of this.sites) {
      const d = Math.hypot(site.x - x, site.z - z)
      if (d < 0.92 || (site.lane && distance(site.lane, lane) < 1.12))
        return retry
      if (site.kind === 'Bridge' && offshore && d < 2.2) return retry
      if (site.kind === 'Tower' && d < (this.count ? 5.2 : 3.5)) tower = false
      if (site.kind === 'Fountain' && d < 4) nearFountain = true
    }
    const random = sequence(Math.round(x * 71371 + z * 51787 + 98360))
    const court =
      this.tool === 'Tower' ? this.count % 4 === 1 : this.count % 4 === 2
    const kind: Stop = tower
      ? 'Tower'
      : court
        ? nearFountain || this.squares % 2
          ? 'Square'
          : 'Fountain'
        : 'House'
    const height = tower
      ? 1 + Math.floor(random() * 2)
      : kind === 'House'
        ? [1, 2, 1, 3, 2, 1][this.houses % 6]
        : 1
    // Only grow new islands on open water. Never fill in a painted bank.
    const grown = offshore
      ? sculpt(
          this.draft,
          x,
          z,
          (tower ? 1.54 : 1.25) + random() * 0.23,
          true,
          false,
          this.original,
        )
      : this.draft
    const side = [1, -1, -1, 1, -1, 1][this.count % 6]
    const setback = tower ? 0.76 : 0.61 + random() * 0.14
    // On a very narrow painted shore there may be room for the cottage
    // alone. Let that lot face the water without widening the bank.
    for (const sign of offshore ? [side, -side] : [side, -side, 0]) {
      const target: Point = [x + sign * nx * setback, z + sign * nz * setback]
      const id = parcel(...target)
      const tile = grown[id]
      if (tile?.[0] !== 'Land' || !tile[3]) continue
      const site = buildingSite(grown, id, target)
      if (!site) continue
      const p: Point = [site.x, site.z]
      if (
        this.spans.some((s) => nearDeck(s, site.x, site.z, 0.48)) ||
        distance(p, target) > 0.22 ||
        (sign && (distance(p, lane) < 0.52 || !dry(grown, p, lane)))
      )
        continue
      if (
        this.sites.some(
          (s) =>
            Math.hypot(site.x - s.x, site.z - s.z) <
              (tower && s.kind === 'Tower'
                ? 4
                : s.kind === 'Trees'
                  ? 0.9
                  : 1.24) ||
            (s.lane && distance(p, s.lane) < 0.65),
        )
      )
        continue
      if (sign) {
        site.angle = Math.atan2(x - site.x, z - site.z)
        site.lane = lane
      }
      const next: City = {
        ...grown,
        [id]: [kind, height, null, { ...tile[3], site }],
      }
      // Give the opposite side a garden. These are ordinary, erasable trees.
      if (sign)
        for (const offset of [0, 0.4, -0.4]) {
          if (offset && random() > 0.46) continue
          const depth = sign * (0.41 + random() * 0.29)
          const u = x - depth * nx + offset * nz,
            v = z - depth * nz - offset * nx
          const neighbor = next[parcel(u, v)]
          if (
            neighbor?.[3] &&
            neighbor[0] !== 'Bridge' &&
            !this.original[parcel(u, v)]?.[2]
          )
            plant(next, u, v)
        }
      this.draft = next
      this.lastBuilt = id
      this.sites.push({ ...site, kind })
      this.count++
      if (kind === 'House') this.houses++
      if (court && !tower) this.squares++
      return (tower ? 1.55 : 1.27) + random() * 0.29
    }
    return retry
  }
}
