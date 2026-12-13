import type { City } from './city.ts'
import { sequence, smooth } from './motion.ts'
import type { Pose } from './walks.ts'

type Car = {
  id: number
  dir: number
  x: number
  z: number
  angle: number
  speed: number
  cruise: number
  wait: number
  parked: number
  stop?: number
  half: number
  age: number
  size: number
}

// Leave the whole vehicle inside an opaque garage when a trip begins or ends.
// The shuttle uses the campus-side lane so passengers never step into traffic.
export function vehicles() {
  const random = sequence(71243)
  let left = 0,
    right = 0,
    pickup = false,
    enabled = false
  const cars: Car[] = Array.from({ length: 4 }, (_, id) => ({
    id,
    dir: id % 2 ? 1 : -1,
    x: 0,
    z: 0,
    angle: 0,
    speed: 0,
    cruise: 0,
    wait: [0, 0.12, 5.6, 3.8][id],
    parked: 0,
    half: id === 0 ? 0.28 : 0.18,
    age: 0,
    size: 0,
  }))
  function layout(city: City) {
    const road = (x: number) => city[x + ',4']?.[0] === 'Road'
    let a = -1,
      b = -1
    while (road(a - 1)) a--
    while (road(b + 1)) b++
    left = a - 0.15
    right = b + 0.15
    enabled = road(-1) && b - a >= 2
    pickup = road(0) && city['0,3']?.[0] === 'Hall'
  }
  function start(c: Car, activity: number) {
    const x = c.dir > 0 ? left : right
    if (
      cars.some(
        (o) => o !== c && o.dir === c.dir && o.size && Math.abs(x - o.x) < 1.26,
      )
    )
      return
    c.x = x
    c.z = 4 + c.dir * 0.14
    c.speed = 0
    c.angle = (c.dir * Math.PI) / 2
    c.age = 0
    c.size = 1
    c.cruise = (c.id === 0 ? 0.39 : 0.45) + random() * 0.17
    c.parked = 0
    c.stop =
      c.id === 0 && pickup && right > 0.95
        ? -0.19
        : c.dir > 0 && right > 0.95 && random() < 0.42 * activity
          ? 0.15
          : undefined
  }
  function advance(dt: number, activity: number, requested: boolean) {
    let safe = true
    for (const c of cars) {
      if (!c.size) {
        c.wait -= dt
        if (enabled && c.wait <= 0) start(c, activity)
        continue
      }
      if (!enabled || c.x < left - 0.01 || c.x > right + 0.01) {
        c.size = Math.max(0, c.size - dt * 3)
        continue
      }
      c.age += dt
      const toCross = (-1 - c.x) * c.dir
      const margin = c.half + 0.195
      const braking = (c.speed * c.speed) / 1.6
      // A car already inside stopping distance clears the stripes first.
      const yielding = requested && toCross >= margin + braking - 0.035
      if (!yielding && Math.abs(toCross) < margin + braking + 0.02) safe = false
      let gap = yielding ? toCross - margin : Infinity
      for (const other of cars) {
        const ahead = (other.x - c.x) * c.dir
        if (other.dir === c.dir && other.size && ahead > 0)
          gap = Math.min(gap, ahead - other.half - c.half - 0.115)
      }
      if (c.stop !== undefined) {
        const remaining = (c.stop - c.x) * c.dir
        gap = Math.min(gap, remaining)
        if (remaining < 0.001) {
          c.parked += dt
          if (c.parked > (c.id === 0 ? 2.75 : 4.45)) c.stop = undefined
        }
      }
      gap = Math.max(0, gap)
      const target = Math.min(c.cruise, Math.sqrt(1.35 * gap))
      c.speed += Math.max(-0.82 * dt, Math.min(0.47 * dt, target - c.speed))
      c.x += Math.min(c.speed * dt, gap) * c.dir
      const curb = c.id === 0 ? -0.19 : 0.15
      const offset = (x: number) =>
        c.stop !== undefined || c.parked
          ? 0.079 * smooth(1 - Math.abs(x - curb) / 0.5)
          : 0
      c.z = 4 + c.dir * (0.14 + offset(c.x))
      c.angle =
        (c.dir * Math.PI) / 2 -
        Math.atan((offset(c.x + 0.01) - offset(c.x - 0.01)) / 0.02) * c.dir
      if (c.dir > 0 ? c.x >= right : c.x <= left) {
        c.size = 0
        c.wait = (1.35 + random() * 4.7) / activity + (1 - activity) * 12
      }
    }
    return safe
  }
  function passenger(): Pose | undefined {
    const bus = cars[0]
    if (!pickup || !bus.size || bus.stop === undefined || bus.parked >= 1.95)
      return
    const walk = smooth(bus.age / 2.25)
    const board = smooth(bus.parked / 1.95)
    const x = -0.29 * smooth((walk - 0.28) / 0.72)
    const z = 3.21 + 0.385 * smooth(walk / 0.8) + 0.19 * board
    return {
      id: 44,
      x,
      z,
      y: 0.019 + Math.max(0, 0.5 - (z - 3)) * 0.46,
      angle: -1.3 * Math.sin(walk * Math.PI),
      stride: Math.sin((walk + board) * 12),
      size: bus.size * (1 - smooth((board - 0.72) / 0.28)),
      chat: 0,
      sit: 0,
    }
  }
  return { layout, cars, advance, passenger }
}
