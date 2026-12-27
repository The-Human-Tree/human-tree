import test from 'node:test'
import assert from 'node:assert/strict'
import { bloodName, legs, phrase, type Sex } from '../shared/kinship.ts'
const U = (n: number) => Array(n + 1).fill('U') as Sex[]
test('direct line', () => {
  assert.equal(bloodName(1, 0, 'F'), 'mother'); assert.equal(bloodName(3, 0, 'M'), 'great-grandfather')
  assert.equal(bloodName(7, 0, 'M'), '5× great-grandfather'); assert.equal(bloodName(0, 2, 'F'), 'granddaughter')
})
test('collateral', () => {
  assert.equal(bloodName(2, 2, 'M'), '1st cousin'); assert.equal(bloodName(3, 2, 'M'), '1st cousin once removed')
  assert.equal(bloodName(2, 1, 'M'), 'uncle'); assert.equal(bloodName(1, 3, 'F'), 'great-niece'); assert.equal(bloodName(5, 3, 'F'), '2nd cousin twice removed')
})
test('chains cover every step', () => {
  assert.equal(phrase(legs([1, 1, 2, 3], ['M', 'M', 'M', 'M', 'F'])), 'uncle’s wife')
  assert.equal(phrase(legs([2, 1], ['M', 'M', 'F'])), 'co-parent')
  assert.equal(phrase(legs([4], ['M', 'F'])), 'sister')
  for (let n = 0; n < 4 ** 7; n++) {
    const s = Array.from({ length: 7 }, (_, i) => ((n >> (2 * i)) & 3) + 1), l = legs(s, U(7))
    assert.equal(l[0].from, 0); assert.equal(l.at(-1)!.to, 7)
    l.forEach((x, i) => { assert.ok(x.to > x.from, s.join('')); if (i) assert.equal(x.from, l[i - 1].to) })
  }
})
