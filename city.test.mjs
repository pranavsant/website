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

import { groundAt } from './city.ts'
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
