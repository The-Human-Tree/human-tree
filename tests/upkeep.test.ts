import { test } from 'node:test'
import assert from 'node:assert/strict'
import { impossible, judgeMatch, namesake, sameRelative, type Rec } from '../server/judge.ts'
import { read, schema } from '../server/ask.ts'
import { passed } from '../server/upkeep.ts'
import { better, dateOf, itemOf } from '../server/wikidata.ts'
const P = (name: string, birth: string | null, death: string | null = null, x: Partial<Rec> = {}): Rec => { const y = (d: string | null) => (d ? Number(d.replace('about ', '').slice(0, 4)) : null); return { id: 1, name, sex: 'M', birth_date: birth, birth_year: y(birth), death_date: death, death_year: y(death), birth_place: null, ...x } }
const none = { parents: [], spouses: [], children: [] }
test('joins only what is certain', () => {
  const a = P('Willem Testfield', '1801-03-04', '1870-05-06'), sure = (b: Rec, x = a) => { const v = judgeMatch(x, b, none, none); return `${v.verdict} ${v.certain}` }
  assert.equal(sure(P('Willem Testfield', '1801-03-04', '1870-05-06')), 'same true'); assert.equal(sure(P('Willem Testfield', '1801-03-04')), 'same false', 'name and birth alone are not enough')
  assert.equal(sure(P('Willem Testfield', '1801-03-04', null, { birth_place: 'Leiden, South Holland' }), P('Willem Testfield', '1801-03-04', null, { birth_place: 'Leiden' })), 'same true'); assert.equal(sure(P('Willem Testfield', '1801-01-01', '1870'), P('Willem Testfield', '1801-01-01', '1870')), 'unsure false', 'the first of January proves nothing')
  assert.equal(sure(P('Willem Testfield', '1801-03-04', '1802-05-06')), 'unsure false', 'a shared birth and other death goes to people'); assert.equal(sure(P('Willem Testfield', '1809-03-04', '1870-05-06')), 'unsure false', 'a shared death and other birth goes to people'); assert.equal(sure(P('Willem Testfield', '1831-03-04', '1899-05-06')), 'different true')
  assert.equal(sure(P('Willem Testfield', '1801-03-04', '1870-05-06', { sex: 'F' })), 'unsure false')
})
test('joins relatives only when nothing speaks against it', () => {
  assert.ok(sameRelative('parents', P('Jan Quillby', '1770'), P('Jan Quillby', null))); assert.ok(!sameRelative('parents', P('Jan Quillby', '1770'), P('Jan Quillby', '1779'))); assert.ok(!sameRelative('children', P('Jan Quillby', '1770'), P('Jan Quillby', '1770')), 'a baby may have the name of one who died'); assert.ok(sameRelative('children', P('Jan Quillby', '1770-02-03'), P('Jan Quillby', '1770-02-03')))
})
test('finds dates that belong to a namesake', () => {
  assert.deepEqual(namesake(P('Jan Quillby', '1820', '1822'), [1845, 1850]), { clear: ['birth', 'death'] }); assert.deepEqual(namesake(P('Jan Quillby', '1820', '1811'), [1845]), { clear: ['death'] }); assert.equal(namesake(P('Jan Quillby', '1820', '1890'), [1845]), null); assert.equal(namesake(P('Jan Quillby', '1820', '1822'), [1845, 1899]), null); assert.equal(namesake(P('Jan Quillby', '1820', '1822'), []), null)
  assert.match(impossible(P('a', '1820', '1822'), P('b', '1845'))!, /23 years after the parent died/); assert.equal(impossible(P('a', '1820', '1890'), P('b', '1845')), null)
})
test('takes nothing from the AI but the fixed answers', () => {
  assert.deepEqual(read('match', '{"verdict":"same","certain":true,"because":["same_name","buy my pills"]}'), { verdict: 'same', certain: true, because: ['same_name'] })
  for (const t of ['', 'same', '{"verdict":"delete","certain":true,"because":[]}', '{"verdict":"toString","certain":true,"because":[]}', '{"verdict":"undo","certain":true,"because":[]}', '{"verdict":"same","certain":"yes","because":[]}']) assert.equal(read('match', t).certain, false, t)
  assert.equal(read('match', '{"verdict":"unsure","certain":true,"because":[]}').certain, false); assert.deepEqual(schema('edit').properties.verdict.enum, ['fine', 'undo', 'unsure'])
})
test('lets the AI act only after it passed the test', () => {
  const x = { model: 'claude-opus-5-6', version: 1, asked: 200, acted: 150, wrong: 1, at: '' }; assert.ok(passed({ match: x }, 'match')); assert.ok(!passed({ match: { ...x, wrong: 2 } }, 'match')); assert.ok(!passed({ match: { ...x, acted: 99, wrong: 0 } }, 'match')); assert.ok(!passed({ match: { ...x, model: 'other' } }, 'match')); assert.ok(!passed({ match: { ...x, version: 0 } }, 'match')); assert.ok(!passed({ match: x }, 'edit')); assert.ok(!passed(undefined, 'match'))
})
test('reads dates and relatives from Wikidata', () => {
  assert.equal(dateOf({ time: '+1809-02-12T00:00:00Z', precision: 11 })!.text, '1809-02-12'); assert.equal(dateOf({ time: '+1809-02-00T00:00:00Z', precision: 10 })!.text, '1809-02'); assert.equal(dateOf({ time: '+1809-00-00T00:00:00Z', precision: 9 })!.text, '1809'); assert.equal(dateOf({ time: '+1800-00-00T00:00:00Z', precision: 8 })!.text, 'about 1800'); assert.equal(dateOf({ time: '-0044-03-15T00:00:00Z', precision: 11 })!.year, -44); assert.equal(dateOf({ time: '+1000-00-00T00:00:00Z', precision: 6 }), null)
  const s = (v: any, rank = 'normal') => ({ rank, mainsnak: { snaktype: 'value', datavalue: { value: v } } }), i = itemOf({ id: 'Q2', modified: 'x', claims: { P569: [s({ time: '+1809-00-00T00:00:00Z', precision: 9 }), s({ time: '+1810-01-02T00:00:00Z', precision: 11 }, 'preferred')], P22: [s({ id: 'Q5' }), s({ id: 'Q6' }, 'deprecated')], P26: [{ rank: 'normal', mainsnak: { snaktype: 'somevalue' } }] } }, 'Q1')
  assert.deepEqual(i.birth.map(d => d.text), ['1810-01-02']); assert.deepEqual(i.parents, ['Q5']); assert.deepEqual(i.spouses, [])
})
test('changes a date only for a better one', () => {
  const d = (text: string, year = 1809, precision = 11) => ({ text, year, precision })
  assert.equal(better(null, [d('1809-02-12')])!.text, '1809-02-12'); assert.equal(better('1809', [d('1809-02-12')])!.text, '1809-02-12'); assert.equal(better('1809-02-12', [d('1809', 1809, 9)]), null, 'never less exact'); assert.equal(better('1809-02-12', [d('1809-02-12'), d('1809-02-13')]), null); assert.equal(better(null, [d('1809-02-12'), d('1811-02-12', 1811)]), null, 'Wikidata disagrees with itself'); assert.equal(better(null, []), null); assert.equal(better('about -501', [d('about -500', -500)]), null)
})
