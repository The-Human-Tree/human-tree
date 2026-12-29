import assert from 'node:assert/strict'
import test from 'node:test'
import { readFamily } from '../shared/incoming.ts'
import { next } from '../shared/next.ts'
import { ADD, EXPLORE } from '../shared/prompts.ts'
import { facts } from '../shared/facts.ts'
import { NAMELESS, surname } from '../shared/tree.ts'
const read = (x: object) => readFamily(x).tree
test('there is always something to find out next, on both sides', () => {
  const t = read({ me: 'a', people: [{ id: 'a', name: 'Test Quillby', birthDate: '1990' }, { id: 'm', living: true, sex: 'F' }, { id: 'f', name: 'Tom Quillby', birthDate: '1952', birthPlace: 'Leeds, England', deceased: true }], relations: [{ type: 'parent', a: 'm', b: 'a' }, { type: 'parent', a: 'f', b: 'a' }] })
  assert.ok(next(t).some(s => s.key === 'm') && next(t).some(s => s.key === 'f' && /Leeds/.test(s.how)))
  assert.ok(!JSON.stringify([next(t), facts(t)]).includes(NAMELESS)); assert.ok(next(read({ people: [{ id: 'x', name: 'Ola Berg' }], relations: [] })).length)
})
test('only someone living may be without a name', () => { const r = readFamily({ people: [{ id: 'a', living: true }, { id: 'b' }], relations: [] }); assert.deepEqual(r.tree.people.map(p => p.name), [NAMELESS]); assert.equal(r.notes.length, 1) })
test('finds the family name', () => { for (const [n, s] of [['Jan van der Most', 'van der Most'], ['Ola Berg', 'Berg'], ['Martin King Jr.', 'King'], ['Cher', null], ['Anna Dahl (Berg)', 'Dahl'], [NAMELESS, null]] as const) assert.equal(surname(n), s, n) })
test('the prompts suit families of any age', () => assert.ok(!/1900/.test(ADD.split('looks like this')[0] + EXPLORE)))
