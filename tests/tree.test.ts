import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readDocuments } from '../server/read.ts'
import { parseGedcom } from '../shared/gedcom.ts'
import { concealed, gedcom, loops, mayBeLiving, type Draft } from '../shared/tree.ts'
import { CARD, layout } from '../shared/layout.ts'
import { SAMPLE } from '../src/sample.ts'
import { fake } from './fake-reader.ts'
process.env.ANTHROPIC_API_KEY = 'test'; process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:5198'
const all = async (b: any) => { const names: string[] = []; let tree: Draft | null = null; for await (const x of readDocuments(b)) 'tree' in x ? (tree = x.tree) : names.push(x.found); return { names, tree: tree! } }
test('reads documents and marks what does not add up', async () => {
  const f = await fake(5198); try {
    const { names, tree } = await all({ files: [{ name: 'a.jpg', type: 'image/jpeg', data: 'AAAA' }], text: 'notes' }), by = (k: string) => tree.people.find(p => p.key === k)!, sent = f.seen[0]
    assert.equal(names.length, 5); assert.equal(tree.people.length, 5); assert.equal(tree.me, 'p5')
    assert.ok(by('p3').unsure!.some(u => u.field === 'birthDate'), 'swappable day and month is marked'); assert.ok(!tree.links.some(l => l.a === 'p5' && l.b === 'p1'), 'a loop is left out'); assert.equal(by('p1').unsure!.length, 1); assert.equal(tree.links.length, 6)
    assert.equal(sent.messages[0].content.filter((c: any) => c.type === 'image').length, 1); assert.equal(sent.messages[0].content.filter((c: any) => c.type === 'document').length, 1); assert.equal(sent.output_config.format.type, 'json_schema'); assert.ok(!('temperature' in sent) && !('fallbacks' in sent))
  } finally { f.close() }
})
test('explains every way reading can fail', async () => {
  const p = { text: 'x' }, tries: [any, RegExp][] = [[{ stop: 'refusal' }, /could not be read/], [{ status: 401 }, /not set up correctly/], [{ reply: { title: '', people: [], relations: [], writer: null, unread: null } }, /No family information/]]
  for (const [o, m] of tries) { const f = await fake(5198, o); try { await assert.rejects(all(p), m) } finally { f.close() } }
  await assert.rejects(all({ files: [{ name: 'a.doc', type: 'application/msword', data: '' }] }), /not a supported type/); await assert.rejects(all({}), /No documents/)
})
test('decides who is hidden', () => {
  assert.ok(mayBeLiving({}, 2026)); assert.ok(mayBeLiving({ birthYear: 1917 }, 2026)); assert.ok(!mayBeLiving({ birthYear: 1916 }, 2026)); assert.ok(!mayBeLiving({ birthYear: 1990, deceased: true }, 2026)); assert.ok(!mayBeLiving({ deathYear: 2001 }, 2026))
  assert.deepEqual(SAMPLE.people.filter(concealed).map(p => p.name), ['Nora Halloran', 'Karin Lind', 'Anna Lind'])
})
test('a downloaded tree reads back the same', () => {
  const g = parseGedcom(gedcom(SAMPLE)); assert.equal(g.people.length, SAMPLE.people.length); assert.equal(g.links.length, SAMPLE.links.length)
  assert.deepEqual([g.people[0].name, g.people[0].birthDate, g.people[1].birthDate], ['Thomas Halloran', '1861-03-03', 'about 1866'])
})
test('draws families without overlaps, parents above children', () => {
  const big: Draft['links'] = []; for (let i = 1; i < 60; i++) big.push({ type: 'P', a: 'k' + Math.floor((i - 1) / 3), b: 'k' + i })
  for (const [people, links] of [[SAMPLE.people.map(p => p.key), SAMPLE.links], [Array.from({ length: 60 }, (_, i) => 'k' + i), big], [['a', 'b', 'c'], []]] as [string[], Draft['links']][]) {
    const { spots } = layout(people, links), at = new Map(spots.map(s => [s.key, s])); assert.equal(spots.length, people.length)
    for (const a of spots) for (const b of spots) if (a !== b && a.y === b.y) assert.ok(Math.abs(a.x - b.x) >= CARD.w, `${a.key} overlaps ${b.key}`); for (const l of links) if (l.type === 'P') assert.ok(at.get(l.a)!.y < at.get(l.b)!.y)
  }
  assert.ok(loops([{ type: 'P', a: 'x', b: 'y' }], 'y', 'x'))
})
