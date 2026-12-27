import test from 'node:test'
import assert from 'node:assert/strict'
import { counted } from '../src/visits.ts'
const at = (p: string) => counted('https://thehumantree.org' + p)?.replace('https://thehumantree.org', '')
test('visits are counted without saying who was looked at', () => {
  assert.equal(at('/person/123'), '/person/[id]'); assert.equal(at('/family/42'), '/family/[id]'); assert.equal(at('/tree/9?x=1'), '/tree/[id]')
  assert.equal(at('/connect?a=1&b=2'), '/connect'); assert.equal(at('/help?person=5#x'), '/help'); assert.equal(at('/contact?for=remove&person=5'), undefined); assert.equal(at('/admin'), undefined)
  assert.equal(at('/family-trees/charles-darwin'), '/family-trees/charles-darwin'); assert.equal(at('/'), '/')
})
