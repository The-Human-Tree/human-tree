/** Checks the open API, the MCP server and the links for uploads against a running server: node --import tsx tests/api.ts http://localhost:5181 */
import assert from 'node:assert/strict'
import { spare } from './spare.ts'
import { EXAMPLE } from '../shared/prompts.ts'
import spec from '../shared/openapi.json' with { type: 'json' }
const base = process.argv[2] ?? 'http://localhost:5181', V = base + '/api/v1'
if (!process.argv[2]) await spare(base + '/api')
const get = async (p: string, o: RequestInit = {}) => { const r = await fetch(p.startsWith('http') ? p : V + p, o); const t = await r.text(); let j: any = null; try { j = JSON.parse(t) } catch { /* not JSON */ } return { s: r.status, t, j, h: r.headers } }
const post = (p: string, b: unknown, h = {}) => get(p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) })
const said = (x: string) => console.log('ok  ' + x)

// reading
const root = await get(V); assert.equal(root.s, 200); assert.equal(root.h.get('access-control-allow-origin'), '*')
assert.deepEqual((await get('/openapi.json')).j, spec)
const found = await get('/search?q=charles+darwin+1809'); assert.equal(found.s, 200); const list = found.j.people ?? found.j.results, him = list[0]; assert.match(him.name, /Darwin/)
const p = await get(`/people/${him.id}`); assert.equal(p.s, 200); assert.equal(p.j.id, him.id); assert.match(p.j.url, /\/person\/\d+$/); if (p.j.wikipedia) assert.match(p.j.wikipedia, /^https:\/\/\w+\.wikipedia\.org\/wiki\/[^:]+$/)
for (const [k, v] of Object.entries(spec.paths)) if ('get' in (v as object) && k.includes('/people/{id}')) { const r = await get(k.replace(/^\/api\/v1/, '').replace('{id}', him.id)); assert.equal(r.s, 200, k) }
assert.match((await get(`/people/${him.id}/tree?up=1&format=gedcom`)).t, /^0 HEAD/)
assert.equal((await get('/people/999999999')).s, 404); assert.equal((await get('/people/abc')).s, 404); assert.equal((await get('/nothing')).s, 404)
said('people, search, trees and errors')

// uploading
const up = await post('/families', EXAMPLE); assert.equal(up.s, 200, up.t); assert.equal(up.j.people, 3); assert.equal(up.j.relationships, 3); assert.equal(up.j.mayBeLiving, 1); assert.equal(up.j.check.length, 1)
const code = up.j.draft as string, open = (c: string) => get(base + '/api/drafts', { headers: { 'x-draft': c } })
const d = await open(code); assert.equal(d.s, 200); assert.equal(d.j.people.length, 3); assert.equal(d.j.me, 'p1'); assert.match(d.h.get('cache-control') ?? '', /no-store|private/)
assert.equal((await open(code.slice(0, -1) + (code.endsWith('A') ? 'B' : 'A'))).s, 404); assert.equal((await open('x')).s, 404)
const more = await post('/families', { draft: up.j.url, people: [{ id: 'p2', name: 'Erik Olav Berg', sex: 'M' }, { id: 'p4', name: 'Olav Berg' }], relations: [{ type: 'parent', a: 'p4', b: 'p2' }] }); assert.equal(more.s, 200, more.t); assert.equal(more.j.draft, code); assert.equal(more.j.people, 4)
assert.ok((await open(code)).j.people.some((x: any) => x.name === 'Erik Olav Berg'))
assert.equal((await get(base + '/api/drafts', { method: 'DELETE', headers: { 'x-draft': code } })).s < 300, true); assert.equal((await open(code)).s, 404)
for (const bad of [{}, { people: [] }, { people: [{ id: 'a' }] }, { gedcom: 'not one' }]) assert.equal((await post('/families', bad)).s, 400, JSON.stringify(bad))
const ged = await post('/families', { title: 'File', gedcom: '0 HEAD\n1 GEDC\n2 VERS 5.5.1\n0 @I1@ INDI\n1 NAME Olav /Berg/\n1 SEX M\n0 TRLR' }); assert.equal(ged.s, 200, ged.t); assert.equal(ged.j.people, 1); await get(base + '/api/drafts', { method: 'DELETE', headers: { 'x-draft': ged.j.draft } })
said('uploads wait behind their link, can be added to, and disappear')
const same = await post('/matches', { people: [{ id: 'a', name: him.name, sex: 'M', birthDate: '12 February 1809', deathDate: '19 April 1882' }, { id: 'b', name: 'Living Example', birthDate: '1999' }] }); assert.equal(same.s, 200, same.t); assert.ok(JSON.stringify(same.j).includes(String(him.id))); said('matches')

// what a family learns, and that nothing is said before a match is confirmed or about someone hidden
const kin = (x: object) => ({ me: 'a', people: [{ id: 'a', name: 'Test Quillby', birthDate: '5 May 1990' }, { id: 'b', name: 'Tess Quillby', birthDate: '1950' }, { id: 'c', name: him.name, sex: 'M', birthDate: '12 February 1809', deathDate: '1882', ...x }], relations: [{ type: 'parent', a: 'b', b: 'a' }, { type: 'parent', a: 'c', b: 'b' }] })
const before = await post('/families', kin({})), learned = before.j.discoveries; assert.deepEqual(learned.notableRelatives, []); assert.ok(learned.possibleMatches.some((x: any) => x.id === 'c' && x.candidates[0].humanTreeId === him.id)); assert.ok(learned.familyFacts.length)
const after = (await post('/families', { ...kin({ humanTreeId: him.id }), draft: before.j.draft })).j.discoveries; assert.ok(after.notableRelatives.some((x: any) => x.id === him.id && x.relationship === 'grandfather'), JSON.stringify(after.notableRelatives[0])); for (const r of after.notableRelatives) assert.ok(r.name !== 'Private person')
await get(base + '/api/drafts', { method: 'DELETE', headers: { 'x-draft': before.j.draft } }); said('a family learns about its relatives')

// a family can be looked up without being kept, and an upload can be deleted by whoever holds its code
const { pool, q } = await import('../server/db.ts'), drafts = async () => (await q('select count(*)::int n from draft'))[0].n, had = await drafts()
const small = { me: 'a', people: [{ id: 'a', name: 'Test Quillby', birthDate: '1990' }, { id: 'm', living: true, sex: 'F' }, { id: 'f', name: 'Tom Darwin', birthDate: '1952', birthPlace: 'Shrewsbury, England', deceased: true }], relations: [{ type: 'parent', a: 'm', b: 'a' }, { type: 'parent', a: 'f', b: 'a' }] }
const look = await post('/preview', small); assert.equal(look.s, 200, look.t); assert.equal(look.j.stored, false); assert.equal(look.j.people, 3); assert.equal(await drafts(), had, 'a preview is not kept'); assert.ok(!('url' in look.j) && !('draft' in look.j) && !('tree' in look.j))
const l2 = look.j.discoveries; assert.equal(l2.sameSurname[0]?.surname, 'Darwin'); assert.equal(l2.sameBirthplace[0]?.place, 'Shrewsbury'); assert.ok(l2.nextQuestions.length >= 2); assert.ok(!JSON.stringify(l2).includes('Name withheld'), 'someone without a name is never mentioned by one'); assert.ok(!JSON.stringify(l2.sameSurname).includes('Private person'))
const keep = await post('/families', small); assert.match(keep.j.deletedOn, /^\d{4}-\d\d-\d\d$/); const raw = await q('select id, encode(data,\'escape\') d from draft'); assert.ok(!JSON.stringify(raw).includes('Quillby') && !JSON.stringify(raw).includes(keep.j.draft), 'neither the family nor its key can be read in the database')
assert.deepEqual((await post('/families/delete', { draft: keep.j.url })).j, { deleted: true }); assert.equal((await open(keep.j.draft)).s, 404); assert.equal((await post('/families/delete', { draft: keep.j.draft })).j.deleted, true); assert.equal((await post('/families/delete', {})).s, 404)
// someone without a birth year is matched only when a relative agrees
const nokin = (await post('/matches', { people: [{ id: 'c', name: him.name, sex: 'M', deceased: true }] })).j.matches; assert.deepEqual(nokin, [])
const kids = (await get(`/people/${him.id}`)).j.children.filter((c: any) => c.name !== 'Private person'), viaKid = (await post('/matches', { people: [{ id: 'c', name: him.name, sex: 'M', deceased: true }, { id: 'k', name: kids[0].name, deceased: true }], relations: [{ type: 'parent', a: 'c', b: 'k' }] })).j.matches; assert.equal(viaKid.find((x: any) => x.id === 'c')?.candidates[0].humanTreeId, him.id, JSON.stringify(viaKid).slice(0, 400))
said('previews are not kept, and uploads can be deleted')
// private trees and secrets cannot be read in the database
const holder = (await post(base + '/api/contributor', { unnamed: true })).j.token, hh = { 'x-contributor': holder }, tr = await post(base + '/api/trees', { title: 'Quillby secret', people: [{ key: 'a', name: 'Test Quillby' }], links: [] }, hh); assert.equal(tr.s, 200, tr.t)
const row = JSON.stringify([await q('select * from tree where id=$1', [tr.j.id]), await q('select token from contributor')]); assert.ok(!row.includes('Quillby') && !row.includes(holder)); assert.equal((await get(base + `/api/trees/${tr.j.id}`, { headers: hh })).j.people[0].name, 'Test Quillby'); assert.deepEqual((await get(base + '/api/trees', { headers: hh })).j.map((x: any) => [x.title, x.people]), [['Quillby secret', 1]])
const stored = (await q('select c.token from contributor c join tree t on t.contributor_id=c.id where t.id=$1', [tr.j.id]))[0].token; assert.equal((await get(base + '/api/me', { headers: { 'x-contributor': stored } })).j, null, 'what is stored cannot be used to sign in')
await get(base + `/api/trees/${tr.j.id}`, { method: 'DELETE', headers: hh }); await pool.end(); said('private trees are encrypted')

// MCP, for the clients of both kinds
const accept = { accept: 'application/json, text/event-stream' }, body = (t: string) => JSON.parse(t.startsWith('{') ? t : t.split('\n').find(l => l.startsWith('data:'))!.slice(5))
const mcp = async (method: string, params: object = {}, h = {}) => { const r = await post(base + '/mcp', { jsonrpc: '2.0', id: 1, method, params }, { ...accept, ...h }); assert.equal(r.s, 200, `${method}: ${r.t}`); return body(r.t) }
const init = await mcp('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } }); assert.equal(init.result.protocolVersion, '2025-06-18'); assert.ok(init.result.instructions)
const old = { 'mcp-protocol-version': '2025-06-18' }, tools = (await mcp('tools/list', {}, old)).result.tools; assert.deepEqual(tools.map((t: any) => t.name).sort(), ['delete_upload', 'find_matches', 'find_notable_relatives', 'find_relationship', 'get_family_tree', 'get_person', 'preview_family', 'search_people', 'upload_family']); for (const t of tools) assert.ok(t.title ?? t.annotations?.title)
const call = async (name: string, args: object) => (await mcp('tools/call', { name, arguments: args }, old)).result
assert.match((await call('search_people', { query: 'charles darwin 1809' })).content[0].text, /Darwin/)
const sent = await call('upload_family', EXAMPLE); assert.ok(!sent.isError, sent.content[0].text); const link = sent.content[0].text.match(/draft=([\w-]{32})/)![1]; assert.equal((await open(link)).s, 200); await get(base + '/api/drafts', { method: 'DELETE', headers: { 'x-draft': link } })
assert.equal((await call('upload_family', { people: [] })).isError, true)
const seen = await call('preview_family', { people: [{ id: 'a', living: true }, { id: 'b', name: 'Ola Berg', deceased: true }], relations: [{ type: 'parent', a: 'b', b: 'a' }] }); assert.ok(!seen.isError, seen.content[0].text); assert.match(seen.content[0].text, /"stored": ?false/)
const NEW = '2026-07-28', meta = { _meta: { 'io.modelcontextprotocol/protocolVersion': NEW, 'io.modelcontextprotocol/clientInfo': { name: 'test', version: '1' }, 'io.modelcontextprotocol/clientCapabilities': {} } }
const disc = await mcp('server/discover', meta, { 'mcp-protocol-version': NEW, 'mcp-method': 'server/discover' }); assert.ok(disc.result.supportedVersions.includes(NEW))
assert.equal((await get(base + '/mcp', { headers: { accept: 'text/event-stream' } })).s, 405)
said('MCP')

// what is published shows its source, and living people stay hidden whoever asks
const { token } = (await post(base + '/api/contributor', { name: 'Flow test' })).j, me = { 'x-contributor': token }, name = 'Zebulon Testperson' // nobody real
const done = await post(base + '/api/family', { people: [{ key: 'a', name, sex: 'M', birthDate: '1930', deathDate: '1990', cite: 'Church book, page 12' }, { key: 'b', name: 'Hidden Testperson', birthDate: '1965', cite: 'Told by Hidden Testperson' }], links: [{ type: 'P', a: 'a', b: 'b' }] }, me); assert.equal(done.s, 200, done.t)
const a = await get(`/people/${done.j.ids.a}`), all = [a, await get(`/people/${done.j.ids.a}`, { headers: me }), await get(`/people/${done.j.ids.b}`, { headers: me }), await get(`/people?ids=${done.j.ids.a},${done.j.ids.b}`, { headers: me }), await get(`/people/${done.j.ids.b}/tree`, { headers: me }), await get(`/people/${done.j.ids.b}/tree?format=gedcom`), await get(`/relationship?from=${done.j.ids.a}&to=${done.j.ids.b}`, { headers: me }), await get('/search?q=hidden+testperson', { headers: me })]
assert.equal(a.j.source.citation, 'Church book, page 12'); assert.equal(a.j.source.name, 'Human Tree contributors'); assert.equal(a.j.children[0].name, 'Private person'); assert.equal(a.j.children[0].linkSource, 'Human Tree contributors')
for (const r of all) assert.ok(!/Hidden Testperson|1965/.test(r.t), r.t.slice(0, 400))
assert.ok(!JSON.stringify(await call('get_person', { id: done.j.ids.b })).includes('Hidden Testperson'))
const quiet = await post(base + '/api/finds', { title: 't', me: 'x', people: [{ key: 'x', name: 'X Y', existing: done.j.ids.b }], links: [] }); assert.deepEqual([quiet.j.relatives, quiet.j.line], [[], null], 'the relatives of a hidden person are not told'); assert.deepEqual((await get(base + `/api/finds/${done.j.ids.b}`)).j.relatives, [])
const mine = (await get(base + '/api/changes?me=1', { headers: me })).j.find((c: any) => c.who === 'Flow test' && c.canRevert); assert.equal((await post(base + `/api/revert/${mine.id}`, {}, me)).s, 200); assert.equal((await get(`/people/${done.j.ids.a}`)).s, 404)
said('sources are shown and living people are hidden')
