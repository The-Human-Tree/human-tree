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
test('half-relatives', () => {
  assert.equal(bloodName(1, 1, 'M', true), 'half-brother'); assert.equal(bloodName(2, 1, 'F', true), 'half-aunt'); assert.equal(bloodName(2, 1, 'U', true), 'half-aunt or half-uncle'); assert.equal(bloodName(3, 1, 'M', true), 'half-great-uncle'); assert.equal(bloodName(2, 2, 'U', true), 'half 1st cousin'); assert.equal(bloodName(2, 0, 'M', true), 'grandfather')
  assert.equal(phrase(legs([1, 2], ['U', 'F', 'M'], { half: i => i === 1 })), 'half-brother'); assert.equal(phrase(legs([4], U(1), { half: () => true })), 'sibling')
})
test('relatives by marriage', () => {
  const say = (s: number[], last: Sex, all = false) => phrase(legs(s, [...U(s.length - 1), last], { parents: () => all }))
  for (const [s, last, w] of [[[3], 'F', 'wife'], [[3, 1], 'M', 'father-in-law'], [[3, 1, 2], 'F', 'sister-in-law'], [[3, 4], 'M', 'brother-in-law'], [[1, 2, 3], 'M', 'brother-in-law'], [[4, 3], 'F', 'sister-in-law'], [[2, 3], 'F', 'daughter-in-law'], [[2, 3, 1], 'M', 'child-in-law’s father'], [[3, 1, 1], 'F', 'spouse’s grandmother'], [[3, 1, 2, 2], 'M', 'spouse’s nephew'], [[3, 4, 2], 'F', 'spouse’s niece'], [[3, 1, 1, 2], 'M', 'spouse’s uncle']] as [number[], Sex, string][]) assert.equal(say(s, last), w)
  // without both parents on record, a parent's partner may simply be the other parent
  assert.equal(say([1, 3], 'F'), 'parent’s wife'); assert.equal(say([1, 3], 'F', true), 'stepmother'); assert.equal(say([3, 2], 'M'), 'spouse’s son'); assert.equal(say([3, 2], 'M', true), 'stepson'); assert.equal(say([1, 3, 2], 'F', true), 'stepsister'); assert.equal(say([1, 3, 4], 'M', true), 'stepparent’s brother')
})
test('chains cover every step', () => {
  assert.equal(phrase(legs([1, 1, 2, 3], ['M', 'M', 'M', 'M', 'F'])), 'uncle’s wife')
  assert.equal(phrase(legs([2, 1], ['M', 'M', 'F'])), 'co-parent')
  assert.equal(phrase(legs([4], ['M', 'F'])), 'sister')
  for (let n = 0; n < 4 ** 7; n++) {
    const s = Array.from({ length: 7 }, (_, i) => ((n >> (2 * i)) & 3) + 1), l = legs(s, U(7), { parents: () => n % 3 === 0 })
    assert.equal(l[0].from, 0); assert.equal(l.at(-1)!.to, 7)
    l.forEach((x, i) => { assert.ok(x.to > x.from, s.join('')); if (i) assert.equal(x.from, l[i - 1].to) })
  }
})
