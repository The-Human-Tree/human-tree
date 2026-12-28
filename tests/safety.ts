/** Limits, administration and requests, against a running API on a spare copy of the database. It leaves test entries behind, so it refuses the usual database.
 *  Start the API with TRUST_FORWARDED=1, so that the test can pretend to be several visitors, then run this with the same DATABASE_URL:
 *  node --import tsx tests/safety.ts */
import assert from 'node:assert/strict'
import { spare } from './spare.ts'
import { one, pool, q } from '../server/db.ts'
const API = process.env.API ?? 'http://localhost:5181/api', step = (s: string) => console.log('ok  ' + s), at = `10.${Date.now() % 250}.${Math.floor(Math.random() * 250)}.`
if (!/_test$/.test((await one('select current_database() d'))!.d)) throw new Error('Use a database whose name ends in _test')
await spare(API)
type Who = { token: string; ip: string; id: number }
const raw = async (w: Who | null, path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') => { const r = await fetch(API + path, { method, headers: { 'x-real-ip': w?.ip ?? at + 250, 'x-forwarded-for': w?.ip ?? at + 250, ...(w ? { 'x-contributor': w.token } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, json: await r.json() as any } }
const ok = async (w: Who | null, path: string, body?: unknown, method?: string) => { const r = await raw(w, path, body, method); assert.ok(r.status < 300, `${path}: ${r.status} ${JSON.stringify(r.json)}`); return r.json }
const JOB = 'naturalist ' + at
let k = 0; const join = async (name: string): Promise<Who> => { const ip = at + ++k, r = await ok({ token: '', ip, id: 0 }, '/contributor', { name }), c = await one('select id from contributor where name=$1 order by id desc limit 1', [name]); return { token: r.token, ip, id: c!.id } }
const crowd = (n: number, tag: string) => ({ people: Array.from({ length: n }, (_, i) => ({ key: `${tag}${i}`, name: `Zq${tag} Person ${i}`, birthDate: '1700', deathDate: '1760' })), links: Array.from({ length: n - 1 }, (_, i) => ({ type: 'S', a: `${tag}${i}`, b: `${tag}${i + 1}` })).slice(0, 1) })

const boss = await join('Safety admin'), vandal = await join('Safety vandal ' + at), good = await join('Safety good ' + at)
assert.equal((await raw(boss, '/admin/requests')).status, 403); assert.equal((await ok(boss, '/admin')).id, boss.id); await q(`update contributor set role='admin' where id=$1`, [boss.id]); assert.equal((await ok(boss, '/admin')).admin, true)
for (const [p, b] of [['/admin/requests'], ['/admin/contributors'], ['/admin/contributors/1/undo', {}], ['/admin/contributors/1', { blocked: true }], ['/admin/pause', { on: true }], ['/admin/person/5', { how: 'erase' }], ['/admin/requests/1', { status: 'done' }]] as const) for (const w of [null, vandal]) assert.equal((await raw(w, p, b)).status, 403, p); step('administration is closed to everyone else')

const big = await raw(vandal, '/family', crowd(1001, 'big')); assert.equal(big.status, 429); assert.match(big.json.error, /1,000/)
const many = { people: [{ key: 'a', name: 'Zq Links', deathDate: '1800' }], links: Array.from({ length: 5000 }, () => ({ type: 'S', a: 'a', b: 'zz' })) }; assert.ok((await raw(vandal, '/family', many)).status >= 400)
const added = await ok(vandal, '/family', crowd(900, 'mob')), first = added.ids.mob0; assert.equal((await raw(vandal, '/family', crowd(101, 'more'))).status, 429); step('one person can add 1,000 people a day')
const twin = await join('Safety twin'); twin.ip = vandal.ip; await ok(twin, '/family', crowd(1000, 'twin')); const third = await join('Safety third'); third.ip = vandal.ip; assert.equal((await raw(third, '/family', crowd(200, 'third'))).status, 429); step('a new name from the same address does not reset the limit')
const together = await Promise.all(['p', 'q', 'r'].map(t => raw(good, '/family', crowd(400, t)))); assert.equal(together.filter(r => r.status < 300).length, 2); step('requests sent at the same moment are counted')
await ok(boss, `/admin/contributors/${good.id}`, { role: 'trusted' }); await ok(good, '/family', crowd(1500, 'large')); step('a trusted contributor can add more')

const darwin = (await ok(null, '/by-ext?ids=Q1035'))[0], was = await ok(null, `/person/${darwin.id}`)
await ok(good, `/person/${darwin.id}`, { occupation: JOB }, 'PATCH'); const edit = (await ok(null, `/person/${darwin.id}/history`))[0]
await ok(vandal, `/revert/${edit.id}`, {}); await ok(vandal, `/person/${darwin.id}`, { name: 'Zq Vandalised', birthPlace: 'Zq Nowhere' }, 'PATCH'); await ok(good, `/person/${darwin.id}`, { birthPlace: 'Shrewsbury, England' }, 'PATCH')
await ok(good, '/family', { people: [{ key: 'kid', name: 'Zq Later Child', birthDate: '1730', deathDate: '1790' }, { key: 'p', existing: first }], links: [{ type: 'P', a: 'p', b: 'kid' }] })
const addId = Number((await one(`select id from revision where action='add' and contributor_id=$1 order by id limit 1`, [vandal.id]))!.id); assert.equal((await raw(good, `/revert/${addId}`, {})).status, 403)
await ok(boss, `/admin/contributors/${vandal.id}`, { blocked: true }); assert.equal((await raw(vandal, `/person/${darwin.id}`, { occupation: 'x' }, 'PATCH')).status, 403)
const undo = await ok(boss, `/admin/contributors/${vandal.id}/undo`, {}); assert.equal(undo.left, 0); assert.equal(undo.undone, 3)
const now = await ok(null, `/person/${darwin.id}`); assert.equal(now.name, was.name); assert.equal(now.birthPlace, 'Shrewsbury, England', 'a later correction is kept'); assert.equal(now.occupation, JOB, 'a change that was wrongly reverted is back'); assert.equal((await raw(null, `/person/${first}`)).status, 404); assert.equal((await one('select count(*)::int n from person where created_by=$1', [vandal.id]))!.n, 0)
assert.equal((await one('select count(*)::int n from link l where not exists(select 1 from person where id=l.a) or not exists(select 1 from person where id=l.b)'))!.n, 0); step('an administrator undoes everything one person changed, and keeps later work by others')
assert.ok(!(await ok(null, '/changes')).some((c: any) => c.who.startsWith('Safety vandal ' + at))); step('a blocked contributor’s name is not shown')

await ok(boss, '/admin/pause', { on: true }); assert.equal((await raw(good, `/person/${darwin.id}`, { occupation: 'x' }, 'PATCH')).status, 503); await ok(boss, '/admin/pause', { on: false }); step('changes can be paused')

const target = await ok(good, '/family', { people: [{ key: 't', name: 'Zqremove Person', birthDate: '1880', deathDate: '1950', birthPlace: 'Zqplace' }, { key: 'u', name: 'Zqremove Child', birthDate: '1910', deathDate: '1980' }], links: [{ type: 'P', a: 't', b: 'u' }] }), id = target.ids.t; await ok(good, `/person/${id}`, { name: 'Zqremove Renamed' }, 'PATCH')
assert.equal((await raw(null, '/requests', { kind: 'remove', message: 'x' })).status, 400); const req = await ok(null, '/requests', { kind: 'remove', person: id, relation: 'family', message: 'Please remove my grandfather', email: 'someone@example.org' })
for (let i = 0; i < 4; i++) await ok(null, '/requests', { kind: 'report', message: 'again' }); assert.equal((await raw(null, '/requests', { kind: 'report', message: 'again' })).status, 429); const row = (await ok(boss, '/admin/requests')).find((r: any) => r.id === req.id); assert.equal(row.email, 'someone@example.org'); step('requests are received, limited, and shown to administrators')
const leak = async () => JSON.stringify([await ok(null, `/person/${id}`), await ok(null, `/person/${target.ids.u}`), await ok(null, `/tree/${id}`), await ok(null, '/changes'), await ok(null, `/person/${id}/history`), await ok(null, '/search?q=Zqremove'), await ok(null, `/cards?ids=${id}`)]).replaceAll('Zqremove Child', '')
await ok(boss, `/admin/person/${id}`, { how: 'hide' }); assert.ok(!/Zqremove|Zqplace/.test(await leak())); await ok(boss, `/admin/person/${id}`, { how: 'show' }); assert.equal((await ok(null, `/person/${id}`)).name, 'Zqremove Renamed'); step('an entry can be hidden and shown again')
await ok(boss, `/admin/person/${id}`, { how: 'erase' }); assert.ok(!/Zqremove|Zqplace/.test(await leak())); assert.equal((await ok(good, `/person/${id}`)).name === 'Zqremove Renamed', false)
assert.equal((await one(`select count(*)::int n from revision where concat(summary, before, after) like '%Zqremove Person%' or concat(summary, before, after) like '%Zqremove Renamed%'`))!.n, 0, 'the name is left in the history'); assert.equal((await one('select count(*)::int n from person where name like $1 or birth_place=$2', ['Zqremove %e%', 'Zqplace']))!.n <= 1, true)
await ok(boss, `/admin/requests/${req.id}`, { status: 'done' }); assert.equal((await one('select email from request where id=$1', [req.id]))!.email, null); step('erased details are gone from the entry and its history, and the email address is deleted')
const seen = await ok(null, '/admin'); assert.equal(seen.admin, false); await pool.end()
