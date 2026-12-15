import { smooth, sequence } from './motion.ts'
import { CurvePath, LineCurve, QuadraticBezierCurve, Vector2 } from 'three'
import { key, type City, type Kind } from './city.ts'
import { streets } from './neighborhood.ts'

type Place = 'path' | 'door' | 'bench' | 'fountain' | 'view'
type Node = {
  id: string
  p: Vector2
  type: Place
  facing: number
  links: Node[]
}
const half = Math.PI / 2
const halls: Kind[] = ['Hall', 'SouthHall', 'Library', 'House']

// The center of each path is a junction. Doorways and places to linger
// are leaves, so a shortcut can never cut through a building or a bench.
export function footpaths(city: City, lanes = streets(city)) {
  const nodes = new Map<string, Node>()
  function node(x: number, z: number, type: Place = 'path', facing = 0) {
    const id = key(x, z)
    const n: Node = { id, p: new Vector2(x, z), type, facing, links: [] }
    nodes.set(id, n)
    return n
  }
  function link(a: Node | undefined, b: Node | undefined) {
    if (!a || !b) return
    a.links.push(b)
    b.links.push(a)
  }
  function at(x: number, z: number) {
    return nodes.get(key(x, z))
  }
  const tile = (x: number, z: number) => city[key(x, z)]?.[0]
  for (const [id, [kind, , , soil]] of Object.entries(city)) {
    if (soil) continue
    const [x, z] = id.split(',').map(Number)
    if (['Walk', 'Glade', 'Gate', 'Plaza', 'Bridge'].includes(kind)) node(x, z)
    if (
      kind === 'Trees' &&
      tile(x - 1, z) === 'Walk' &&
      tile(x + 1, z) === 'Bridge' &&
      city[id][2] === undefined
    )
      node(x, z)
    if (kind === 'Road') node(x, z - 0.42)
  }
  for (const n of [...nodes.values()]) {
    const { x, y: z } = n.p
    const kind = tile(x, Math.round(z))
    if (kind === 'Road') {
      link(n, at(x + 1, z))
      link(n, at(x, Math.round(z) - 1))
      if (x === -1 && tile(x - 1, 4) === 'Road' && tile(x + 1, 4) === 'Road')
        link(n, node(x, z + 0.84, 'view', 0))
    } else {
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
      ]) {
        const other = at(x + dx, z + dz)
        if (!other) continue
        if (
          [n, other].some(
            (p) =>
              city[p.id]?.[0] === 'Bridge' && city[p.id][1] !== (dx ? 1 : 2),
          )
        )
          continue
        if (dx && (kind === 'Gate' || tile(x + dx, z) === 'Gate')) continue
        link(n, other)
      }
    }
    if (kind === 'Plaza') {
      for (const side of [-1, 1])
        link(n, node(x + side * 0.373, z + 0.105, 'bench', -side * half))
    }
    if (kind === 'Bridge') {
      if (tile(x + 1, z) === 'Beacon') link(n, node(x + 0.85, z, 'door'))
      continue
    }
    for (const s of [-1, 1]) {
      const b = Math.round(z) + s
      const building = tile(x, b)
      if (!halls.includes(building) || city[key(x, b)]?.[3]) continue
      // Enter Doe between its columns.
      const shift =
        building === 'Library'
          ? tile(x + 1, b) === 'Library'
            ? 0.125
            : -0.125
          : 0
      link(n, node(x + shift, b - s * 0.21, 'door'))
    }
    if (tile(x, z + 1) === 'Fountain' && !city[key(x, z + 1)][3])
      link(n, node(x, z + 0.568, 'fountain', 0))
    if (tile(x + 1, z) === 'Fountain' && !city[key(x + 1, z)][3])
      link(n, node(x + 0.568, z, 'fountain', half))
  }
  if (tile(-1, 2) === 'Gate' && at(0, 2) && at(-1, 1)) {
    const corner = node(-0.63, 1.625)
    link(at(-1, 1), corner)
    link(corner, at(0, 2))
  }
  // The Campanile blocks the direct axis. Wrap the walk around its base.
  if (tile(0, 0) === 'Tower' && !city['0,0'][3]) {
    const west = node(-0.413, -0.41),
      east = node(0.413, -0.41),
      north = node(0, -0.41)
    link(at(-1, 0), west)
    link(west, north)
    link(north, east)
    link(east, at(1, 0))
    link(north, at(0, -1))
  }
  // Follow the same paving as the rendered town. A square is a place
  // to stop and chat, with the through route running past its edge.
  for (const id of lanes.keys()) {
    const [kind, , , soil] = city[id]
    const { x, z, angle, lane } = soil!.site!
    const square = kind === 'Square' || kind === 'Fountain'
    const bench = kind === 'Glade'
    const d = bench ? 0.07 : square ? 0.43 : 0.2
    const entry = node(
      x + d * Math.sin(angle),
      z + d * Math.cos(angle),
      bench ? 'bench' : square ? 'fountain' : 'door',
      bench ? angle : angle + Math.PI,
    )
    link(node(...lane!), entry)
  }
  for (const [id, edges] of lanes) {
    const start = at(...city[id][3]!.site!.lane!)
    for (const { end, via, deadEnd } of edges) {
      if (deadEnd) continue
      const corner = via ? node(...via) : start
      if (via) link(start, corner)
      link(corner, at(...end))
    }
  }
  return nodes
}

function pathsFrom(start: Node) {
  const paths = new Map<Node, Node[]>([[start, [start]]])
  for (const [current, path] of paths) {
    if (current !== start && current.type !== 'path') continue
    for (const next of current.links) {
      if (!paths.has(next)) paths.set(next, [...path, next])
    }
  }
  return paths
}

// Round the corners without overshooting the pavement. Arc length, rather
// than the number of junctions, sets the pace of each leg.
function curve(nodes: Node[]) {
  const path = new CurvePath<Vector2>()
  let prev = nodes[0].p
  for (let i = 1; i < nodes.length; i++) {
    const p = nodes[i].p,
      next = nodes[i + 1]?.p
    if (!next) {
      path.add(new LineCurve(prev, p))
      break
    }
    const radius = Math.min(
      0.195,
      p.distanceTo(prev) * 0.4,
      p.distanceTo(next) * 0.4,
    )
    const before = p.clone().lerp(prev, radius / p.distanceTo(prev))
    const after = p.clone().lerp(next, radius / p.distanceTo(next))
    path.add(new LineCurve(prev, before))
    const bend = new QuadraticBezierCurve(before, p, after)
    bend.arcLengthDivisions = 12
    path.add(bend)
    prev = after
  }
  return path
}

function turn(from: number, to: number, t: number) {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * smooth(t)
}
export type Pose = {
  id: number
  x: number
  z: number
  y: number
  angle: number
  stride: number
  sit: number
  chat: number
  size: number
}
type Trip = {
  path: CurvePath<Vector2>
  nodes: Node[]
  length: number
  time: number
  duration: number
  startAngle: number
  pause: number
}
type Walker = {
  id: number
  pair: boolean
  speed: number
  trip?: Trip
  wait: number
  retiring: boolean
  size: number
  random: () => number
}

export function walkers() {
  let graph = new Map<string, Node>(),
    doors: Node[] = []
  let city: City = {}
  const groups: Walker[] = Array.from({ length: 19 }, (_, id) => {
    const random = sequence(61599 + id * 21871)
    return {
      id,
      pair: id % 5 === 2,
      speed: 0.213 + random() * 0.126,
      wait: random() * 7,
      retiring: false,
      size: 1,
      random,
    }
  })
  function layout(map: City, lanes?: ReturnType<typeof streets>) {
    city = map
    graph = footpaths(map, lanes)
    doors = [...graph.values()].filter(
      (n) =>
        n.type === 'door' &&
        [...pathsFrom(n).keys()].some(
          (p) => p !== n && (p.type === 'door' || p.type === 'fountain'),
        ),
    )
    for (const w of groups) {
      if (w.trip)
        w.retiring = w.trip.nodes.some((n, i, route) => {
          const current = graph.get(n.id)
          return (
            current?.type !== n.type ||
            (i > 0 &&
              !current.links.some((next) => next.id === route[i - 1].id))
          )
        })
    }
  }

  function leave(w: Walker, from?: Node, angle = 0) {
    const pick = <T>(a: T[]) => a[Math.floor(w.random() * a.length)]
    const start = from ?? pick(doors)
    if (!start) return
    const options = [...pathsFrom(start).values()].filter((route) => {
      const end = route.at(-1)!
      if (route.length < 2 || end.type === 'path') return false
      if (w.pair && (end.type === 'bench' || end.type === 'view')) return false
      if (
        end.type === 'view' &&
        groups.some((g) => g.trip?.nodes.at(-1)?.type === 'view')
      )
        return false
      if (
        (end.type === 'bench' || end.type === 'fountain') &&
        groups.some((g) => g.trip?.nodes.at(-1)?.id === end.id)
      )
        return false
      return !from || end.type === 'door'
    })
    if (!options.length) return
    const stops = options.filter((r) => r.at(-1)?.type !== 'door')
    const nodes = pick(stops.length && w.random() < 0.48 ? stops : options)
    const path = curve(nodes),
      length = path.getLength()
    const end = nodes.at(-1)!
    const pause = end.type === 'door' ? 0 : 3 + w.random() * 6
    w.trip = {
      nodes,
      path,
      length,
      duration: length / w.speed + 0.44,
      time: 0,
      startAngle: angle,
      pause,
    }
    w.retiring = false
    w.size = 1
  }
  // Request a gap from approaching traffic before reaching either curb.
  function crossing() {
    return groups.some(
      ({ trip, speed }) =>
        trip &&
        ((trip.nodes.at(-1)?.type === 'view' &&
          trip.time > trip.duration - 1.13 / speed &&
          trip.time < trip.duration - 0.12) ||
          (trip.nodes[0].type === 'view' && trip.time < 1.03 / speed)),
    )
  }
  function advance(dt: number, activity: number, safe = true) {
    for (const w of groups) {
      const trip = w.trip
      const enabled =
        w.id < Math.ceil(activity * Math.min(groups.length, doors.length * 2))
      if (!trip) {
        if (enabled && (w.wait -= dt) <= 0) leave(w)
        continue
      }
      if (w.retiring) {
        w.size = Math.max(0, w.size - dt * 3)
        if (!w.size) {
          w.trip = undefined
          w.wait = 1 + w.random() * 3
        }
        continue
      }
      if (
        !safe &&
        ((trip.nodes[0].type === 'view' && trip.time < 0.1) ||
          (trip.nodes.at(-1)?.type === 'view' &&
            trip.time > trip.duration - 1.035 / w.speed &&
            trip.time < trip.duration - 0.925 / w.speed))
      )
        continue
      trip.time += dt
      if (trip.time < trip.duration + trip.pause) continue
      const end = trip.nodes.at(-1)!
      w.trip = undefined
      if (end.type === 'door') w.wait = 1.5 + w.random() * 5
      else leave(w, graph.get(end.id), end.facing)
    }
  }
  function poses() {
    const result: Pose[] = []
    for (const w of groups) {
      const trip = w.trip
      if (!trip) continue
      const { time, duration, path, length, nodes } = trip
      const start = nodes[0],
        end = nodes.at(-1)!
      // Integrate a velocity that ramps up and down over .44 seconds.
      const ramp = 0.44
      const t = Math.min(time, duration)
      const near = Math.min(t, duration - t)
      const s = near < ramp ? (near * near) / (2 * ramp) : near - ramp / 2
      const d = (t < duration / 2 ? s : duration - ramp - s) * w.speed
      const p = path.getPoint(Math.min(1, d / length))
      const dir = path
        .getPoint(Math.min(1, (d + 0.125) / length))
        .sub(path.getPoint(Math.max(0, (d - 0.125) / length)))
        .normalize()
      const arrive = smooth((time - duration + 0.34) / 0.76)
      const depart = smooth(time / 0.62)
      const facing = Math.atan2(dir.x, dir.y)
      const walking = smooth(near / ramp)
      const seat =
        end.type === 'bench' ? arrive : start.type === 'bench' ? 1 - depart : 0
      for (const sign of w.pair ? [-1, 1] : [1]) {
        const chat =
          w.pair && (end.type === 'fountain' || start.type === 'fountain')
            ? end.type === 'fountain'
              ? arrive
              : 1 - depart
            : 0
        const offset =
          (start.type === 'fountain' ? -1 : 1) *
          (w.pair ? sign * 0.079 : 0.051) *
          Math.min(
            start.type === 'fountain' ? 1 : smooth(d / 0.38),
            end.type === 'fountain' ? 1 : smooth((length - d) / 0.38),
          )
        const x = p.x + offset * dir.y,
          z = p.y - offset * dir.x
        const a = Math.round(x),
          b = Math.round(z),
          tile = city[key(a, b)]
        let y = 0.019
        if (tile?.[0] === 'Bridge')
          y = 0.166 - 0.43 * (tile[1] === 1 ? x - a : z - b) ** 2
        if (tile && !tile[3] && halls.includes(tile[0]))
          y += Math.min(0.134, Math.max(0, 0.5 - Math.abs(z - b)) * 0.98)
        let angle =
          start.type === 'door' ? facing : turn(trip.startAngle, facing, depart)
        if (end.type !== 'door') angle = turn(angle, end.facing, arrive)
        if (chat) angle = turn(angle, facing - sign * half, chat)
        const id = w.id * 2 + (sign === 1 ? 1 : 0)
        result.push({
          id,
          x,
          y,
          z,
          angle,
          stride: walking * Math.sin(d * 33 + id * 1.32),
          sit: seat,
          chat,
          size: w.size,
        })
      }
    }
    return result
  }
  return { layout, advance, poses, crossing }
}
