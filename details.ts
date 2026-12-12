import * as T from 'three'

export function pop(t: number) {
  return 1 + 2.6 * (t - 1) ** 3 + 1.6 * (t - 1) ** 2
}

type Piece = { matrix: T.Matrix4; color: T.Color }
export type Detail = {
  kind: string
  x: number
  y: number
  z: number
  parts: Piece[]
}
type Motion = Detail & {
  start: number
  from: number
  scale: number
  leaving: boolean
  index: number
}

// Each cluster has one shore-level pivot, so flowers stay on bushes and
// the planks and pilings of a pier move together.
export class DetailBatch extends T.Group {
  private mesh?: T.InstancedMesh
  private items: Motion[] = []
  private pending: Motion[] = []
  private transform = new T.Matrix4()
  private result = new T.Matrix4()
  private shape: T.BufferGeometry
  private material: T.Material
  constructor(shape: T.BufferGeometry, material: T.Material) {
    super()
    this.shape = shape
    this.material = material
  }

  updateLayout(layout: Detail[], animate: boolean, now: number) {
    const old = new Set(this.items)
    // Sampling a longer coastline can nudge the same stone by half a step.
    // Match nearby anchors so unchanged stretches don't replay their entrance.
    const cells = new Map<string, Motion[]>()
    const cell = (d: Detail, u = 0, v = 0) =>
      d.kind + ':' + (Math.floor(d.x * 6) + u) + ',' + (Math.floor(d.z * 6) + v)
    for (const item of old) {
      const id = cell(item)
      if (!cells.has(id)) cells.set(id, [])
      cells.get(id)!.push(item)
    }
    const items: Motion[] = []
    for (const d of layout) {
      let match: Motion | undefined
      let distance = d.kind === 'plant' || d.kind === 'stone' ? 0.001 : 0.145
      for (let u = -1; u <= 1; u++)
        for (let v = -1; v <= 1; v++) {
          for (const candidate of cells.get(cell(d, u, v)) ?? []) {
            if (!old.has(candidate)) continue
            const gap = Math.hypot(candidate.x - d.x, candidate.z - d.z)
            if (gap < distance) {
              match = candidate
              distance = gap
            }
          }
        }
      if (match) old.delete(match)
      const scale = animate ? (match?.scale ?? 0) : 1
      const continuing = animate && match && !match.leaving ? match : undefined
      items.push({
        ...d,
        scale,
        from: continuing?.from ?? scale,
        start: continuing?.start ?? now,
        leaving: false,
        index: 0,
      })
    }
    if (animate)
      for (const item of old) {
        if (item.scale <= 0) continue
        if (!item.leaving) {
          item.leaving = true
          item.from = item.scale
          item.start = now
        }
        items.push(item)
      }
    this.items = items
    this.pending = items.filter((d) => d.leaving || d.from !== 1)
    if (this.mesh) {
      this.remove(this.mesh)
      this.mesh.dispose()
      this.mesh = undefined
    }
    if (!items.length) return
    const mesh = (this.mesh = new T.InstancedMesh(
      this.shape,
      this.material,
      items.reduce((n, d) => n + d.parts.length, 0),
    ))
    mesh.receiveShadow = mesh.castShadow = true
    mesh.frustumCulled = false
    let i = 0
    for (const item of items) {
      item.index = i
      for (const part of item.parts) mesh.setColorAt(i++, part.color)
      this.place(item)
    }
    this.add(mesh)
  }

  private place(d: Motion) {
    const s = d.scale
    this.transform
      .makeScale(s, s, s)
      .setPosition(d.x * (1 - s), d.y * (1 - s), d.z * (1 - s))
    let i = d.index
    for (const part of d.parts)
      this.mesh!.setMatrixAt(
        i++,
        this.result.multiplyMatrices(this.transform, part.matrix),
      )
  }

  tick(now: number, reduced: boolean) {
    if (!this.pending.length) return false
    this.pending = this.pending.filter((d) => {
      const t = reduced
        ? 1
        : T.MathUtils.clamp((now - d.start) / (d.leaving ? 190 : 360), 0, 1)
      d.scale = d.leaving
        ? d.from * (1 - t * t * (3 - 2 * t))
        : T.MathUtils.lerp(d.from, 1, pop(t))
      this.place(d)
      if (t === 1) d.from = d.scale
      return t < 1
    })
    const mesh = this.mesh!
    mesh.instanceMatrix.needsUpdate = true
    if (!this.pending.length) {
      // Departing groups are packed at the end of the instance buffer.
      this.items = this.items.filter((d) => !d.leaving)
      mesh.count = this.items.reduce((n, d) => n + d.parts.length, 0)
    }
    return true
  }
}
