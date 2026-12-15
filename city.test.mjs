import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crossing, edit } from './city.ts'

const garden = ['Trees', 1]
test('bridges choose the shorter crossing and preserve the other banks', () => {
  const city = { '-1,0': garden, '2,0': garden, '0,1': garden, '0,-1': garden }
  assert.deepEqual(edit(city, '0,0', 'Bridge'), {
    ...city,
    '0,0': ['Bridge', 2],
  })
  assert.equal(edit(city, '0,1', 'Bridge'), undefined)
  assert.equal(city['0,0'], undefined)
})
test('the entire five-tile channel is one edit from either end', () => {
  const banks = { '-3,0': garden, '3,0': garden }
  const full = edit(banks, '-2,0', 'Bridge')
  assert.deepEqual(full, edit(banks, '2,0', 'Bridge'))
  for (let x = -2; x <= 2; x++) assert.deepEqual(full[x + ',0'], ['Bridge', 1])
  const gap = edit(full, '0,0', 'Erase')
  assert.deepEqual(edit(gap, '0,0', 'Bridge'), full)
  assert.equal(crossing({ '-3,0': garden, '4,0': garden }, '0,0'), undefined)
})
test('open water and parallel bridges are not landing points', () => {
  assert.equal(crossing({ '1,0': garden }, '0,0'), undefined)
  assert.equal(
    crossing({ '1,0': garden, '-1,0': ['Bridge', 2] }, '0,0'),
    undefined,
  )
})

import { Stroke } from './city.ts'
test('a stroke can revisit a cell without stacking or erasing twice', () => {
  const before = { '0,0': ['House', 3], '1,0': ['Tower', 2] }
  const s = new Stroke(before, 'Erase', 1)
  for (const id of ['0,0', '1,0', '0,0']) s.stamp(id, [0, 0])
  assert.deepEqual(s.draft, { '0,0': ['House', 2], '1,0': ['Tower', 1] })
  assert.equal(before['0,0'][1], 3)
  const build = new Stroke({}, 'House')
  for (let i = 0; i < 10; i++) build.stamp('1,1', [1, 1])
  assert.deepEqual(build.draft['1,1'], ['House', 1])
})
for (const [kind, limit] of [
  ['House', 7],
  ['Tower', 4],
])
  test(
    kind + ' taps wrap at the limit but painting preserves finished buildings',
    () => {
      let city = {}
      for (let height = 1; height <= limit; height++) {
        city = edit(city, '0,0', kind)
        assert.deepEqual(city['0,0'], [kind, height])
      }
      const paint = new Stroke(city, kind)
      paint.stamp('0,0', [0, 0])
      paint.stamp('1,0', [1, 0])
      assert.deepEqual(paint.draft, { '0,0': [kind, limit], '1,0': [kind, 1] })
      assert.deepEqual(edit(city, '0,0', kind)['0,0'], [kind, 1])
      assert.deepEqual(city['0,0'], [kind, limit])
      const land = new Stroke({}, 'Land', 2)
      land.stamp('0,0', [0, 0])
      const single = edit(land.draft, '0,0', kind, [0.18, 0.09])
      let built = single
      for (let i = 0; i < limit; i++) built = edit(built, '0,0', kind)
      assert.deepEqual(built, single)
    },
  )
test('freehand tree locations survive saving, space across borders and respect buildings', () => {
  const city = { '2,0': ['House', 2] }
  const s = new Stroke(city, 'Trees')
  for (const x of [0.43, 0.54, 0.92, 1.94]) s.stamp('0,0', [x, 0.06])
  assert.deepEqual(s.draft['0,0'][2].points, [[0.43, 0.06]])
  assert.deepEqual(s.draft['1,0'][2].points, [[0.92, 0.06]])
  assert.deepEqual(s.draft['2,0'], city['2,0'])
  assert.deepEqual(JSON.parse(JSON.stringify(s.draft)), s.draft)
})
test('large tree brushes spread beyond one lot without affecting old gardens', () => {
  const s = new Stroke({ '0,0': garden }, 'Trees', 2)
  s.stamp('0,0', [0, 0])
  assert.ok(Object.keys(s.draft).length > 2)
  assert.notEqual(s.draft['0,0'][2]?.garden, false)
})
test('small erase can remove individual painted trees and restore water', () => {
  const trees = new Stroke({}, 'Trees')
  trees.stamp('0,0', [-0.25, 0.1])
  trees.stamp('0,0', [0.25, 0.1])
  const erase = new Stroke(trees.draft, 'Erase')
  erase.stamp('0,0', [-0.25, 0.1])
  assert.deepEqual(erase.draft['0,0'][2].points, [[0.25, 0.1]])
  erase.stamp('0,0', [0.25, 0.1])
  assert.deepEqual(erase.draft, {})
  assert.equal(trees.draft['0,0'][2].points.length, 2)
})

import { groundAt, withTreeBanks } from './city.ts'
test('land merges across lot edges and water only carves the brushed channel', () => {
  const land = new Stroke({}, 'Land', 2)
  land.stamp('0,0', [0, 0])
  assert.ok(groundAt(land.draft, 0.5, 0))
  const water = new Stroke(land.draft, 'Water')
  for (let i = -20; i <= 20; i++) {
    const z = i / 10,
      x = 0.5 + 0.24 * Math.sin(z * 3)
    water.stamp(Math.round(x) + ',' + Math.round(z), [x, z])
  }
  assert.ok(!groundAt(water.draft, 0.5, 0))
  assert.ok(groundAt(water.draft, 0, 0))
  assert.ok(groundAt(water.draft, 1, 0))
  assert.ok(groundAt(land.draft, 0.5, 0))
  assert.deepEqual(JSON.parse(JSON.stringify(water.draft)), water.draft)
})
test('erasing a planted tree restores its painted land', () => {
  const land = new Stroke({}, 'Land')
  land.stamp('0,0', [0, 0])
  const tree = new Stroke(land.draft, 'Trees')
  tree.stamp('0,0', [0, 0])
  assert.equal(tree.draft['0,0'][0], 'Trees')
  const erase = new Stroke(tree.draft, 'Erase')
  erase.stamp('0,0', [0, 0])
  assert.deepEqual(erase.draft, land.draft)
})

test('buildings face the coast and keep a stable dry foundation as floors change', () => {
  const s = new Stroke({}, 'Land', 2)
  s.stamp('0,0', [0, 0])
  const built = edit(s.draft, '1,0', 'House', [1.26, 0.15])
  const site = built['1,0'][3].site
  assert.ok(Math.sin(site.angle) > 0.9)
  assert.ok(Math.abs(site.x - 1.26) < 0.01)
  const taller = edit(built, '1,0', 'House')
  assert.deepEqual(taller['1,0'][3].site, site)
  assert.deepEqual(edit(edit(taller, '1,0', 'Erase'), '1,0', 'Erase'), s.draft)
  const cut = new Stroke(taller, 'Water')
  cut.stamp('1,0', [0.53, -0.4])
  assert.deepEqual(cut.draft['1,0'][3].site, site)
  cut.stamp('1,0', [1.26, 0.15])
  assert.equal(cut.draft['1,0'][0], 'Land')
})
test('a thin sliver of painted shore cannot support a house', () => {
  const land = new Stroke({}, 'Land')
  land.stamp('0,0', [0, 0])
  assert.equal(edit(land.draft, '1,0', 'House'), undefined)
})
test('a bridge crosses a diagonal painted canal and erases back to the original banks', () => {
  const land = new Stroke({}, 'Land', 2)
  land.stamp('0,0', [0, 0])
  const canal = new Stroke(land.draft, 'Water')
  for (let i = -18; i <= 18; i++) canal.stamp('0,0', [i / 10, i / 10])
  const built = edit(canal.draft, '0,0', 'Bridge', [0, 0])
  const link = built['0,0'][3].link
  assert.ok(Math.abs(Math.abs(Math.sin(link.angle)) - Math.SQRT1_2) < 0.01)
  assert.ok(link.length < 1.1)
  assert.deepEqual(edit(built, '0,0', 'Erase'), canal.draft)
})

test('cutting away a distant bank removes the unsupported crossing', () => {
  const land = new Stroke({}, 'Land', 2)
  land.stamp('0,0', [0, 0])
  const channel = new Stroke(land.draft, 'Water', 1)
  for (let i = -20; i <= 20; i++) channel.stamp('0,0', [i / 10, 0])
  const connected = edit(channel.draft, '0,0', 'Bridge', [0, 0])
  assert.ok(connected['0,0'][3].link)
  const cut = new Stroke(connected, 'Water')
  cut.stamp('0,1', [0, 0.8])
  assert.equal(cut.draft['0,0'], undefined)
  assert.equal(connected['0,0'][0], 'Bridge')
})
test('a pond inside town keeps dry corners and trees outside the cut', () => {
  const town = {}
  for (let x = -1; x <= 1; x++)
    for (let z = -1; z <= 1; z++) town[x + ',' + z] = garden
  const water = new Stroke(town, 'Water', 2)
  water.stamp('0,0', [0, 0])
  assert.equal(water.draft['0,0'], undefined)
  assert.equal(groundAt(water.draft, 1, 0), false)
  assert.equal(groundAt(water.draft, 1.3, 0), true)
  assert.equal(groundAt(water.draft, 1, 1), true)
  assert.equal(water.draft['1,1'][0], 'Trees')
  assert.equal(Object.keys(town).length, 9)
  assert.equal(groundAt(town, 0, 0), true)
})

import { bounds, framing } from './framing.ts'
import { initial } from './city.ts'
test('camera centers uneven expansion, even after rotating or resizing', () => {
  const city = initial()
  const growth = new Stroke(city, 'Land', 2)
  for (let x = 4; x <= 13; x++) growth.stamp(x + ',0', [x, 0])
  const items = bounds(growth.draft)
  assert.ok(framing(items, 1280, 800).x > 3)
  for (const [w, h] of [
    [1280, 800],
    [390, 844],
    [844, 390],
  ]) {
    for (const angle of [0.59, 1.57, 3.9]) {
      const { x, z, y, span } = framing(items, w, h, angle)
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const sides = items.flatMap((lot) => {
        const u = (lot.x - x) * c - (lot.z - z) * s
        const r = Math.abs(c) * lot.halfX + Math.abs(s) * lot.halfZ
        const v = -((lot.x - x) * s + (lot.z - z) * c) * Math.sin(0.515)
        assert.ok(v + (lot.top - y) * Math.cos(0.515) < span * 0.45)
        assert.ok(v - (0.2 + y) * Math.cos(0.515) > -span * 0.39)
        return [u - r, u + r]
      })
      assert.ok(Math.abs(Math.max(...sides) + Math.min(...sides)) < 1e-6)
      assert.ok(Math.max(...sides) <= ((span * w) / h) * 0.431)
    }
  }
  assert.deepEqual(
    framing(bounds(JSON.parse(JSON.stringify(growth.draft))), 1280, 800),
    framing(items, 1280, 800),
  )
  assert.ok(framing([], 1280, 800).span > 0)
})

test('tree banks merge across parcel boundaries and can be carved and refilled', () => {
  const trees = new Stroke({}, 'Trees')
  for (const x of [0.47, 0.92, 6]) trees.stamp('0,0', [x, 0])
  const banks = withTreeBanks(trees.draft)
  assert.ok(groundAt(banks, 0.51, 0.4))
  assert.ok(!groundAt(banks, 0.51, 0.54))
  const land = new Stroke(trees.draft, 'Land', 1)
  land.stamp('0,1', [0.3, 0.87])
  assert.ok(groundAt(land.draft, 0.51, 0.54))
  assert.equal(land.draft['6,0'], trees.draft['6,0'])
  for (const x of [0.47, 0.92]) assert.ok(groundAt(land.draft, x, -0.38))
  const water = new Stroke(land.draft, 'Water')
  water.stamp('0,0', [0.4, 0])
  assert.ok(!groundAt(water.draft, 0.51, 0))
  assert.equal(water.draft['0,0'][0], 'Land')
  assert.equal(water.draft['1,0'][0], 'Trees')
  const refill = new Stroke(water.draft, 'Land')
  refill.stamp('0,0', [0.4, 0])
  assert.ok(groundAt(refill.draft, 0.51, 0))
  assert.equal(trees.draft['0,0'][2].island, true)
})

test('a narrow canal follows the same curve through town and painted ground', () => {
  const land = new Stroke(
    { '0,0': ['House', 2], '0,1': ['Tower', 1] },
    'Land',
    2,
  )
  land.stamp('0,0', [0, 0])
  const water = new Stroke(land.draft, 'Water')
  for (let i = -15; i <= 15; i++)
    water.stamp(Math.round(i / 10) + ',0', [i / 10, 0])
  for (let i = -15; i <= 15; i++) {
    assert.ok(!groundAt(water.draft, i / 10, 0))
    assert.ok(groundAt(water.draft, i / 10, 0.44))
  }
  assert.deepEqual(water.draft['0,1'], ['Tower', 1])
  assert.deepEqual(land.draft['0,0'], ['House', 2])
})

import { waterfront, waterline } from './waterfront.ts'
import { resolution } from './city.ts'

function roundCoast(inner = 0) {
  const stride = 160
  const field = new Float32Array(stride * stride)
  const vertices = []
  for (let i = 0; i < field.length; i++) {
    const r =
      Math.hypot(
        (i % stride) - stride / 2,
        Math.floor(i / stride) - stride / 2,
      ) / resolution
    const depth = inner ? Math.min(r - inner, 3 - r) : 3 - r
    field[i] = Math.max(0, Math.min(1, 0.5 + depth * 2))
    if (field[i] > 0.01) vertices.push(i)
  }
  return [field, stride, vertices]
}
test('waterfront follows the actual coast with outward facing, evenly spaced stones', () => {
  const points = waterline(...roundCoast(0.33))
  assert.ok(points.length > 80)
  for (const [i, p] of points.entries()) {
    const q = points[(i + 1) % points.length]
    assert.ok(Math.abs(Math.hypot(p.x, p.z) - 3) < 0.01)
    assert.ok(Math.abs(Math.hypot(p.x - q.x, p.z - q.z) - 0.21) < 0.01)
    assert.ok(p.x * Math.sin(p.angle) + p.z * Math.cos(p.angle) > 2.99)
  }
})
test('piers are spaced on open water and stone quays follow nearby development', () => {
  const land = new Stroke({}, 'Land', 2)
  for (let x = -2; x <= 2; x++)
    for (let z = -2; z <= 2; z++) land.stamp(x + ',' + z, [x, z])
  const coast = roundCoast(1.4)
  const shore = waterfront(land.draft, ...coast)
  assert.ok(!shore.some((p) => p.quay))
  const docks = shore.filter((p) => p.dock)
  assert.ok(docks.length > 0)
  for (const d of docks) {
    assert.ok(Math.hypot(d.x, d.z) > 2.9)
    assert.ok(
      docks.every((p) => p === d || Math.hypot(p.x - d.x, p.z - d.z) > 4.7),
    )
  }
  const built = edit(land.draft, '2,0', 'House', [2, 0])
  const developed = waterfront(built, ...coast)
  assert.ok(developed.some((p) => p.quay))
  assert.ok(developed.filter((p) => p.quay).every((p) => p.x > 0))
  assert.deepEqual(waterfront(land.draft, ...coast), shore)
})

import { previewWaterfront } from './waterfront.ts'
test('dragging freezes untouched shoreline details and hides covered piers', () => {
  const land = new Stroke({}, 'Land', 2)
  for (let x = -2; x <= 2; x++)
    for (let z = -2; z <= 2; z++) land.stamp(x + ',' + z, [x, z])
  const [before, stride, vertices] = roundCoast()
  const coast = waterfront(land.draft, before, stride, vertices)
  const pier = coast.find((p) => p.dock)
  assert.ok(pier)
  const untouched = coast.filter(
    (p) => Math.hypot(p.x - pier.x, p.z - pier.z) > 2,
  )
  assert.ok(untouched.length > 20)
  for (const value of [0, 1]) {
    const field = before.slice()
    let previous = coast
    for (let step = 1; step <= 12; step++) {
      for (let i = 0; i < field.length; i++) {
        const x = ((i % stride) - stride / 2) / resolution,
          z = (Math.floor(i / stride) - stride / 2) / resolution
        if (Math.hypot(x - pier.x, z - pier.z) < step / 8) field[i] = value
      }
      const preview = previewWaterfront(coast, before, field, stride)
      assert.ok(preview.every((p) => previous.includes(p)))
      assert.ok(untouched.every((p) => preview.includes(p)))
      assert.ok(!preview.includes(pier))
      previous = preview
    }
  }
  assert.deepEqual(previewWaterfront(coast, before, before, stride), coast)
})

import * as T from 'three'
import { DetailBatch, pop } from './details.ts'

test('shoreline parts pop as one, keep their progress during painting and shrink away', () => {
  const batch = new DetailBatch(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial(),
  )
  const group = (x) => ({
    kind: 'dock',
    x,
    y: 0,
    z: 0,
    parts: [0, 1].map((z) => ({
      color: new T.Color(),
      matrix: new T.Matrix4().makeTranslation(x, 0, z),
    })),
  })
  const matrix = (i) => {
    const m = new T.Matrix4()
    batch.children[0].getMatrixAt(i, m)
    return m.elements
  }
  const initial = group(2),
    next = group(4)
  batch.updateLayout([initial], false, 0)
  batch.updateLayout([initial, next], true, 100)
  assert.equal(matrix(0)[0], 1)
  assert.equal(matrix(2)[0], 0)
  batch.tick(160, false)
  assert.ok(Math.abs(matrix(2)[0] - pop(1 / 6)) < 1e-6)
  assert.equal(matrix(3)[14], matrix(2)[0])
  assert.equal(matrix(3)[12], 4)
  batch.updateLayout([initial, next], true, 165)
  batch.tick(310, false)
  assert.ok(matrix(2)[0] > 1)
  batch.tick(460, false)
  assert.equal(matrix(2)[0], 1)
  batch.updateLayout([initial], true, 500)
  batch.tick(595, false)
  assert.equal(matrix(0)[0], 1)
  assert.equal(matrix(2)[0], 0.5)
  batch.updateLayout([initial], true, 600)
  batch.tick(691, false)
  assert.equal(batch.children[0].count, 2)
  assert.equal(batch.tick(700, false), false)
})
test('reversing an exit resumes from its current scale and reduced motion settles immediately', () => {
  const batch = new DetailBatch(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial(),
  )
  const rock = {
    kind: 'rocks',
    x: 1,
    y: -0.2,
    z: 2,
    parts: [{ matrix: new T.Matrix4(), color: new T.Color() }],
  }
  batch.updateLayout([rock], false, 0)
  batch.updateLayout([], true, 10)
  batch.tick(105, false)
  batch.updateLayout([rock], true, 105)
  assert.equal(batch.children[0].instanceMatrix.array[0], 0.5)
  batch.tick(106, true)
  assert.equal(batch.children[0].instanceMatrix.array[0], 1)
  batch.updateLayout([], false, 107)
  assert.equal(batch.children.length, 0)
})

import { WorldClock } from './motion.ts'
import { sailingCourse } from './routes.ts'

test('a rotation preserves the last frame and discards the whole hold interval', () => {
  const clock = new WorldClock()
  clock.tick(123)
  clock.setPaused(true, 130)
  clock.tick(290)
  clock.setPaused(true, 370)
  clock.tick(5000)
  assert.equal(clock.time, 123)
  clock.setPaused(false, 10000)
  // An already-queued animation frame can predate pointerup.
  clock.tick(9999)
  clock.tick(10016)
  assert.equal(clock.time, 139)
})

test('the central walk reaches Sproul through the gate, and edits interrupt routes', () => {
  const city = initial()
  const graph = footpaths(city)
  assert.ok(graph.get('-1,1').links.includes(graph.get('-1,2')))
  assert.ok(graph.get('-1,2').links.includes(graph.get('-1,3')))
  const cut = footpaths(edit(edit(city, '-1,2', 'House'), '-1,4', 'Water'))
  assert.ok(!cut.has('-1,2') && !cut.has('-1,3.58'))
})

test('boats clear the starter campus and islands added offshore', () => {
  const city = edit(initial(), '7,7', 'Tower')
  const sail = sailingCourse(city)
  for (let i = 0; i <= 720; i++) {
    const { x, z, angle } = sail(i / 720)
    for (const d of [-0.42, 0, 0.42])
      assert.ok(
        !city[
          Math.round(x + d * Math.cos(angle)) +
            ',' +
            Math.round(z - d * Math.sin(angle))
        ],
      )
  }
})

test('boat paths leave room for the pier beyond the last occupied lot', () => {
  const dock = { x: 0, z: 1.1 }
  const sail = sailingCourse({ '0,0': ['Land', 1] }, [dock])
  for (let i = 0; i < 360; i++) {
    const { x, z } = sail(i / 360)
    assert.ok(Math.hypot(x - dock.x, z - dock.z) > 0.9)
  }
})

import { footpaths, walkers } from './walks.ts'
test('walks follow connected paths, stop at destinations and finish indoors', () => {
  const campus = initial()
  const graph = footpaths(campus)
  assert.ok(graph.get('1,2').links.includes(graph.get('2,2')))
  assert.ok(!footpaths(edit(campus, '1,2', 'House')).has('1,2'))
  const crowd = walkers()
  crowd.layout(campus)
  let last = new Map(),
    sat = false,
    chatted = false,
    crossed = false
  for (let i = 0; i < 3600; i++) {
    crowd.advance(0.1, i < 2700 ? 1 : 0.2)
    const current = new Map(crowd.poses().map((p) => [p.id, p]))
    for (const [id, p] of current) {
      const old = last.get(id)
      if (old) assert.ok(Math.hypot(p.x - old.x, p.z - old.z) < 0.08)
      if (p.sit > 0.95) sat = true
      if (p.chat > 0.95) chatted = true
      if (p.z > 4) crossed = true
    }
    for (const [id, p] of last) {
      if (!current.has(id))
        assert.ok(
          [...graph.values()].some(
            (n) =>
              n.type === 'door' && Math.hypot(n.p.x - p.x, n.p.y - p.z) < 0.02,
          ),
        )
    }
    last = current
  }
  assert.ok(sat && chatted && crossed)
  assert.ok(last.size <= 6)
})

import { vehicles } from './traffic.ts'
test('drivers yield, pick up passengers, clear the road under cover and thin out at night', () => {
  const city = initial(),
    traffic = vehicles(),
    people = walkers()
  traffic.layout(city)
  people.layout(city)
  let day = 0,
    night = 0,
    boarded = false,
    parked = false,
    yielded = false
  for (let i = 0; i < 12000; i++) {
    const activity = i < 6000 ? 1 : 0.2
    const crossing = people.crossing()
    const clear = traffic.advance(0.05, activity, crossing)
    people.advance(0.05, activity, clear)
    const poses = people.poses()
    if (traffic.passenger()?.z > 3.72) boarded = true
    for (const car of traffic.cars) {
      if (!car.size) {
        if (car.age) assert.ok(car.x <= -2.15 || car.x >= 1.15)
        continue
      }
      if (car.id && car.parked > 1) parked = true
      if (crossing && !car.parked && car.age > 1 && car.speed === 0)
        yielded = true
      if (activity === 1) day++
      else night++
      for (const p of poses)
        assert.ok(
          Math.abs(car.x - p.x) > car.half + 0.04 ||
            Math.abs(car.z - p.z) > 0.115,
        )
      for (const other of traffic.cars) {
        if (other !== car && other.size && car.dir === other.dir)
          assert.ok(Math.abs(other.x - car.x) > car.half + other.half)
      }
    }
  }
  assert.ok(boarded && parked && yielded)
  assert.ok(night < day * 0.6)
  traffic.layout(edit(city, '-1,4', 'Water'))
  for (let i = 0; i < 20; i++) traffic.advance(0.05, 1, false)
  assert.ok(traffic.cars.every((c) => !c.size))
})

import { flight } from './routes.ts'
test('sailboats slow alongside the pier and depart without jumping', () => {
  const city = initial()
  const sail = sailingCourse(city)
  const docked = sail.voyage(9, 3)
  assert.equal(docked.speed, 0)
  assert.ok(Math.hypot(docked.x + 1, docked.z - 5.187) < 0.001)
  assert.deepEqual(docked, sail.voyage(11, 3))
  assert.ok(sail.voyage(14, 3).speed > 0)
  assert.equal(sailingCourse(edit(city, '-1,5', 'House')).voyage(9, 3).speed, 1)
  for (let i = 0; i < 4; i++) {
    let prev = sail.voyage(0, i)
    for (let j = 1; j < 2600; j++) {
      const p = sail.voyage(j / 10, i)
      assert.ok(Math.hypot(p.x - prev.x, p.z - prev.z) < 0.04)
      prev = p
    }
  }
})
test('gulls tuck their wings on roofs, take off and skip missing perches', () => {
  const city = initial()
  const bird = flight(city, 9, 0)
  assert.equal(bird.x, 3)
  assert.equal(bird.z, -2)
  assert.equal(bird.fold, 1)
  assert.equal(flight(city, 15, 0).fold, 0)
  assert.equal(flight(edit(city, '3,-2', 'Water'), 9, 0).fold, 0)
  for (let i = 0; i < 5; i++) {
    let prev = flight(city, 0, i),
      landed = false
    for (let j = 1; j < 700; j++) {
      const p = flight(city, j / 10, i)
      if (p.fold === 1) landed = true
      assert.ok(Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) < 0.21)
      prev = p
    }
    assert.ok(landed)
  }
})

import { Neighborhood, streets, houseSpot, fillHouse } from './neighborhood.ts'

function paintStreet(city, tool, points) {
  const brush = new Neighborhood(city, tool)
  for (const p of points) brush.extend(p)
  return brush.draft
}
const streetLots = (city) => Object.values(city).filter((t) => t[3]?.site)

test('the hold alone previews one stable lot before any pointer movement', () => {
  for (const tool of ['House', 'Tower']) {
    const city = initial()
    const brush = new Neighborhood(city, tool)
    brush.extend([7, 0])
    const preview = brush.draft
    const id = brush.lastBuilt
    assert.equal(preview[id][0], tool)
    assert.deepEqual(preview[id][3].site.lane, [7, 0])
    assert.equal(city[id], undefined)
    brush.extend([7, 0])
    assert.equal(brush.draft, preview)
    brush.extend([7, 3])
    assert.equal(brush.draft[id][3].site, preview[id][3].site)
    assert.equal(streetLots(preview).length, 1)
  }
})

test('a short drag grows a visible road before the next lot and saves the final endpoint', () => {
  const brush = new Neighborhood({}, 'House')
  brush.extend([0, 0])
  const first = brush.draft
  assert.equal(brush.tip(), undefined)
  for (const x of [0.2, 0.4, 0.6, 0.9]) {
    brush.extend([x, 0])
    assert.equal(brush.draft, first)
    assert.ok(Math.abs(brush.tip().edge.end[0] - x) < 1e-6)
  }
  const { edge } = brush.tip()
  brush.finish()
  assert.ok(edge.deadEnd)
  assert.equal(streetLots(brush.draft).length, 1)
  assert.deepEqual(streets(first).get(brush.lastBuilt), [])
  const saved = JSON.parse(JSON.stringify(brush.draft))
  assert.deepEqual(streets(saved).get(brush.lastBuilt), [edge])
  const cut = new Stroke(saved, 'Water')
  cut.stamp('1,0', [0.8, 0])
  assert.equal(groundAt(cut.draft, 0.8, 0), false)
  for (const s of streets(cut.draft).get(brush.lastBuilt) ?? [])
    assert.ok(s.end[0] < 0.5 && groundAt(cut.draft, ...s.end))
})

test('short strokes can set off in any direction around the first lot', () => {
  for (const tool of ['House', 'Tower']) {
    for (let i = 0; i < 16; i++) {
      const heading = (i * Math.PI) / 8
      const brush = new Neighborhood({}, tool)
      brush.extend([0, 0])
      const draft = brush.draft
      for (const length of [0.2, 0.6, 0.9]) {
        brush.extend([length * Math.cos(heading), length * Math.sin(heading)])
        const { end } = brush.tip().edge
        assert.ok(Math.abs(Math.hypot(...end) - length) < 1e-6)
        assert.equal(brush.draft, draft)
      }
      const { edge } = brush.tip()
      brush.finish()
      assert.deepEqual(streets(brush.draft).get(brush.lastBuilt), [edge])
    }
  }
})

test('reversing along the road leaves no double marking at the last lot', () => {
  const brush = new Neighborhood({}, 'Tower')
  brush.extend([0, 0])
  brush.extend([2, 0])
  const row = brush.draft
  brush.extend([1.2, 0])
  assert.equal(brush.tip(), undefined)
  brush.finish()
  assert.equal(brush.draft, row)
})

test('a house drag makes a walkable, planted street and retracing it does not stack floors', () => {
  const row = paintStreet({}, 'House', [
    [0, 0],
    [10, 0],
  ])
  const lots = streetLots(row)
  const houses = lots.filter((t) => t[0] === 'House')
  assert.ok(houses.length >= 3 && houses.length < 8)
  assert.ok(new Set(houses.map((t) => t[1])).size > 1)
  assert.ok(lots.some((t) => t[0] === 'Fountain'))
  assert.ok(lots.some((t) => t[0] === 'Square'))
  assert.ok(Object.values(row).some((t) => t[2]?.points.length))
  const sites = lots.map((t) => t[3].site)
  for (const a of sites) {
    assert.ok(groundAt(row, a.x, a.z))
    for (const b of sites)
      if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 1.24)
  }
  const slow = paintStreet(
    {},
    'House',
    Array.from({ length: 201 }, (_, i) => [i / 20, 0]),
  )
  assert.deepEqual(Object.keys(slow), Object.keys(row))
  assert.deepEqual(
    streetLots(slow).map((t) => t.slice(0, 2)),
    lots.map((t) => t.slice(0, 2)),
  )
  assert.deepEqual(
    paintStreet({}, 'House', [
      [0, 0],
      [10, 0],
      [0, 0],
    ]),
    row,
  )
  assert.equal(
    paintStreet(row, 'House', [
      [0, 0],
      [10, 0],
    ]),
    row,
  )
  assert.deepEqual(streets(JSON.parse(JSON.stringify(row))), streets(row))
  assert.equal([...streets(row).values()].flat().length, sites.length - 1)
  const paths = [...footpaths(row).values()]
  assert.equal(paths.filter((p) => p.type === 'door').length, houses.length)
  assert.ok(paths.some((p) => p.type === 'fountain' && p.links.length))
})

test('tower strokes space landmarks apart even on parallel streets and preserve existing work', () => {
  const first = paintStreet({}, 'Tower', [
    [0, 0],
    [12, 0],
  ])
  const copy = structuredClone(first)
  const added = paintStreet(first, 'Tower', [
    [0, 3],
    [12, 3],
  ])
  assert.deepEqual(first, copy)
  const towers = streetLots(added)
    .filter((t) => t[0] === 'Tower')
    .map((t) => t[3].site)
  assert.ok(towers.length >= 2 && towers.length <= 4)
  for (const a of towers)
    for (const b of towers)
      if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 4)
  for (const [id, tile] of Object.entries(first))
    if (tile[0] !== 'Land') assert.equal(added[id], tile)
  const campus = initial()
  assert.equal(
    paintStreet(campus, 'House', [
      [-3, 0],
      [2, 0],
    ]),
    campus,
  )
  assert.equal(
    paintStreet(campus, 'Tower', [
      [-3, 0],
      [2, 0],
    ]),
    campus,
  )
})

test('cutting a lane removes the crossing from paving and walking routes', () => {
  const city = paintStreet({}, 'House', [
    [0, 0],
    [3, 0],
  ])
  const [[id, [{ end }]]] = [...streets(city)].filter(
    ([, edges]) => edges.length,
  )
  const [x, z] = city[id][3].site.lane
  const point = [(x + end[0]) / 2, (z + end[1]) / 2]
  const cut = new Stroke(city, 'Water')
  cut.stamp(point.map(Math.round).join(','), point)
  assert.equal(groundAt(cut.draft, ...point), false)
  assert.equal(streetLots(cut.draft).length, streetLots(city).length)
  assert.ok(
    !streets(cut.draft)
      .get(id)
      ?.some((edge) => edge.end === end),
  )
  const paths = footpaths(cut.draft)
  assert.ok(
    !paths.get([x, z].join(','))?.links.some((n) => n.id === end.join(',')),
  )
})

test('a sharp bend carries both paving and pedestrians around the corner lot', () => {
  const bend = paintStreet({}, 'House', [
    [0, 0],
    [2.8, 0],
    [3.1, 4],
  ])
  const lanes = streets(bend)
  const edges = [...lanes.values()].flat()
  assert.equal(edges.length, lanes.size - 1)
  const turn = edges.find((edge) => edge.via)
  assert.ok(turn)
  const corner = footpaths(bend).get(turn.via.join(','))
  assert.equal(corner.links.length, 2)
  assert.ok(corner.links.some((n) => n.id === turn.end.join(',')))
})

test('a narrow painted spit can take cottages without adding land or paving the sea', () => {
  const land = new Stroke({}, 'Land')
  for (let i = 0; i <= 64; i++) land.stamp(Math.round(i / 8) + ',0', [i / 8, 0])
  const built = paintStreet(land.draft, 'House', [
    [0, 0],
    [8, 0],
  ])
  assert.ok(streetLots(built).filter((t) => t[0] === 'House').length >= 2)
  assert.deepEqual(Object.keys(built), Object.keys(land.draft))
  for (const id of Object.keys(built))
    assert.equal(built[id][3].rows, land.draft[id][3].rows)
  assert.equal(streets(built).size, 0)
})

test('a short tower walk brings people out to the fountain and keeps its square editable', () => {
  const city = paintStreet({}, 'Tower', [
    [0, 0],
    [2, 0],
  ])
  const [id, square] = Object.entries(city).find(([, t]) => t[0] === 'Fountain')
  const { x, z } = square[3].site
  const crowd = walkers()
  crowd.layout(city)
  let visited = false
  for (let i = 0; i < 500; i++) {
    crowd.advance(0.05, 1)
    if (crowd.poses().some((p) => Math.hypot(x - p.x, z - p.z) < 0.48))
      visited = true
  }
  assert.ok(visited)
  const erase = new Stroke(city, 'Erase')
  erase.stamp(id, [x, z])
  assert.equal(erase.draft[id][0], 'Land')
  assert.equal(erase.draft[id][3].rows, square[3].rows)
  assert.equal(footpaths(erase.draft).has(square[3].site.lane.join(',')), false)
})

test('a second land or tree stroke closes small shore seams but keeps distant islands separate', () => {
  for (const tool of ['Land', 'Trees']) {
    let city = {}
    for (const x of [0, tool === 'Land' ? 1.25 : 1.06, 4]) {
      const s = new Stroke(city, tool)
      s.stamp(Math.round(x) + ',0', [x, 0])
      city = s.draft
    }
    const banks = withTreeBanks(city)
    for (let i = 0; i <= 20; i++) assert.ok(groundAt(banks, i / 20, 0))
    assert.ok(!groundAt(banks, 2.5, 0))
  }
})

test('trees and streets extend into the wet part of a painted parcel', () => {
  const land = new Stroke({}, 'Land')
  land.stamp('0,0', [0, 0])
  const before = structuredClone(land.draft)
  assert.ok(before['1,0'] && !groundAt(before, 1, 0))
  const trees = new Stroke(land.draft, 'Trees')
  trees.stamp('1,0', [1, 0])
  assert.equal(trees.draft['1,0'][0], 'Trees')
  const road = paintStreet(land.draft, 'House', [[1, 0]])
  assert.equal(streetLots(road).length, 1)
  for (const city of [trees.draft, road])
    for (let i = 0; i <= 16; i++) assert.ok(groundAt(city, i / 16, 0))
  assert.deepEqual(land.draft, before)
})

test('a saved road can continue from its cap, including across the old shoreline', () => {
  for (const tool of ['House', 'Tower'])
    for (const length of [0.65, 1.6, 3.4, 5.5]) {
      const first = new Neighborhood({}, tool)
      first.extend([0, 0])
      first.extend([length, 0])
      first.finish()
      const city = structuredClone(first.draft)
      const { lane, end } = city[first.lastBuilt][3].site
      const [x, z] = end ?? lane
      const next = new Neighborhood(city, tool)
      next.extend([x + 0.06, z])
      assert.ok(next.resuming)
      assert.equal(next.draft, city)
      for (let j = 1; j <= 40; j++) next.extend([x + j / 10, z])
      next.finish()
      const roads = streets(next.draft)
      assert.ok(roads.size > streets(city).size)
      assert.equal(
        [...roads.values()].flat().filter((e) => !e.deadEnd).length,
        roads.size - 1,
      )
      for (let i = 0; i <= 60; i++)
        assert.ok(groundAt(next.draft, x + i / 20, z))
      assert.deepEqual(first.draft, city)
    }
})

test('a short continuation moves the cap without creating a second road or lot', () => {
  const city = paintStreet({}, 'House', [[0, 0]])
  const brush = new Neighborhood(city, 'House')
  brush.extend([0, 0])
  brush.extend([0.5, 0])
  brush.finish()
  const next = new Neighborhood(brush.draft, 'House')
  next.extend([0.5, 0])
  next.extend([0.9, 0])
  next.finish()
  assert.deepEqual([...streets(next.draft).values()].flat(), [
    { end: [0.9, 0], deadEnd: true },
  ])
  assert.equal(streetLots(next.draft).length, 1)
})

test('turning at a saved road end keeps both sides of the bend connected', () => {
  for (const [tool, length, bearing, angle] of [
    ['House', 3.5, 27, 0.56],
    ['House', 3.5, 10, -1.57],
    ['Tower', 1.6, 9, -1.57],
    ['Tower', 2.4, 15, 1.57],
  ]) {
    const heading = (bearing * Math.PI) / 16
    const first = new Neighborhood({}, tool)
    first.extend([0, 0])
    first.extend([length * Math.cos(heading), length * Math.sin(heading)])
    first.finish()
    const { lane, end } = first.draft[first.lastBuilt][3].site
    const [x, z] = end ?? lane
    const brush = new Neighborhood(first.draft, tool)
    brush.extend([x, z])
    for (let i = 1; i <= 40; i++)
      brush.extend([
        x + (Math.cos(heading + angle) * i) / 10,
        z + (Math.sin(heading + angle) * i) / 10,
      ])
    brush.finish()
    const roads = streets(brush.draft)
    assert.ok(roads.size > streets(first.draft).size)
    assert.equal(roads.size, streetLots(brush.draft).length)
    assert.equal(
      [...roads.values()].flat().filter((e) => !e.deadEnd).length,
      roads.size - 1,
    )
  }
})

test('a Tower hold near a landmark waits for room instead of substituting a house', () => {
  const original = edit({}, '0,0', 'Tower')
  const brush = new Neighborhood(original, 'Tower')
  brush.extend([2, 0])
  assert.equal(brush.needsTowerSpace, true)
  assert.equal(brush.draft, original)
  assert.equal(edit(original, '2,0', 'Tower')['2,0'][0], 'Tower')
  brush.extend([5, 0])
  assert.equal(brush.needsTowerSpace, false)
  assert.equal(brush.draft[brush.lastBuilt][0], 'Tower')
  assert.deepEqual(
    streetLots(brush.draft).map((t) => t[0]),
    ['Tower'],
  )
})

test('tower roads and continuations use parks and squares between towers without adding homes', () => {
  const first = new Neighborhood({}, 'Tower')
  first.extend([0, 0])
  first.extend([2, 0])
  first.finish()
  const prior = structuredClone(first.draft)
  const site = prior[first.lastBuilt][3].site
  const next = new Neighborhood(prior, 'Tower')
  next.extend(site.end ?? site.lane)
  assert.ok(next.resuming)
  next.extend([12, 0])
  next.finish()
  const lots = streetLots(next.draft)
  assert.equal(lots.filter(([kind]) => kind === 'House').length, 0)
  assert.ok(lots.filter(([kind]) => kind === 'Tower').length >= 2)
  assert.ok(lots.some(([kind]) => kind === 'Glade'))
  assert.ok(
    [...footpaths(next.draft).values()].some(
      (n) => n.type === 'bench' && n.links.length,
    ),
  )
  assert.deepEqual(first.draft, prior)
})

test('a tight house tap fits a cottage and footing between two lots without moving the street', () => {
  const city = paintStreet({}, 'House', [
    [0, 0],
    [10, 0],
  ])
  const before = structuredClone(city)
  const paths = streets(city)
  assert.equal(edit(city, '2,-1', 'House', [2, -1]), undefined)
  const spot = houseSpot(city, [2, -1], paths)
  assert.equal(spot.id, '2,-1')
  assert.ok(spot.site.scale < 1)
  const built = fillHouse(spot)
  assert.equal(built[spot.id][0], 'House')
  assert.equal(built[spot.id][3].site, spot.site)
  assert.deepEqual(city, before)
  assert.deepEqual(streets(built), paths)
  for (const [id, t] of Object.entries(before)) {
    if (t[0] !== 'Land') assert.deepEqual(built[id].slice(0, 3), t.slice(0, 3))
    if (t[3]?.site) assert.deepEqual(built[id][3].site, t[3].site)
  }
  const taller = edit(JSON.parse(JSON.stringify(built)), spot.id, 'House')
  assert.equal(taller[spot.id][1], 2)
  assert.deepEqual(taller[spot.id][3].site, spot.site)
})

test('an off-center shoreline tap supports the whole cottage where it lands', () => {
  const city = paintStreet({}, 'House', [
    [0, 0],
    [10, 0],
  ])
  const paths = streets(city)
  const spot = houseSpot(city, [2, -0.8], paths)
  assert.equal(spot.id, '2,-1')
  const built = fillHouse(spot)
  const { x, z, scale } = spot.site
  assert.ok(Math.hypot(x - 2, z + 0.8) <= 0.65)
  for (let i = 0; i < 24; i++) {
    const angle = (i * Math.PI) / 12
    assert.ok(
      groundAt(
        built,
        x + 0.45 * scale * Math.cos(angle),
        z + 0.45 * scale * Math.sin(angle),
      ),
    )
  }
  assert.deepEqual(streets(built), paths)
})

test('house taps can snap across a parcel edge but never build on a road or isolated sliver', () => {
  const city = paintStreet({}, 'House', [
    [0, 0],
    [10, 0],
  ])
  const paths = streets(city)
  const spot = houseSpot(city, [6.51, 1.13], paths)
  assert.equal(spot.id, '6,1')
  assert.equal(spot.base, city)
  const built = fillHouse(spot)
  assert.equal(built['7,1'], city['7,1'])
  assert.deepEqual(streets(built), paths)
  assert.equal(houseSpot(city, [1, 0], paths), undefined)
  const land = new Stroke({}, 'Land')
  land.stamp('0,0', [0, 0])
  assert.equal(houseSpot(land.draft, [1, 0], new Map()), undefined)
  assert.equal(houseSpot(land.draft, [0, 0], new Map()).site.scale, undefined)
})
