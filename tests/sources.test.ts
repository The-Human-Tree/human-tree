import { test } from 'node:test'
import assert from 'node:assert/strict'
import { citation, citations, linkCitation, recordOf } from '../shared/sources.ts'
const birth = 'bsg:zar:0c0b7f0e-0000-4000-8000-000000000001', groom = 'bsh:zar:0c0b7f0e-0000-4000-8000-000000000002:g'
test('a record at Open Archives is named with its archive and its address', () => {
  assert.equal(citation(birth), 'Birth record, Zeeuws Archief, https://www.openarchieven.nl/zar:0c0b7f0e-0000-4000-8000-000000000001')
  assert.equal(citation(`${groom} | Parish register, page 4`), 'Marriage record, Zeeuws Archief, https://www.openarchieven.nl/zar:0c0b7f0e-0000-4000-8000-000000000002 | Parish register, page 4')
  assert.equal(citation(null), null)
})
test('a person made from records lists the first one too', () => {
  assert.equal(citations('records', birth, groom)!.split(' | ').length, 2); assert.equal(citations('records', birth)!.split(' | ').length, 1); assert.equal(citations('wikidata', 'Q1', null), null)
  assert.equal(recordOf('records', groom), 'https://www.openarchieven.nl/zar:0c0b7f0e-0000-4000-8000-000000000002')
})
test('a link to a parent is documented by the record of the child', () => {
  const child = { source: 'records', ext_id: birth }
  assert.match(linkCitation({ type: 'P', source: 'records' }, child)!, /^Birth record/); assert.equal(linkCitation({ type: 'S', source: 'records' }, child), null)
  assert.match(linkCitation({ type: 'P', source: 'records', cite: groom }, { source: 'openarchives', ext_id: 'x' })!, /^Marriage record/); assert.equal(linkCitation({ type: 'P', source: 'openarchives' }, { source: 'openarchives', ext_id: 'x' }), null)
})
