import * as T from 'three'
import { resolution, type City } from './city'

// Build one continuous surface across lot boundaries. Samples just outside
// the coast dip underwater, leaving sloped sand instead of a vertical wall.
const stride = 30 * resolution
const mid = stride / 2
const colors = [
  '#a68168',
  '#f1c586',
  '#ffe1a7',
  '#c2c966',
  '#a5bb52',
  '#94b451',
].map((c) => new T.Color(c))
const material = new T.MeshStandardMaterial({
  vertexColors: true,
  flatShading: false,
  side: T.DoubleSide,
})
export const terrain = new T.Mesh(new T.BufferGeometry(), material)
terrain.receiveShadow = true
terrain.visible = false

export function rebuildTerrain(city: City) {
  const mask = new Uint8Array(stride * stride)
  const cells: number[] = []
  for (const [id, tile] of Object.entries(city)) {
    if (!tile[3]) continue
    const [x, z] = id.split(',').map(Number)
    const first =
      (mid + (z - 0.5) * resolution) * stride + mid + (x - 0.5) * resolution
    tile[3].rows.forEach((row, v) => {
      for (let u = 0; u < resolution; u++) {
        if (!(row & (1 << u))) continue
        const i = first + v * stride + u
        mask[i] = 1
        cells.push(i)
      }
    })
  }
  terrain.geometry.dispose()
  terrain.visible = !!cells.length
  const geom = (terrain.geometry = new T.BufferGeometry())
  if (!cells.length) return
  const indices: number[] = [],
    positions: number[] = [],
    rgb: number[] = []
  const lookup = new Uint32Array(mask.length)
  // Integrate a small neighborhood for a softer coastline and a wider sandy lip.
  function vertex(i: number) {
    if (lookup[i]) return lookup[i] - 1
    const x = ((i % stride) - mid) / resolution,
      z = (Math.floor(i / stride) - mid) / resolution
    let sum = 0
    for (let v = -2; v < 2; v++) {
      const p = i + v * stride
      sum += mask[p - 2] + mask[p - 1] + mask[p] + mask[p + 1]
    }
    const height =
      sum < 8 ? -0.28 + sum * 0.01 : Math.min(0.008, -0.2 + (sum - 8) * 0.032)
    positions.push(x, height, z)
    const color =
      colors[sum < 8 ? 0 : sum < 10 ? 1 : sum < 13 ? 2 : sum < 15 ? 3 : 4]
    const blend =
      sum < 15
        ? 0
        : 0.5 +
          0.25 * Math.sin(x * 2 + z) +
          0.25 * Math.cos(z * 3 + Math.sin(x * 3))
    const grass = colors[5]
    rgb.push(
      color.r + (grass.r - color.r) * blend,
      color.g + (grass.g - color.g) * blend,
      color.b + (grass.b - color.b) * blend,
    )
    return (lookup[i] = positions.length / 3) - 1
  }
  // Include the one-sample fringe so the surface always ends below sea level.
  const seen = new Uint8Array(mask.length)
  for (const cell of cells)
    for (const i of [cell, cell - 1, cell + 1, cell - stride, cell + stride]) {
      if (seen[i]) continue
      seen[i] = 1
      const a = vertex(i),
        b = vertex(i + 1),
        c = vertex(i + stride),
        d = vertex(i + stride + 1)
      indices.push(a, c, b, b, c, d)
    }
  geom.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geom.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  geom.computeBoundingSphere()
}
