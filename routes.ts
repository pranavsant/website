import { key, type City, type Point } from './city.ts'

export type Route = {
  x: number
  z: number
  length: number
  vertical: boolean
  kind: 'walk' | 'road' | 'bridge'
}

// Split routes at edited lots, so nobody walks through a new building or
// drives over a freshly dug channel. Each route owns both directions.
export function routes(city: City) {
  const result: Route[] = []
  for (const vertical of [false, true]) {
    const at = (x: number, z: number): Route['kind'] | undefined => {
      const tile = city[key(x, z)]
      if (!tile || tile[3]) return
      const [kind, n] = tile
      if (kind === 'Road' && !vertical) return 'road'
      if (kind === 'Bridge' && n === (vertical ? 2 : 1)) return 'bridge'
      if (kind === 'Gate' || kind === 'Plaza')
        return vertical ? 'walk' : undefined
      if (kind === 'Walk' || kind === 'Glade') {
        if (vertical ? x === -1 || x === 0 : z === 0 || (x !== -1 && x !== 0))
          return 'walk'
      }
    }
    const dx = vertical ? 0 : 1,
      dz = vertical ? 1 : 0
    for (const id of Object.keys(city)) {
      const [x, z] = id.split(',').map(Number)
      const kind = at(x, z)
      if (!kind || at(x - dx, z - dz) === kind) continue
      let length = 1
      while (at(x + dx * length, z + dz * length) === kind) length++
      if (length >= 2 || kind === 'bridge')
        result.push({ kind, x, z, length, vertical })
    }
  }
  return result
}

// A rounded circuit with a straight section on each side and two half
// circles. Distance, including the turns, is measured in world units.
export function circuit(distance: number, straight: number, r: number) {
  const turn = Math.PI * r,
    half = straight + turn
  const p = distance % (half * 2)
  const sign = p < half ? 1 : -1
  const u = p % half
  const angle = Math.max(0, u - straight) / r
  const along = Math.min(u, straight) + r * Math.sin(angle)
  return {
    along: sign === 1 ? along : straight - along,
    side: sign * r * Math.cos(angle),
    heading: Math.PI / 2 + angle + (sign === 1 ? 0 : Math.PI),
  }
}

// Convex envelope of the occupied lots with clearance for hulls and piers.
// Arc length gives the sailboats a steady speed even along long shores.
export function sailingCourse(
  city: City,
  docks: { x: number; z: number }[] = [],
) {
  const points: Point[] = []
  function surround(x: number, z: number, radius: number) {
    for (let j = 0; j < 12; j++) {
      const angle = (j * Math.PI) / 6
      points.push([x + radius * Math.cos(angle), z + radius * Math.sin(angle)])
    }
  }
  for (const id of Object.keys(city)) {
    const [x, z] = id.split(',').map(Number)
    surround(x, z, 1.47)
    // Original houses can extend a timber pier from their south side.
    if (city[id][0] === 'House' && !city[id][3] && !city[key(x, z + 1)])
      surround(x, z + 0.94, 0.94)
  }
  for (const dock of docks) surround(dock.x, dock.z, 0.96)
  if (!points.length) points.push([-3, -3], [3, -3], [3, 3], [-3, 3])
  points.sort(([x, z], [u, v]) => x - u || z - v)
  function side() {
    const hull: Point[] = []
    for (const p of points) {
      while (hull.length >= 2) {
        const [x, z] = hull[hull.length - 2],
          [a, b] = hull[hull.length - 1]
        if ((a - x) * (p[1] - z) > (b - z) * (p[0] - x)) break
        hull.pop()
      }
      hull.push(p)
    }
    hull.pop()
    return hull
  }
  const hull = side()
  points.reverse()
  hull.push(...side())
  let perimeter = 0
  const edges = hull.map(([x, z], i) => {
    const [a, b] = hull[(i + 1) % hull.length]
    const length = Math.hypot(a - x, b - z)
    const start = perimeter
    perimeter += length
    return { x, z, dx: (a - x) / length, dz: (b - z) / length, start }
  })
  function sample(distance: number) {
    const d = (distance + perimeter) % perimeter
    let i = edges.length - 1
    while (i && edges[i].start > d) i--
    const { x, z, dx, dz, start } = edges[i]
    return { x: x + dx * (d - start), z: z + dz * (d - start) }
  }
  return (phase: number) => {
    const d = phase * perimeter
    const p = sample(d),
      front = sample(d + 0.4),
      back = sample(d - 0.4)
    return { ...p, angle: Math.atan2(back.z - front.z, front.x - back.x) }
  }
}
