import { smooth } from './motion.ts'
import { key, type City, type Point } from './city.ts'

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
    return { x, z, length, dx: (a - x) / length, dz: (b - z) / length, start }
  })
  function sample(distance: number) {
    const d = (distance + perimeter) % perimeter
    let i = edges.length - 1
    while (i && edges[i].start > d) i--
    const { x, z, dx, dz, start } = edges[i]
    return { x: x + dx * (d - start), z: z + dz * (d - start) }
  }
  // A long straight south shore gives the boat room to come alongside.
  const edge = edges.find(
    (e) =>
      Math.abs(e.z - 5.47) < 0.001 &&
      Math.abs(e.dz) < 0.001 &&
      e.dx < 0 &&
      e.x >= 0 &&
      e.x - e.length <= -1.95,
  )
  const berth =
    edge && city['-1,4']?.[0] === 'Road' && !city['-1,5']
      ? edge.start + edge.x + 1
      : undefined
  function course(phase: number) {
    const d = phase * perimeter
    const p = sample(d),
      front = sample(d + 0.4),
      back = sample(d - 0.4)
    return { ...p, angle: Math.atan2(back.z - front.z, front.x - back.x) }
  }
  function voyage(t: number, i: number) {
    const time = t - [95, 56, 34, 9][i]
    const { phase, speed } = withRest(
      time,
      123,
      berth === undefined ? 0 : 5 + i,
      2.6,
    )
    const p = course((berth === undefined ? 0.746 : berth / perimeter) + phase)
    if (berth !== undefined) {
      const distance = phase * perimeter
      const drift = (d: number) => 0.283 * smooth(1 - Math.abs(d) / 1.31)
      p.z -= drift(distance)
      p.angle -= Math.atan(
        (drift(distance + 0.03) - drift(distance - 0.03)) / 0.06,
      )
    }
    return { ...p, speed }
  }
  return Object.assign(course, { voyage })
}

// Integrate a gradual slowdown and takeoff around a stop. The signed phase
// has the same velocity on both sides of the wrap at half a circuit.
function withRest(t: number, period: number, stop: number, ramp: number) {
  const elapsed = t - period * Math.round(t / period)
  if (!stop) return { phase: elapsed / period, speed: 1 }
  const moving = Math.max(0, Math.abs(elapsed) - stop / 2)
  const distance =
    moving < ramp ? (moving * moving) / (2 * ramp) : moving - ramp / 2
  return {
    phase: (Math.sign(elapsed) * distance) / (period - stop - ramp),
    speed: Math.min(1, moving / ramp),
  }
}

const roofs = [
  [3, -2, 9],
  [2, -3, 16],
  [-2, -2, 39],
  [-2, 2, 13],
  [0, 3, 18],
]
export function flight(city: City, t: number, i: number) {
  const [x, z, arrival] = roofs[i]
  const tile = city[key(x, z)]
  const canLand = tile?.[0] === 'Hall'
  const { phase, speed } = withRest(
    t - arrival,
    45 + i * 4.7,
    canLand ? 4 + i : 0,
    2.2,
  )
  const angle = Math.atan2(x, z) + phase * Math.PI * 2
  const approach = canLand ? smooth(1 - Math.abs(phase) * 11) : 0
  const land = canLand ? smooth(1 - Math.abs(phase) * 17) : 0
  const radius = 4.18 + 0.23 * Math.sin(t * 0.52 + i) + 0.13 * i
  // Skim the west shore below the introduction, then clear the beacon.
  const height =
    2.25 +
    0.16 * Math.sin(t * 0.98 + i) +
    0.13 * Math.cos(i + t * 0.36) -
    0.62 * smooth((-Math.sin(angle) - 0.62) / 0.32) +
    0.15 * Math.max(0, Math.sin(angle))
  const roofHeight = 0.918 + (tile?.[1] - 1 || 0) * 0.39
  return {
    x: Math.sin(angle) * radius * (1 - approach) + x * approach,
    y: height * (1 - land) + roofHeight * land,
    z: Math.cos(angle) * radius * (1 - approach) + z * approach,
    yaw: angle + Math.PI / 2 + 0.22 * land * Math.sin(t * 2 + i),
    bank: 0.21 * speed * Math.sin(t + i),
    fold: 1 - smooth(speed * 2.1),
    flap:
      speed *
      0.56 *
      Math.sin(t * 6 + i) *
      Math.max(1 - speed, Math.cos(t * 1.18 + i)),
  }
}
