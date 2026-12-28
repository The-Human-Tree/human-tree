/** Walks through every kind of contribution against a running API, then undoes it all. Run: node --import tsx tests/flow.ts */
import assert from 'node:assert/strict'
import { spare } from './spare.ts'
const B = process.env.API ?? 'http://localhost:5181/api'; let token = ''; await spare(B)
const raw = async (p: string, body?: unknown, method = body ? 'POST' : 'GET', type = 'application/json') => { const r = await fetch(B + p, { method, headers: { ...(body ? { 'content-type': type } : {}), ...(token ? { 'x-contributor': token } : {}) }, body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined }); return { status: r.status, json: (await r.json()) as any } }
const ok = async (...a: Parameters<typeof raw>) => { const r = await raw(...a); assert.equal(r.status, 200, `${a[0]}: ${JSON.stringify(r.json)}`); return r.json }
// only ever undoes this test's own changes, never someone else's
const undoLatest = async () => { const c = (await ok('/changes')).find((x: any) => x.who === 'Flow test' && x.canRevert); await ok(`/revert/${c.id}`, {}); }
const step = (s: string) => console.log('ok', s)

const [darwin, lincoln] = await ok('/by-ext?ids=Q1035,Q91')
assert.equal((await raw('/family', { people: [{ key: 'a', name: 'X' }], links: [] })).status, 401); step('adding needs a signature')
token = (await ok('/contributor', { name: 'Flow test' })).token
const before = await ok('/stats')

const cand = await ok('/candidates', { name: 'Charles Darwin', birthDate: '1809', sex: 'M' }); assert.equal(cand[0].person.id, darwin.id); step(`finds Darwin at ${Math.round(cand[0].score * 100)}%: ${cand[0].why.map((w: any) => w.text).join(', ')}`)
const fam = await ok('/family', { people: [{ key: 'me', name: 'Test Person', birthDate: '1990', self: true }, { key: 'dad', name: 'Test Father', sex: 'M', birthDate: '1960' }, { key: 'gp', name: 'Test Grandparent', birthDate: '1890', deathDate: '1960', sex: 'F' }, { key: 'd', existing: darwin.id }], links: [{ type: 'P', a: 'dad', b: 'me' }, { type: 'P', a: 'gp', b: 'dad' }, { type: 'P', a: 'd', b: 'gp' }] })
const me = fam.ids.me; const path = await ok(`/path?a=${me}&b=${lincoln.id}`); assert.ok(path.found); step(`joined at Darwin, now ${path.chain.steps.length} steps from Lincoln; blood to Darwin: ${(await ok(`/path?a=${me}&b=${darwin.id}`)).blood?.words}`)
const t = token; token = ''; const hid = await ok(`/person/${me}`), s = await ok('/search?q=Test%20Person'), viaKin = JSON.stringify(await ok(`/person/${fam.ids.gp}`)) + JSON.stringify(await ok(`/tree/${me}?up=3&down=1`)) + JSON.stringify(await ok(`/path?a=${me}&b=${darwin.id}`)) + JSON.stringify(await ok('/changes')) + JSON.stringify(await ok(`/cards?ids=${me},${fam.ids.dad}`)) + JSON.stringify(await ok(`/person/${me}/history`))
assert.equal(hid.name, 'Private person'); assert.ok(!s.some((x: any) => x.id === me)); assert.ok(!/Test Person|Test Father|"1990|"1960"/.test(viaKin.replace(/"died":"1960"/g, '')), 'leaked a living person'); step('living people stay hidden from everyone else')
token = t; assert.equal((await ok(`/person/${me}`)).name, 'Test Person')
assert.equal((await raw('/family', { people: [{ key: 'k', name: 'Too Old', birthDate: '1805' }, { key: 'd', existing: darwin.id }], links: [{ type: 'P', a: 'k', b: 'd' }] })).status, 400)
assert.equal((await raw('/family', { people: [{ key: 'm', existing: me }, { key: 'd', existing: darwin.id }], links: [{ type: 'P', a: 'm', b: 'd' }] })).status, 400); step('refuses impossible parents and loops')
await undoLatest(); assert.equal((await raw(`/person/${me}`)).status, 404); step('undoing removes the added family')

await ok(`/person/${darwin.id}`, { birthPlace: 'The Mount, Shrewsbury', note: 'test' }, 'PATCH'); assert.equal((await ok(`/person/${darwin.id}`)).birthPlace, 'The Mount, Shrewsbury'); const h = await ok(`/person/${darwin.id}/history`); assert.match(h[0].summary, /birthplace/)
await undoLatest(); assert.notEqual((await ok(`/person/${darwin.id}`)).birthPlace, 'The Mount, Shrewsbury'); step('edit, history and undo')
assert.equal((await raw(`/person/${darwin.id}`, { birthDate: '1900', deathDate: '1850' }, 'PATCH')).status, 400); assert.equal((await raw(`/person/${darwin.id}`, { birthDate: 'last week' }, 'PATCH')).status, 400); step('refuses dates that make no sense')
assert.match((await raw('/family', { people: [{ key: 'a', name: 'Test Swap', birthDate: '11-04-1996' }], links: [] })).json.error, /could be/); step('never guesses between day and month')

const [m] = await ok('/matches?limit=1'); if (m) { await ok(`/matches/${m.id}`, { same: true }); const kept = await ok(`/person/${m.a.id}`)
assert.ok(kept.family.parents.length >= m.a.family.parents.length); assert.equal((await raw(`/matches/${m.id}`, { same: true })).status, 409); await undoLatest(); const again = await ok(`/person/${m.b.id}`); assert.equal(again.family.children.length + again.family.parents.length, m.b.family.children.length + m.b.family.parents.length); step(`joined and separated two records of ${m.a.name}`) }
const [f] = await ok('/flagged?limit=1'); await ok(`/flagged/${f.id}`, { correct: false }); await undoLatest(); step('doubtful link removed and restored')

const ged = `0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Robert Waring /Darwin/\n1 SEX M\n1 BIRT\n2 DATE 30 MAY 1766\n1 DEAT\n2 DATE 13 NOV 1848\n0 @I2@ INDI\n1 NAME Charles /Darwin/\n1 SEX M\n1 BIRT\n2 DATE 12 FEB 1809\n1 DEAT Y\n0 @F1@ FAM\n1 HUSB @I1@\n1 CHIL @I2@\n0 TRLR\n`
const g = await ok('/gedcom', ged, 'POST', 'text/plain'), cmp = await ok('/compare', { people: g.people }); assert.equal(g.people.length, 2); assert.ok(Object.keys(cmp.matches).length >= 1); step(`GEDCOM read: ${g.people.length} people, ${Object.keys(cmp.matches).length} already on the tree`)
assert.equal((await raw('/gedcom', 'hello', 'POST', 'text/plain')).status, 400)

// private trees: nothing leaves the owner's hands until it is published, and only the permitted details after that
const tree = { title: 'Zqtest family', me: 'c', people: [{ key: 'a', name: 'Zqtest Elder', sex: 'M', birthDate: '1870', deathDate: '1940', birthPlace: 'Zqville', occupation: 'Zqweaver', source: { file: 0, page: null, quote: 'secret quote' } }, { key: 'b', name: 'Zqtest Hidden', birthDate: '1900', deathDate: '1960', birthPlace: 'Zqtown', hide: true }, { key: 'c', name: 'Zqtest Living', birthDate: '1980', birthPlace: 'Zqcity', unsure: [{ field: 'birthDate', why: 'Zqdoubt' }] }, { key: 'd', name: 'Charles Darwin', sex: 'M', birthDate: '12 February 1809', deathDate: '19 April 1882' }], links: [{ type: 'P', a: 'a', b: 'b' }, { type: 'P', a: 'b', b: 'c' }, { type: 'P', a: 'zz', b: 'c' }] }
const signed = token; token = ''; assert.equal((await raw('/trees', tree)).status, 401); token = (await ok('/contributor', { unnamed: true })).token; const quiet = token
const { id: tid } = await ok('/trees', tree), held = await ok(`/trees/${tid}`); assert.equal(held.links.length, 2); assert.ok(!JSON.stringify(held).includes('secret quote')); assert.equal((await ok('/stats')).people, before.people); assert.equal((await ok('/search?q=Zqtest')).length, 0)
assert.equal((await raw(`/trees/${tid}/publish`, {})).status, 428, 'publishing needs a name')
for (const t2 of ['', signed]) { token = t2; for (const [u, b, m] of [[`/trees/${tid}`], [`/trees/${tid}`, tree, 'PUT'], [`/trees/${tid}/publish`, {}], [`/trees/${tid}/withdraw`, {}]] as any) assert.ok([401, 404].includes((await raw(u, b, m)).status), `${m ?? ''} ${u} is closed to others`); assert.ok(!(await ok('/trees')).some((x: any) => x.id === tid)) } step('a private tree is closed to everyone else')
token = quiet; const cold = await ok('/finds', { ...tree, people: tree.people.map((p: any) => ({ ...p, existing: undefined })) }); assert.deepEqual([cold.relatives, cold.line], [[], null], 'nothing is said before a match is confirmed'); step('a private tree learns about relatives only from confirmed matches')
await ok('/contributor', { name: 'Flow test' }, 'PATCH'); const pub = await ok(`/trees/${tid}/publish`, {}); assert.equal(pub.added, 4); assert.equal((await raw(`/trees/${tid}`, tree, 'PUT')).status, 409); assert.equal((await raw(`/trees/${tid}`, undefined, 'DELETE')).status, 409)
token = ''; const outside = JSON.stringify([await ok(`/person/${pub.ids.a}`), await ok(`/person/${pub.ids.b}`), await ok(`/person/${pub.ids.c}`), await ok(`/tree/${pub.ids.b}`), await ok(`/path?a=${pub.ids.a}&b=${pub.ids.c}`), await ok('/changes'), await ok(`/person/${pub.ids.b}/history`), await ok('/search?q=Zqtest'), await ok(`/cards?ids=${Object.values(pub.ids).join(',')}`)])
assert.ok(outside.includes('Zqtest Elder')); assert.ok(!/Zqtest (Hidden|Living)|Zqtown|Zqcity|Zqdoubt|"1900"|"1980"/.test(outside), 'leaked a hidden person'); step('a public tree shows the dead, and hides the living and anyone withheld')
token = quiet; await ok(`/person/${pub.ids.b}`, { occupation: 'Zqclerk' }, 'PATCH'); token = ''; assert.equal((await ok(`/person/${pub.ids.b}`)).name, 'Private person'); step('a withheld person stays hidden after an edit')
token = quiet; await ok(`/trees/${tid}/withdraw`, {}); assert.equal((await ok(`/trees/${tid}`)).public, false); token = ''; assert.equal((await ok('/search?q=Zqtest')).length, 0); token = quiet; const republished = await ok(`/trees/${tid}/publish`, {}); assert.equal(republished.added, 4); await ok(`/trees/${tid}/withdraw`, {}); await ok(`/trees/${tid}`, undefined, 'DELETE'); assert.equal((await raw(`/trees/${tid}`)).status, 404); step('made private, published again, made private and deleted')
const after = await ok('/stats'); assert.deepEqual([after.people, after.links, after.openMatches, after.flagged, after.largest], [before.people, before.links, before.openMatches, before.flagged, before.largest]); step('the tree is exactly as it was')
