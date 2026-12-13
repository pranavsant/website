import type { City } from './city'

// Keep the camera independent of moving boats, birds and placement animations.
export type Extent = {
  x: number
  z: number
  halfX: number
  halfZ: number
  top: number
}
export function bounds(city: City) {
  const result: Extent[] = []
  for (const [id, [kind, height, grove, soil]] of Object.entries(city)) {
    const [x, z] = id.split(',').map(Number)
    const top =
      kind === 'Tower'
        ? 2.7 + height * 0.4
        : kind === 'House'
          ? height * 0.46 + 0.56
          : kind === 'Beacon'
            ? 2
            : kind === 'Hall' || kind === 'SouthHall' || kind === 'Library'
              ? 1.25 + (height - 1) * 0.4
              : kind === 'Trees'
                ? 1.25
                : kind === 'Land'
                  ? 0
                  : 0.5
    if (soil) {
      let left = 16,
        right = 0,
        front = 0,
        back = 16
      soil.rows.forEach((row, i) => {
        if (!row) return
        left = Math.min(left, 31 - Math.clz32(row & -row))
        right = Math.max(right, 32 - Math.clz32(row))
        back = Math.min(back, i)
        front = i + 1
      })
      if (right)
        result.push({
          x: x + (left + right) / 32 - 0.5,
          z: z + (front + back) / 32 - 0.5,
          halfX: (right - left) / 32,
          halfZ: (front - back) / 32,
          top,
        })
    } else if (grove?.island) {
      for (const [u, v] of grove.points)
        result.push({ x: u, z: v, halfX: 0.46, halfZ: 0.46, top })
    } else result.push({ x, z, halfX: 0.5, halfZ: 0.5, top })
  }
  return result
}

export function framing(
  items: Extent[],
  width: number,
  height: number,
  angle = 0.59,
  pitch = 0.515,
) {
  const aspect = width / height
  const minimum = Math.max(
    height < 740 ? 10.35 : 9.65,
    (aspect < 0.8 ? 10.25 : 11.5) / aspect,
  )
  if (!items.length) return { x: 0, z: 0, y: 0.3, span: minimum }
  const c = Math.cos(angle),
    s = Math.sin(angle),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  let left = Infinity,
    right = -Infinity,
    near = -Infinity,
    far = Infinity,
    top = -Infinity,
    bottom = Infinity
  for (const lot of items) {
    const u = c * lot.x - s * lot.z,
      d = s * lot.x + c * lot.z
    const w = Math.abs(c) * lot.halfX + Math.abs(s) * lot.halfZ
    const depth = Math.abs(s) * lot.halfX + Math.abs(c) * lot.halfZ
    left = Math.min(left, u - w)
    right = Math.max(right, u + w)
    near = Math.max(near, d + depth)
    far = Math.min(far, d - depth)
    bottom = Math.min(bottom, -sp * (d + depth) - 0.2 * cp)
    top = Math.max(top, -sp * d + lot.top * cp + sp * depth * 0.42)
  }
  const u = (left + right) / 2,
    d = (near + far) / 2
  // Leave space above the tools and between the island and viewport edges.
  const span = Math.max(
    minimum,
    (right - left) / (0.86 * aspect),
    (top - bottom) / (height < 700 ? 0.59 : 0.65),
  )
  const lift = width < 700 ? 0.04 : 0.016
  return {
    x: c * u + s * d,
    z: -s * u + c * d,
    y: ((top + bottom) / 2 + d * sp - lift * span) / cp,
    span,
  }
}
