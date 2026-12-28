import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { doubts, findJson, readFamily, unseen } from '../shared/incoming.ts'
import { ADD, EXAMPLE } from '../shared/prompts.ts'
const person = (id: string, name: string, x = {}) => ({ id, name, ...x })
test('the example in the prompt is a valid family', () => { const { tree, notes } = readFamily(EXAMPLE); assert.deepEqual(notes, []); assert.equal(tree.people.length, EXAMPLE.people.length); assert.equal(tree.links.length, EXAMPLE.relations.length); assert.ok(ADD.includes(JSON.stringify(EXAMPLE.people[0]))); assert.ok(readFileSync(new URL('../public/llms.txt', import.meta.url), 'utf8').includes('/api/v1/families')) })
test('reads an answer with words, a code fence, curly quotes and a trailing comma', () => {
  const x = JSON.stringify({ people: [person('p1', 'Olav Berg')], relations: [] })
  for (const s of [x, 'Here it is:\n```json\n' + x + '\n```\nPaste it.', `Sure! ${x} Done.`, x.replace(']}', '],}').replace(/"/g, (_m, i) => (i % 2 ? '“' : '”'))]) assert.equal(readFamily(s).tree.people[0].name, 'Olav Berg', s)
  assert.throws(() => findJson('no data'), /No family data/); assert.throws(() => findJson('{"people": [{"id": "p1"'), /incomplete/)
})
test('says what was left out, and keeps the rest', () => {
  const { tree, notes } = readFamily({ people: [person('p1', 'Olav Berg'), person('p1', 'Twice'), { id: 'p2' }, person('p3', 'Marit Dahl', { sex: 'female' })], relations: [{ type: 'spouse', a: 'p1', b: 'p3' }, { type: 'parent', a: 'p1', b: 'p9' }, { type: 'cousin', a: 'p1', b: 'p3' }], me: 'p8' })
  assert.deepEqual(tree.people.map(p => [p.key, p.sex]), [['p1', 'U'], ['p3', 'F']]); assert.equal(tree.links.length, 1); assert.equal(notes.length, 5); assert.equal(tree.me, undefined)
  assert.throws(() => readFamily({ people: [] }), /people/); assert.throws(() => readFamily({ people: Array.from({ length: 2001 }, (_, i) => person('p' + i, 'X Y')) }), /2,000/)
})
test('siblings share parents, children are turned around, and loops are marked', () => {
  const { tree } = readFamily({ people: ['a', 'b', 'c', 'd'].map(k => person(k, 'Name ' + k)), relations: [{ type: 'child', a: 'b', b: 'a' }, { type: 'sibling', a: 'b', b: 'c' }, { type: 'parent', a: 'c', b: 'd' }, { type: 'parent', a: 'd', b: 'a' }] })
  assert.deepEqual(tree.links.map(l => l.type + l.a + l.b).sort(), ['Pab', 'Pcd', 'Pda']); assert.match(doubts(tree).join(), /Name c, relatives: Name a was also read as a parent/)
})
test('counts who may be living, and marks dates that could be read two ways', () => {
  const { tree } = readFamily({ people: [person('a', 'A B', { birthDate: '1990' }), person('b', 'B B', { birthDate: '1930', deceased: true }), person('c', 'C B', { birthDate: '3/4/1899', deathDate: '1950' }), person('d', 'D B')], relations: [] })
  assert.equal(unseen(tree), 2 + (tree.people[2].birthDate ? 0 : 1)); assert.match(doubts(tree).join(), /C B, birth date: Day and month/)
})
