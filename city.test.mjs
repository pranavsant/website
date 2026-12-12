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
