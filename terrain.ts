import { world } from './motion'
import { DetailBatch, type Detail } from './details'
import * as T from 'three'
import { waterfront, previewWaterfront } from './waterfront'
import { random } from './models'
import { key, resolution, type City, type Point } from './city'
import { roadWidth, type Streets } from './neighborhood'

// The terrain vertices and the water shader sample the very same coastline.
export const stride = 32 * resolution
const mid = stride / 2
const wet = new T.Color('#c58d62')
const sand = new T.Color('#f2cc94')
const meadow = new T.Color('#99b860')
const grass = new T.Color('#78a558')
const material = new T.MeshStandardMaterial({ vertexColors: true })
export const terrain = new T.Mesh(new T.BufferGeometry(), material)
terrain.receiveShadow = true
terrain.visible = false

// Batch the shoreline details into two instanced meshes.
// World-space seeds keep untouched banks still as the brush moves.
const pebble = new T.DodecahedronGeometry(0.5)
const matte = new T.MeshStandardMaterial()
const block = new T.BoxGeometry()
const stones = new DetailBatch(pebble, matte)
const structures = new DetailBatch(block, matte)
export const decoration = new T.Group()
decoration.add(stones, structures)
export function animateDetails(now: number, reduced: boolean) {
  const a = stones.tick(now, reduced)
  const b = structures.tick(now, reduced)
  return a || b
}
export const docks: { x: number; z: number }[] = []
let settled:
  | { field: Float32Array; coast: ReturnType<typeof waterfront> }
  | undefined
function dressBanks(
  city: City,
  original: City,
  paths: Streets,
  field: Float32Array,
  indices: number[],
  preview: boolean,
  animate: boolean,
) {
  // Keep the last completed layout for the whole stroke. A moving bank
  // may cover existing details, but it cannot spawn new ones mid-drag.
  if (!preview)
    settled = { field, coast: waterfront(original, field, stride, indices) }
  if (!settled) return // First stroke after loading an empty map
  const coast = preview
    ? previewWaterfront(settled.coast, settled.field, field, stride)
    : settled.coast

  docks.length = 0
  const layout: Detail[] = []
  let current: Detail
  function group(kind: string, x: number, y: number, z: number) {
    current = { kind, x, y, z, parts: [] }
    layout.push(current)
  }
  const pose = new T.Object3D()
  // The meadow scattering pass covers empty ground between lots. Keep
  // decorative bushes off the asphalt, including corners and short ends.
  const pavement: [Point, Point][] = []
  for (const [id, edges] of paths) {
    const start = original[id][3]!.site!.lane!
    for (const { end, via } of edges) {
      if (via) pavement.push([start, via])
      pavement.push([via ?? start, end])
    }
  }
  for (const i of indices) {
    const f = field[i]
    if (preview && f !== settled.field[i]) continue
    const stone = f > 0.48 && f < 0.65
    if (!stone && f < 0.94) continue
    const u = i % stride,
      v = Math.floor(i / stride)
    const rand = random(u, v)
    if (rand() > (stone ? 0.019 : f < 1 ? 0.013 : 0.0028)) continue
    const x = (u - mid) / resolution,
      z = (v - mid) / resolution
    const tile = city[key(Math.round(x), Math.round(z))]
    if (!tile?.[3] || tile[3].site || tile[3].link) continue
    if (
      !stone &&
      pavement.some(([a, b]) => {
        const dx = b[0] - a[0],
          dz = b[1] - a[1]
        const t = T.MathUtils.clamp(
          ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz),
          0,
          1,
        )
        return (
          (x - a[0] - t * dx) ** 2 + (z - a[1] - t * dz) ** 2 <
          (roadWidth / 2 + 0.14) ** 2
        )
      })
    )
      continue
    const size = 0.12 + rand() * (stone ? 0.19 : 0.13)
    group(stone ? 'stone' : 'plant', x, stone ? -0.2 : 0, z)
    const angle = rand() * Math.PI * 2
    const put = (
      offset: number,
      y: number,
      scale: number,
      h: number,
      color: string,
    ) => {
      pose.position.set(
        x + offset * Math.cos(angle),
        y,
        z + offset * Math.sin(angle),
      )
      pose.rotation.set(0.12, rand() * Math.PI, 0.21)
      pose.scale.set(scale, scale * h, scale * 0.84)
      pose.updateMatrix()
      current.parts.push({
        matrix: pose.matrix.clone(),
        color: new T.Color(color),
      })
    }
    if (stone) {
      put(0, -0.18, size, 0.86, rand() < 0.5 ? '#a18772' : '#b99e81')
      put(size * 0.58, -0.184, size * 0.63, 0.74, '#cead8c')
    } else {
      put(0, 0.012, size, 0.92, rand() < 0.5 ? '#477d44' : '#739741')
      put(-size * 0.57, 0.014, size * 0.67, 0.79, '#96b044')
      put(size * 0.57, 0.016, size * 0.58, 0.8, '#59893f')
      if (rand() < 0.55)
        put(
          0.023,
          size * 0.39,
          size * 0.42,
          0.63,
          rand() < 0.5 ? '#fff2aa' : '#ef8773',
        )
    }
  }
  const now = world.time
  for (const boxes of [false, true]) {
    for (const { x, z, angle, k, quay, rocky, dock, sheltered } of coast) {
      const rand = random(Math.round(x * 53), Math.round(z * 53))
      const nx = Math.sin(angle),
        nz = Math.cos(angle)
      function add(
        u: number,
        y: number,
        d: number,
        w: number,
        h: number,
        depth: number,
        color: string,
      ) {
        pose.position.set(x + nx * d + nz * u, y, z + nz * d - nx * u)
        pose.rotation.set(
          boxes ? 0 : 0.23,
          angle + (boxes ? 0 : rand() * 2),
          boxes ? 0 : rand() * 0.42,
        )
        pose.scale.set(w, h, depth)
        pose.updateMatrix()
        current.parts.push({
          matrix: pose.matrix.clone(),
          color: new T.Color(color),
        })
      }
      if (!boxes) {
        if (
          rocky &&
          !dock &&
          (!quay || rand() < 0.32) &&
          (!sheltered || rand() < 0.45)
        ) {
          group('rocks', x, -0.2, z)
          const size = (0.2 + rand() * 0.23) * (sheltered ? 0.58 : 1)
          const d = quay ? 0.17 : sheltered ? -0.025 : 0.03 + rand() * 0.1
          add(
            0,
            -0.18,
            d,
            size,
            size * 0.85,
            size * 0.91,
            rand() < 0.5 ? '#a88e7a' : '#beaa91',
          )
          add(
            0.11,
            -0.19,
            d + 0.11,
            size * 0.58,
            size * 0.5,
            size * 0.61,
            '#d6b695',
          )
          if (!quay && rand() < 0.32) {
            add(0.02, -0.02, -0.21, 0.23, 0.19, 0.22, '#678e42')
            add(-0.1, -0.01, -0.24, 0.15, 0.14, 0.16, '#9cb24c')
          }
        }
        continue
      }
      if (quay) {
        group('wall', x, -0.2, z)
        add(
          0,
          -0.123,
          -0.065,
          0.237,
          0.251,
          0.235,
          k % 2 ? '#c89e7b' : '#d6b18c',
        )
        const step = (k % 2) * 0.002
        add(
          0,
          0.008 + step,
          -0.09,
          0.246,
          0.04,
          0.312,
          k % 2 ? '#eacda5' : '#e8c89f',
        )
        add(0, 0.031 + step, 0.036, 0.239, 0.022, 0.071, '#fff1ca')
        if (k % 9 === 2 && !dock) {
          group('lamp', x, 0.03, z)
          add(0, 0.06, -0.19, 0.068, 0.095, 0.068, '#3c504d')
          add(0, 0.226, -0.19, 0.024, 0.305, 0.024, '#34494a')
          add(0, 0.345, -0.19, 0.097, 0.032, 0.097, '#334548')
          add(0, 0.413, -0.19, 0.083, 0.111, 0.083, '#ffca57')
          add(0, 0.473, -0.19, 0.128, 0.032, 0.128, '#304c4d')
          add(0, 0.506, -0.19, 0.067, 0.038, 0.067, '#304c4d')
        }
        if (k % 4 === 0 && !dock) {
          group('post', x, -0.2, z)
          add(0, -0.075, 0.09, 0.053, 0.36, 0.053, '#845640')
          add(0, 0.106, 0.09, 0.06, 0.025, 0.06, '#ffe5bc')
        }
      }
      if (dock) {
        group('dock', x, -0.18, z)
        docks.push({ x: x + nx * 0.41, z: z + nz * 0.41 })
        for (let n = 0; n < 11; n++)
          add(
            0,
            -0.011,
            -0.18 + n * 0.101,
            0.41,
            0.055,
            0.096,
            n % 2 ? '#bc7748' : '#d19461',
          )
        for (const u of [-0.18, 0.18])
          for (const d of [0.14, 0.78]) {
            add(u, -0.082, d, 0.057, 0.375, 0.057, '#7e5240')
            add(u, 0.108, d, 0.063, 0.027, 0.063, '#fff1cb')
          }
      }
    }
    ;(boxes ? structures : stones).updateLayout(layout, animate, now)
    layout.length = 0
  }
}

export function rebuildTerrain(
  city: City,
  original: City,
  paths: Streets,
  preview: boolean,
  animate = false,
) {
  const sums = new Uint32Array(stride * stride)
  let left = stride,
    right = 0,
    top = stride,
    bottom = 0
  for (const [id, tile] of Object.entries(city)) {
    if (tile[0] === 'Bridge' && !tile[3]) continue
    const [x, z] = id.split(',').map(Number)
    const u = mid + (x - 0.5) * resolution,
      v = mid + (z - 0.5) * resolution
    left = Math.min(left, u)
    right = Math.max(right, u + resolution)
    top = Math.min(top, v)
    bottom = Math.max(bottom, v + resolution)
    for (let j = 0; j < resolution; j++) {
      const row = tile[3] ? tile[3].rows[j] : 0xffff
      for (let k = 0; k < resolution; k++)
        sums[(v + j + 1) * stride + u + k + 1] = (row >> k) & 1
    }
  }
  // Summed areas give us a rounded beach profile and a broader band of
  // shallow water in constant time per vertex, even in enclosed ponds.
  for (let j = top; j <= bottom; j++) {
    let row = 0
    for (
      let i = (j + 1) * stride + left + 1;
      i <= (j + 1) * stride + right + 1;
      i++
    ) {
      row += sums[i]
      sums[i] = sums[i - stride] + row
    }
  }
  function coverage(x: number, z: number, r: number) {
    const a = Math.max(0, x - r),
      b = Math.min(right, x + r)
    const c = Math.max(0, z - r) * stride,
      d = Math.min(bottom, z + r) * stride
    if (b <= a || d <= c) return 0
    return (sums[d + b] - sums[c + b] - sums[d + a] + sums[c + a]) / (4 * r * r)
  }
  const shore = new Uint8Array(stride * stride * 2)
  const field = new Float32Array(stride * stride)
  for (
    let z = Math.max(0, top - 16);
    z <= Math.min(stride - 1, bottom + 16);
    z++
  ) {
    for (
      let x = Math.max(0, left - 16);
      x <= Math.min(stride - 1, right + 16);
      x++
    ) {
      const i = z * stride + x
      const density = (field[i] =
        0.65 * coverage(x, z, 4) + 0.35 * coverage(x, z, 6))
      shore[2 * i] = Math.round(255 * density)
      shore[2 * i + 1] = Math.round(255 * coverage(x, z, 16))
    }
  }
  terrain.geometry.dispose()
  const geom = (terrain.geometry = new T.BufferGeometry())
  const indices: number[] = [],
    positions: number[] = [],
    rgb: number[] = []
  const banks: number[] = []
  const lookup = new Uint32Array(field.length)
  const color = new T.Color()
  const smooth = T.MathUtils.smoothstep
  function vertex(i: number) {
    if (lookup[i]) return lookup[i] - 1
    const x = ((i % stride) - mid) / resolution,
      z = (Math.floor(i / stride) - mid) / resolution
    banks.push(i)
    const f = field[i]
    const height = -0.255 + 0.251 * smooth(f, 0.29, 0.97)
    positions.push(x, height, z)
    const mottling =
      0.5 +
      0.21 * Math.sin(x * 2 + z) +
      0.21 * Math.cos(z * 3 + Math.sin(x * 3)) +
      0.08 * Math.sin(x * 6 - z * 7)
    color
      .copy(wet)
      .lerp(sand, smooth(f, 0.35, 0.62))
      .lerp(meadow, smooth(f, 0.65, 0.9))
      .lerp(grass, mottling * smooth(f, 0.81, 1))
    rgb.push(color.r, color.g, color.b)
    return (lookup[i] = positions.length / 3) - 1
  }
  for (let z = top - 3; z < bottom + 3; z++)
    for (let x = left - 3; x < right + 3; x++) {
      const i = z * stride + x
      if (
        Math.max(
          field[i],
          field[i + 1],
          field[i + stride],
          field[i + stride + 1],
        ) < 0.39
      )
        continue
      const a = vertex(i),
        b = vertex(i + 1),
        c = vertex(i + stride),
        d = vertex(i + stride + 1)
      indices.push(a, c, b, b, c, d)
    }
  terrain.visible = indices.length > 0
  geom.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geom.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  geom.computeBoundingSphere()
  dressBanks(city, original, paths, field, banks, preview, animate)
  return shore
}
