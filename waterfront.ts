import { key, resolution, type City } from './city.ts'

// Trace the waterline on the same triangles as the rendered beach. Each
// crossed edge has a unique ID, so adjacent triangles join without seams.
export function waterline(
  field: Float32Array,
  stride: number,
  vertices: number[],
) {
  const points = new Map<number, { x: number; z: number; next: number[] }>()
  const level = 0.497
  function triangle(a: number, b: number, c: number) {
    let prev = -1
    for (const [i, j] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      if ((field[i] - level) * (field[j] - level) > 0) continue
      const id = Math.min(i, j) * stride + Math.abs(i - j)
      if (!points.has(id)) {
        const t = (level - field[i]) / (field[j] - field[i])
        const x = (i % stride) + t * ((j % stride) - (i % stride))
        const z =
          Math.floor(i / stride) +
          t * (Math.floor(j / stride) - Math.floor(i / stride))
        points.set(id, { x, z, next: [] })
      }
      if (prev >= 0) {
        points.get(prev)!.next.push(id)
        points.get(id)!.next.push(prev)
      }
      prev = id
    }
  }
  for (const i of vertices) {
    if (field[i] > 0.8 || field[i] < 0.2) continue
    triangle(i, i + 1, i + stride)
    triangle(i + stride, i + 1, i + stride + 1)
  }
  const result = []
  for (const [start, first] of points) {
    let current = first,
      id = start,
      distance = 0
    const loop = [first]
    const lengths = [0]
    while (points.has(id)) {
      points.delete(id)
      id = current.next.find((k) => points.has(k)) ?? start
      const next = points.get(id) ?? first
      distance += Math.hypot(current.x - next.x, current.z - next.z)
      lengths.push(distance)
      loop.push(next)
      current = next
    }
    const count = Math.round(distance / (resolution * 0.21))
    if (count < 17) continue
    let j = 1
    for (let k = 0; k < count; k++) {
      const d = (k * distance) / count
      while (lengths[j] < d) j++
      const t = (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1])
      const a = loop[j - 1],
        b = loop[j]
      const x = a.x + t * (b.x - a.x),
        z = a.z + t * (b.z - a.z)
      const i = Math.round(x) + stride * Math.round(z)
      const dx = field[i - 3] - field[i + 3],
        dz = field[i - stride * 3] - field[i + stride * 3]
      const angle = Math.atan2(dx, dz)
      result.push({
        x: (x - stride / 2) / resolution,
        z: (z - stride / 2) / resolution,
        angle,
        k,
        count,
      })
    }
  }
  return result
}

export function waterfront(
  city: City,
  field: Float32Array,
  stride: number,
  vertices: number[],
) {
  const docks: { x: number; z: number }[] = []
  const stations = []
  const links = Object.values(city).flatMap((t) => t[3]?.link ?? [])
  for (const p of waterline(field, stride, vertices)) {
    const { x, z, angle, k, count } = p
    const nx = Math.sin(angle),
      nz = Math.cos(angle)
    const at = (d: number, u = 0) =>
      city[
        key(Math.round(x + nx * d + nz * u), Math.round(z + nz * d - nx * u))
      ]
    const density = (d: number, u = 0) =>
      field[
        Math.round(stride / 2 + (z + nz * d - nx * u) * resolution) * stride +
          Math.round(stride / 2 + (x + nx * d + nz * u) * resolution)
      ]
    const lot = at(-0.09)
    if (!lot?.[3] || lot[3].link || at(0.13)?.[0] === 'Bridge') continue
    if (
      links.some((l) => {
        const dx = x - l.x,
          dz = z - l.z,
          c = Math.cos(l.angle),
          s = Math.sin(l.angle)
        return (
          Math.abs(dx * c - dz * s) < l.length / 2 + 0.15 &&
          Math.abs(dx * s + dz * c) < 0.34
        )
      })
    )
      continue
    const sheltered = density(0.77) > 0.15 || density(0.42) > 0.12
    const built = [-0.75, 0, 0.75].some((u) =>
      [0.45, 1.24].some((d) => {
        const kind = at(-d, u)?.[0]
        return (
          kind === 'House' ||
          kind === 'Tower' ||
          kind === 'Square' ||
          kind === 'Beacon'
        )
      }),
    )
    const wide = density(-0.39) > 0.94 && count > 26
    const quay = wide && !sheltered && built
    const rocky =
      Math.sin(x * 3 + z * 1.7) + Math.cos(z * 3.8 - x * 1.4) > -0.45
    // Leave beaches and narrow channels open. Piers need a dry landing,
    // clearance on both sides and enough room for boats at the far end.
    const dock =
      wide &&
      !sheltered &&
      k % 7 === 3 &&
      count > 48 &&
      rocky &&
      docks.every((d) => Math.hypot(x - d.x, z - d.z) > 4.7) &&
      [-0.32, 0, 0.32].every(
        (u) =>
          density(-0.25, u) > 0.8 &&
          [0.32, 0.65, 1, 1.35].every(
            (d) => density(d, u) < 0.09 && at(d, u)?.[0] !== 'Bridge',
          ),
      ) &&
      !links.some((l) => Math.hypot(x - l.x, z - l.z) < l.length / 2 + 1)
    if (dock) docks.push({ x, z })
    stations.push({ ...p, quay, rocky, dock, sheltered })
  }
  // Taper the masonry into rock where only one paving stone would fit.
  for (const [index, p] of stations.entries()) {
    if (!p.quay) continue
    if (
      ![stations[index - 1], stations[index + 1]].some(
        (q) => q?.quay && Math.hypot(p.x - q.x, p.z - q.z) < 0.24,
      )
    )
      p.quay = false
  }
  return stations
}

// Sample the original anchor, including the length of a jetty. Use the
// settled field as a reference so sub-tile changes never reseed the coast.
export function previewWaterfront(
  coast: ReturnType<typeof waterfront>,
  before: Float32Array,
  field: Float32Array,
  stride: number,
) {
  return coast.filter(({ x, z, angle, dock }) => {
    const nx = Math.sin(angle),
      nz = Math.cos(angle)
    function changed(d: number, u = 0) {
      const i =
        Math.round(stride / 2 + (x + nx * d + nz * u) * resolution) +
        stride * Math.round(stride / 2 + (z + nz * d - nx * u) * resolution)
      return Math.abs(field[i] - before[i]) > 0.065
    }
    if (changed(0)) return false
    return (
      !dock ||
      ![0.25, 0.5, 0.8].some((d) => changed(d, -0.17) || changed(d, 0.17))
    )
  })
}
