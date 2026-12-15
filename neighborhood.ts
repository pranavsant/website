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
export const roadWidth = 0.46
// Leave room to skirt a garden on a resumed bend. The full width of
// every link still needs continuous dry ground.
const maxSpan = 2.65
const snapRadius = 0.65
function dry(city: City, a: Point, b: Point, width = 0.22) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1]
  const length = Math.hypot(dx, dz)
  if (!length) return false
  const steps = Math.ceil(length * resolution)
  for (let i = 0; i <= steps; i++) {
    const x = a[0] + (dx * i) / steps,
      z = a[1] + (dz * i) / steps
    const trunk = city[parcel(x, z)]?.[2]?.points
    if (trunk?.some(([u, v]) => Math.hypot(x - u, z - v) < width / 2))
      return false
    for (const side of [-width / 2, 0, width / 2]) {
      const u = x + (side * dz) / length,
        v = z - (side * dx) / length
      if (!groundAt(city, u, v) || !city[parcel(u, v)][3]) return false
    }
  }
  return true
}

export type Street = { end: Point; via?: Point; deadEnd?: boolean }
export type Streets = Map<string, Street[]>

// At a tight turn, take the paving around the inside cottage. The same
// elbow is used for the visible path and for the pedestrians' route.
function street(
  city: City,
  sites: Site[],
  a: Point,
  b: Point,
  straightOnly = false,
): Street | undefined {
  const d = distance(a, b)
  if (!d || d > maxSpan) return
  if (sites.some(({ x, z }) => Math.hypot(b[0] - x, b[1] - z) < 0.49)) return
  // Drop the long side of a triangle to avoid paving across every bend.
  if (
    sites.some(
      ({ lane }) => lane && distance(a, lane) < d && distance(b, lane) < d,
    )
  )
    return
  function clear(p: Point, q: Point) {
    const segment: [Point, Point] = [p, q]
    for (const { x, z } of sites)
      if (distanceToSegment(x, z, segment) < 0.49) return false
    return dry(city, p, q, roadWidth)
  }
  if (clear(a, b)) return { end: b }
  if (straightOnly) return
  // A tree near one end may need an earlier or later turn.
  for (const t of [0.5, 0.33, 0.67, 0.2, 0.8])
    for (const offset of [
      0.2, -0.2, 0.36, -0.36, 0.52, -0.52, 0.71, -0.71, 0.9, -0.9, 1.12, -1.12,
    ]) {
      const via: Point = [
        a[0] * (1 - t) + b[0] * t + ((b[1] - a[1]) * offset) / d,
        a[1] * (1 - t) + b[1] * t - ((b[0] - a[0]) * offset) / d,
      ]
      if (clear(a, via) && clear(via, b)) return { end: b, via }
    }
}

// Draw the growing end separately from the lots. Stop at the bank and
// avoid laying a second centerline over a stretch we're retracing.
function streetEnd(
  city: City,
  sites: Site[],
  a: Point,
  b: Point,
  steer = false,
) {
  const d = distance(a, b)
  if (d < 0.08 || d > maxSpan) return
  for (const { lane } of sites) {
    if (!lane || lane === a) continue
    const length = distance(a, lane)
    if (length > maxSpan) continue
    const dot =
      (lane[0] - a[0]) * (b[0] - a[0]) + (lane[1] - a[1]) * (b[1] - a[1])
    if (dot > 0.87 * d * length || distance(lane, b) < 0.52) return
  }
  const r = roadWidth / 2
  function capped(x: number, z: number, straightOnly = false) {
    if (
      groundAt(city, x + r, z) &&
      groundAt(city, x - r, z) &&
      groundAt(city, x, z + r) &&
      groundAt(city, x, z - r)
    )
      return street(city, sites, a, [x, z], straightOnly)
  }
  for (let len = d; len >= 0.08; len -= 0.12) {
    const t = len / d
    const x = t === 1 ? b[0] : a[0] + (b[0] - a[0]) * t,
      z = t === 1 ? b[1] : a[1] + (b[1] - a[1]) * t
    const edge = capped(x, z)
    if (edge) return { ...edge, deadEnd: true }
    // The first lot appears before we know the heading. If the pointer
    // runs into its house or garden, fan out on the same bank so the
    // pavement keeps growing without moving the building under the finger.
    if (!steer || !groundAt(city, x, z)) continue
    const heading = Math.atan2(z - a[1], x - a[0])
    for (const turn of [1, -1, 2, -2, 3, -3, 4, -4]) {
      const angle = heading - (turn * Math.PI) / 12
      const side = capped(
        a[0] + len * Math.cos(angle),
        a[1] + len * Math.sin(angle),
        true,
      )
      if (side) return { ...side, deadEnd: true }
    }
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
    const end = city[id][3]?.site?.end
    const tip = end && streetEnd(city, sites, a, end)
    if (tip) edges.push(tip)
  }
  return links
}

export function roadSegments(city: City, paths: Streets) {
  const segments: [Point, Point][] = []
  for (const [id, edges] of paths) {
    const start = city[id][3]!.site!.lane!
    if (!edges.length) segments.push([start, start])
    for (const { end, via } of edges) {
      if (via) segments.push([start, via])
      segments.push([via ?? start, end])
    }
  }
  return segments
}

export function distanceToSegment(
  x: number,
  z: number,
  [a, b]: [Point, Point],
) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1]
  const t = Math.min(
    1,
    Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)),
  )
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)
}

// A deliberate house tap can use a smaller footprint than the street
// brush. Look across parcel seams, but stay close to the pointer.
type HouseSpot = { id: string; site: Site; base: City }
export function houseSpot(city: City, point: Point, paths: Streets) {
  const [x, z] = point
  const reach = 0.65
  const bridges: Link[] = []
  const trees: Point[] = []
  const candidates: string[] = []
  let nearby = 0
  for (let a = Math.round(x) - 2; a <= Math.round(x) + 2; a++)
    for (let b = Math.round(z) - 2; b <= Math.round(z) + 2; b++) {
      const id = key(a, b),
        tile = city[id]
      if (tile?.[3]?.link) bridges.push(tile[3].link)
      const site = tile?.[3]?.site
      if (site && Math.hypot(x - site.x, z - site.z) < 1.55) nearby++
      if (tile?.[2]) trees.push(...tile[2].points)
      if (
        tile?.[0] === 'Land' &&
        Math.max(Math.abs(a - x), Math.abs(b - z)) < reach + 0.5
      )
        candidates.push(id)
    }
  const id = parcel(x, z)
  // An isolated tap on open water still builds the usual single pier.
  if (!city[id] && nearby < 2) return
  const roads = roadSegments(city, paths).filter(
    (s) => distanceToSegment(x, z, s) < reach + 0.72,
  )
  function search(ids: string[], scales: number[], allowFooting = false) {
    let best: HouseSpot | undefined
    let score = Infinity
    for (const scale of scales) {
      const penalty = (1 - scale) * 0.65
      if (score <= penalty) break
      const radius = 0.46 * scale
      for (const id of ids) {
        const site = buildingSite(city, id, point, {
          scale,
          allowFooting,
          accepts(u, v) {
            const d = Math.hypot(x - u, z - v)
            return (
              d <= reach &&
              d + penalty < score &&
              !roads.some(
                (s) =>
                  distanceToSegment(u, v, s) <
                  Math.max(0.5, radius + roadWidth / 2),
              ) &&
              !bridges.some((link) =>
                nearDeck(link, u, v, allowFooting ? radius + 0.18 : radius),
              ) &&
              !trees.some(
                ([tx, tz]) => Math.hypot(u - tx, v - tz) < radius + 0.12,
              )
            )
          },
        })
        if (site) {
          best = { id, site, base: city }
          score = Math.hypot(x - site.x, z - site.z) + penalty
        }
      }
    }
    return best
  }
  const dry = search(candidates, [1, 0.72, 0.55])
  if (dry) return dry
  // Round the shore under the chosen cottage, not under the pointer.
  // A tap out in the water must be between lots to count as infill.
  if (
    !nearby ||
    (nearby < 2 && !groundAt(city, x, z)) ||
    (city[id] && city[id][0] !== 'Land') ||
    roads.some((s) => distanceToSegment(x, z, s) < roadWidth / 2)
  )
    return
  const fit = search([id], [0.72, 0.55], true)
  if (!fit) return
  const { site } = fit
  fit.base = sculpt(city, site.x, site.z, 0.46 * site.scale! + 0.18, true)
  return fit
}

export function fillHouse({ id, site, base }: HouseSpot): City {
  return { ...base, [id]: ['House', 1, null, { ...base[id][3]!, site }] }
}

type RoadEnd = { id: string; lane: Point; point: Point }

// Each edge belongs to one lot, so count both ends to find the possible
// starts. Use visible caps, including those shortened by a canal cut.
export function roadEnds(city: City, links: Streets) {
  const degree = new Map<Point, number>()
  for (const [id, edges] of links) {
    const lane = city[id][3]!.site!.lane!
    for (const { end, deadEnd } of edges) {
      degree.set(lane, (degree.get(lane) ?? 0) + 1)
      if (!deadEnd) degree.set(end, (degree.get(end) ?? 0) + 1)
    }
  }
  const ends: RoadEnd[] = []
  for (const [id, edges] of links) {
    const lane = city[id][3]!.site!.lane!
    const end = edges.find((e) => e.deadEnd)?.end
    if (end || (degree.get(lane) ?? 0) <= 1)
      ends.push({ id, lane, point: end ?? lane })
  }
  return ends
}

export function nearestEnd(ends: RoadEnd[], to: Point) {
  let best = snapRadius,
    match: RoadEnd | undefined
  for (const end of ends) {
    const d = distance(end.point, to)
    if (d < best) {
      best = d
      match = end
    }
  }
  return match
}

type Building = 'House' | 'Tower'
type Stop = Building | 'Fountain' | 'Square' | 'Glade'

// A held drag sketches a street down its centerline. Sample by distance in
// the world, independently of zoom, pointer event rate and grid crossings.
export class Neighborhood {
  tool: Building
  draft: City
  lastBuilt?: string
  needsTowerSpace = false
  private join?: RoadEnd
  private moved = false
  private original: City
  private previous?: Point
  private anchor!: Point
  private remaining = 0
  private count = 0
  private houses = 0
  private squares = 0
  private sites: (Site & { kind: Kind })[] = []
  private foundations: Site[] = []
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
      if (soil?.site) this.foundations.push(soil.site)
      const [x, z] = id.split(',').map(Number)
      this.sites.push({ kind, ...(soil?.site ?? { x, z, angle: 0 }) })
    }
  }

  get resuming() {
    return !!this.join
  }

  extend(to: Point, spot?: HouseSpot) {
    // Plant the first lot as soon as the hold completes. The street starts
    // at the pointer, with the front door facing it. No heading needed yet.
    if (!this.previous) {
      if (
        this.foundations.some(
          ({ lane }) => lane && distance(lane, to) < maxSpan + snapRadius,
        )
      )
        this.join = nearestEnd(
          roadEnds(this.original, streets(this.original)),
          to,
        )
      if (this.join) {
        this.lastBuilt = this.join.id
        this.previous = to
        this.anchor = this.join.lane
        this.remaining = Math.max(0.12, 1.4 - distance(this.anchor, to))
        return
      }
      this.previous = this.anchor = to
      // Respect a precise gap selection without relaxing the spacing
      // between houses generated by the rest of a drag.
      const infill = this.tool === 'House' && spot
      if (!infill || (!infill.site.scale && infill.id === parcel(...to)))
        this.remaining = this.place(to, 0, -1)
      if (infill && !this.lastBuilt) {
        this.draft = fillHouse(infill)
        this.lastBuilt = infill.id
        this.sites.push({ ...infill.site, kind: 'House' })
        this.foundations.push(infill.site)
        this.count = this.houses = 1
        this.remaining = 1.3
      }
      return
    }
    const from = this.previous
    const length = distance(from, to)
    if (!length) return
    this.moved = true
    if (this.join) this.extendBank(to, this.join.id, this.join.lane)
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

  // Carry the bank under the moving end until there is room for a lot.
  // Only replace the previous cap once the extension is actually viable.
  private extendBank(to: Point, id: string, lane: Point) {
    const d = distance(lane, to)
    const [kind, n, grove, soil] = this.draft[id]
    const { end, ...site } = soil!.site!
    if (d < 0.08 || d > maxSpan || (end && d <= distance(lane, end))) return
    let next = this.draft
    const dx = (to[0] - lane[0]) / d,
      dz = (to[1] - lane[1]) / d
    if (
      !groundAt(next, to[0] + 0.4 * dx, to[1] + 0.4 * dz) &&
      !this.spans.some((s) => nearDeck(s, ...to, 1.8))
    )
      next = sculpt(next, ...to, 0.78, true)
    if (!end && next === this.draft) return
    const edge = streetEnd(next, this.foundations, lane, to, true)
    if (!edge || (end && distance(lane, edge.end) <= distance(lane, end)))
      return
    this.draft = end
      ? { ...next, [id]: [kind, n, grove, { ...next[id][3]!, site }] }
      : next
  }

  // The live tip is cheap to redraw as the pointer moves. Only publish
  // it to the city once, when the user lets go.
  tip() {
    if (!this.lastBuilt || !this.previous || !this.moved) return
    const start = this.draft[this.lastBuilt][3]?.site?.lane
    if (!start || (this.resuming && this.draft[this.lastBuilt][3]?.site?.end))
      return
    const edge = streetEnd(
      this.draft,
      this.foundations,
      start,
      this.previous,
      this.count === 1 || this.resuming,
    )
    if (edge) return { start, edge }
  }

  finish() {
    const tip = this.tip()
    if (!this.lastBuilt || !tip) return
    const [kind, n, grove, soil] = this.draft[this.lastBuilt]
    const site = { ...soil!.site!, end: tip.edge.end }
    this.draft = {
      ...this.draft,
      [this.lastBuilt]: [kind, n, grove, { ...soil!, site }],
    }
  }

  private place(lane: Point, nx: number, nz: number) {
    const [x, z] = lane
    this.needsTowerSpace = false
    const retry = 0.12
    const lot = this.draft[parcel(x, z)]
    if (Math.max(Math.abs(x), Math.abs(z)) > 13.9 || (lot && !lot[3]))
      return retry
    // Keep earlier work intact, including the banks and decks of bridges.
    const offshore =
      !groundAt(this.original, x, z) ||
      (this.join && distance(this.join.lane, lane) <= maxSpan)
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
    // A new road must start with the selected building. On a continued
    // road, plazas and gardens can occupy the space between clock towers.
    if (this.tool === 'Tower' && !tower && !this.lastBuilt) {
      this.needsTowerSpace = true
      return retry
    }
    const random = sequence(Math.round(x * 71371 + z * 51787 + 98360))
    const court =
      this.tool === 'Tower' ? this.count % 2 === 1 : this.count % 4 === 2
    const kind: Stop = tower
      ? 'Tower'
      : court
        ? nearFountain || this.squares % 2
          ? 'Square'
          : 'Fountain'
        : this.tool === 'House'
          ? 'House'
          : 'Glade'
    const height = tower
      ? 1 + Math.floor(random() * 2)
      : kind === 'House'
        ? [1, 2, 1, 3, 2, 1][this.houses % 6]
        : 1
    // Merge islands into partially painted cells at the edge of a bank.
    const grown = offshore
      ? sculpt(this.draft, x, z, (tower ? 1.54 : 1.25) + random() * 0.23, true)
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
        tower &&
        this.sites.some(
          (s) =>
            s.kind === 'Tower' && Math.hypot(site.x - s.x, site.z - s.z) < 4,
        )
      ) {
        this.needsTowerSpace = true
        continue
      }
      if (
        this.sites.some(
          (s) =>
            Math.hypot(site.x - s.x, site.z - s.z) <
              (s.kind === 'Trees' ? 0.9 : 1.24) ||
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
          const depth = sign * (0.59 + random() * 0.29)
          const u = x - depth * nx + offset * nz,
            v = z - depth * nz - offset * nx
          const neighbor = next[parcel(u, v)]
          if (
            neighbor?.[3] &&
            neighbor[0] !== 'Bridge' &&
            !this.original[parcel(u, v)]?.[2] &&
            !this.foundations.some(
              (s) => s.lane && distance([u, v], s.lane) < 0.6,
            )
          )
            plant(next, u, v)
        }
      // Try the other side or move further along if the new frontage
      // would block the route back to the existing road.
      if (
        this.join &&
        distance(this.join.lane, lane) <= maxSpan &&
        !street(next, [...this.foundations, site], this.join.lane, lane)
      )
        continue
      this.draft = next
      this.lastBuilt = id
      this.needsTowerSpace = false
      this.join = undefined
      this.sites.push({ ...site, kind })
      this.foundations.push(site)
      this.count++
      if (kind === 'House') this.houses++
      if (court && !tower) this.squares++
      return (tower ? 1.55 : 1.27) + random() * 0.29
    }
    return retry
  }
}
