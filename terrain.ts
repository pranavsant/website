import * as T from 'three'
import { random } from './models'
import { key, resolution, type City } from './city'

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

// A single instanced mesh for shoreline stones, little shrubs and flowers.
// World-space seeds keep untouched banks still as the brush moves.
const pebble = new T.DodecahedronGeometry(0.5)
const matte = new T.MeshStandardMaterial()
let details: T.InstancedMesh | undefined
function dressBanks(city: City, field: Float32Array, indices: number[]) {
  const shapes: T.Matrix4[] = [],
    colors: T.Color[] = []
  const pose = new T.Object3D()
  for (const i of indices) {
    const f = field[i]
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
    const size = 0.12 + rand() * (stone ? 0.19 : 0.13)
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
      shapes.push(pose.matrix.clone())
      colors.push(new T.Color(color))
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
  if (details) {
    terrain.remove(details)
    details.dispose()
  }
  details = new T.InstancedMesh(pebble, matte, shapes.length)
  details.receiveShadow = details.castShadow = true
  shapes.forEach((shape, i) => {
    details!.setMatrixAt(i, shape)
    details!.setColorAt(i, colors[i])
  })
  terrain.add(details)
}

export function rebuildTerrain(city: City) {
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
  dressBanks(city, field, banks)
  return shore
}
