import assert from 'node:assert/strict'
import test from 'node:test'
import { facts } from '../shared/facts.ts'
import { score } from '../server/match.ts'
const P = (key: string, name: string, birthDate = '', deathDate = '', birthPlace = '') => ({ key, name, sex: 'U', birthDate, deathDate, birthPlace })
test('facts come only from what the family says', () => {
  const people = [P('a', 'Anna Quill', '3 May 1850', '2 May 1940', 'Bergen, Norway'), P('b', 'Bo Quill', '1880', '', 'Oslo'), P('c', 'Cy Quill', '1882', '', 'Bergen'), P('d', 'Di Quill', '1884', '', 'Voss'), P('e', 'Ed Quill', '1910', 'about 2001')]
  const links = ['b', 'c', 'd'].map(b => ({ type: 'P' as const, a: 'a', b })).concat({ type: 'P', a: 'b', b: 'e' }), f = facts({ title: 't', people, links }).map(x => `${x.value}: ${x.text}`)
  assert.deepEqual(f, ['3 generations: Born 1850 to 1910', '89 years: Anna Quill, the longest life', '3 children: Anna Quill', '3 birthplaces: Bergen, Oslo, Voss'])
  assert.deepEqual(facts({ title: 't', people: [P('a', 'Anna Quill')], links: [] }), [])
  assert.doesNotThrow(() => facts({ title: 't', people: people.slice(0, 2), links: [{ type: 'P', a: 'a', b: 'b' }, { type: 'P', a: 'b', b: 'a' }] }), 'a loop in the links')
})
test('an approximate year is not the same day', () => { const w = score({ name: 'Olga Quill', birthDate: 'about 1892', birthYear: 1892 }, { name: 'Olga Quill', birth_date: 'about 1892', birth_year: 1892 }).why.map(x => x.text); assert.ok(!w.includes('Born on the same day')); assert.ok(w.includes('Born in the same year')) })
