import { readDate, yearOf } from '../shared/dates.ts'
import Fastify from 'fastify'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { Graph, PARENT, CHILD, SPOUSE, SIBLING } from './graph.ts'
import { DATA, HOSTED, LIVE, q, one, pool } from './db.ts'
import { citations, linkCitation } from '../shared/sources.ts'
import { card, cards, contributor, hashed, rows, search, COLS } from './people.ts'
import { candidates, likeness } from './match.ts'
import { parseGedcom } from '../shared/gedcom.ts'
import { MAX_OUTPUT, MODEL, readDocuments, ready, type Used } from './read.ts'
import { cost, left, reserve, settle } from './budget.ts'
import { catchUp, startAfter, touched } from './sync.ts'
import { mayBeLiving, NAMELESS, type Draft } from '../shared/tree.ts'
import { Readable } from 'node:stream'
import { Worker } from 'node:worker_threads'
import { clear, useCache } from './cache.ts'
import { waitUntil } from '@vercel/functions'
import { AUTO, actor, flip, JOINING, look, on, round, setMeta, status } from './upkeep.ts'
import { inWords, type Because } from './judge.ts'
import { refresh } from './wikidata.ts'
import { dropDraft, keepFamily, openDraft, readOnly, tidy as tidyUp } from './drafts.ts'
import { seal, unseal } from './seal.ts'
import { openApi } from './api.ts'
import { findsFor, findsOf } from './finds.ts'
import { Nearby, type View } from './nearby.ts'
import { allow, allowOne, paused, visitor, type Me } from './safety.ts'
import { legs, phrase, type Sex } from '../shared/kinship.ts'
import type { Start } from '../scripts/graph-file.ts'
import type { Card, Rel, Tree, TreeNode } from '../shared/types.ts'

if (!LIVE) for (const f of ['trees', 'safety', 'upkeep', 'drafts']) await q(readFileSync(new URL(`../db/${f}.sql`, import.meta.url), 'utf8')) // safe to repeat
export const app = Fastify({ bodyLimit: 40 << 20 })
/** Beside the live database, the graph starts from a file made with it, then takes in every change recorded since. */
const FILE = HOSTED || (LIVE && existsSync(DATA + '/graph.bin') && existsSync(DATA + '/start.json'))
if (LIVE && !HOSTED) console.log(`This is the live database: changes made here are public at once.${FILE ? '' : ` Reading everyone's relationships from it, which takes about half an hour. Copy graph.bin and start.json to ${DATA} to start faster.`}`)
let g!: Graph; if (FILE && !HOSTED) g = Graph.open(DATA + '/graph.bin'); if (!FILE) { startAfter(Number((await one('select coalesce(max(id),0) n from revision'))!.n)); g = await Graph.load(); g.joinEdited() }
const opened = HOSTED ? new Promise<void>((ok, no) => { const t = Date.now(), w = new Worker(new URL('./open-graph.mjs', import.meta.url), { workerData: DATA + '/graph.bin' }); w.once('message', f => { g = Graph.from(f); console.log(`graph ready in ${Date.now() - t} ms`); ok() }); w.once('error', no) }) : Promise.resolve()
opened.catch(e => { console.error(e); process.exit(1) })
/** These read only the database, so they never wait for the graph. */
const EARLY = new Set(['search', 'cards', 'me', 'contributor', 'read', 'changes', 'trees', 'warm', 'flagged', 'person/:id/history', 'requests', 'admin', 'admin/contributors', 'admin/requests', 'admin/upkeep', 'upkeep/run', 'drafts', 'v1', 'v1/openapi.json', 'v1/search', 'v1/people', 'v1/families'].map(x => '/api/' + x).concat('/mcp'))
/** These answer at once with the family alone, marked `partial`, and in full once the graph is open. */
const SOON = new Set(['/api/person/:id', '/api/tree/:id'])
app.addContentTypeParser('text/plain', { parseAs: 'string' }, (_r, b, d) => d(null, b))
const fail = (code: number, msg: string) => Object.assign(new Error(msg), { statusCode: code })
const num = (v: unknown) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > (g ? g.n : 2 ** 31 - 1)) throw fail(404, 'No entry exists with this number'); return n }
const who = (r: any) => contributor(r.headers['x-contributor'])
/** Whoever holds this browser's secret, with or without a public name. Enough for a private tree. */
const holder = async (r: any) => (await who(r)) ?? (() => { throw fail(401, 'A contributor name is required') })()
/** Public changes also need a name to show beside them. */
const need = async (r: any): Promise<Me> => { const c = await holder(r); if (!c.name) throw fail(428, 'A contributor name is required'); return c }
/** The visitor's address. Vercel sets this header itself, so it cannot be made up there. */
const address = (r: any) => (HOSTED || process.env.TRUST_FORWARDED ? String(r.headers['x-forwarded-for'] ?? '').split(',')[0].trim() : '') || r.ip
if (HOSTED) {
  useCache(app)
  const seen = new Map<string, { n: number; since: number }>()
  app.addHook('preHandler', async (r: any) => {
    // Claude and ChatGPT ask on behalf of many people from a few addresses, so the open API allows more than the site itself
    const open = /^\/(api\/v1|mcp)(\/|$)/.test(r.routeOptions?.url ?? '')
    if (open || r.method !== 'GET') { const k = `${open}${address(r)}`, t = Date.now(); let c = seen.get(k); if (!c || t - c.since > 3_600_000) { if (seen.size > 20_000) seen.clear(); seen.set(k, c = { n: 0, since: t }) } if (++c.n > (open ? 6000 : 400)) throw fail(429, 'Too many requests. Try again later.') }
    if (EARLY.has(r.routeOptions?.url)) return
    if (!g && r.method === 'GET' && SOON.has(r.routeOptions?.url)) return
    await upToDate()
  })
}
/** Online, waits until the graph is open and takes in what has changed, because the answer may be kept for everyone. */
async function upToDate() { if (LIVE) { await opened; if (await catchUp(g)) stats = null } }
const YEAR = new Date().getFullYear()
const real = async (id: number) => { for (let i = 0; i < 9; i++) { const r = await one('select merged_into m from person where id=$1', [id]); if (!r) throw fail(404, 'No entry exists with this number'); if (!r.m) return id; id = r.m } return id }

// ---------- reading ----------
let stats: any = null, statsAt = 0
/** Online, the totals of the original data come from a file, so that only what has changed since is counted. */
const start = FILE ? JSON.parse(readFileSync(DATA + '/start.json', 'utf8')) as Start : null; if (start?.lastRevision) startAfter(start.lastRevision)
/** Entries from the original data that were hidden since. The homepage diagram, whose names are part of the site, leaves them out. */
const gone = async () => (await q(`select id from person where withheld and id in (select x::int from revision, jsonb_array_elements_text(before->'people') x where action='hide')`)).map(x => x.id as number)
const count = async () => {
  const hidden = gone()
  if (start) {
    const [c, m] = await Promise.all([
      one(`select (select count(*) from person where id>$1)::int added, (select count(*) from person where merged_into is not null)::int merged, (select count(*) from link where status='disputed')::int d`, [start.lastPerson]),
      one(`select (select count(*) from match where status='open')::int n, (select count(*) from revision)::int e`)])
    stats = { people: start.people + c!.added - (c!.merged - start.merged), links: g.edges, flagged: c!.d, openMatches: m!.n, sources: [...start.sources, ...(c!.added ? [{ source: 'community', n: c!.added }] : [])], edits: m!.e, largest: g.familySize(0, 1) || 0, families: start.families, gone: await hidden }; statsAt = Date.now(); return
  }
  const [p, l, m, s, e, f] = await Promise.all([
    one('select count(*)::int n from person where merged_into is null'), one(`select count(*) filter (where status<>'disputed')::int n, count(*) filter (where status='disputed')::int d from link`),
    one(`select count(*)::int n from match where status='open'`), q('select source, count(*)::int n from person group by 1 order by 2 desc'), one('select count(*)::int n from revision'),
    q(`select key,value from meta where key in ('families','family_count')`)])
  const mv = Object.fromEntries(f.map(x => [x.key, x.value]))
  stats = { people: p!.n, links: l!.n, flagged: l!.d, openMatches: m!.n, sources: s, edits: e!.n, largest: g.familySize(0, 1) || 0, families: mv.family_count ?? 0, gone: await hidden }; statsAt = Date.now()
}
if (!HOSTED) count().catch(() => {}) // ready before the first visit; later visits get the last count while a new one is made
app.get('/api/stats', async () => { if (!stats) await count(); else if (Date.now() - statsAt > (HOSTED ? 900_000 : 60_000)) { statsAt = Date.now(); count().catch(() => {}) } return stats })
/** Called at the first sign of a visitor, so that the server and the database are awake by the time they search. */
app.get('/api/warm', async () => { await Promise.all([opened, one('select 1 x')]); return { ok: true } })
app.get('/api/search', async (r: any) => { const me = await who(r); return search(String(r.query.q ?? '').slice(0, 120), me?.id ?? null, { limit: Math.min(+r.query.limit || 8, 40), famous: r.query.famous === '1' }) })
app.get('/api/cards', async (r: any) => { const me = await who(r); return cards(String(r.query.ids ?? '').split(',').map(Number).filter(Number.isInteger).slice(0, 200), me?.id) })
app.get('/api/by-ext', async (r: any) => { // stable links for well-known people
  const ids = String(r.query.ids ?? '').split(',').slice(0, 60), found = await q(`select ${COLS} from person where ext_id = any($1)`, [ids])
  const m = new Map(found.map(x => [x.ext_id, x])); return ids.map(i => m.get(i)).filter(Boolean).map(x => ({ ...card(x), ext: x.ext_id, connected: g.component(x.id) === 1, familySize: 0 }))
})

const byYear = (a: Card, b: Card) => (a.est ?? 9999) - (b.est ?? 9999)
async function person(id: number, me: number | null, full = true) {
  const whole = !!g, near1 = whole ? null : new Nearby(), v: View = near1 ?? g
  const r = await one(`select ${COLS} from person where id=$1`, [id]); if (!r) throw fail(404, 'No entry exists with this number')
  const c = card(r, me)
  const kin = () => {
    const par = v.of(id, PARENT), sp = v.of(id, SPOUSE), ch = v.of(id, CHILD), sib = new Set(v.of(id, SIBLING))
    for (const p of par) for (const x of v.of(p, CHILD)) if (x !== id) sib.add(x)
    return { par, sp, ch, sib }
  }
  const { par, sp, ch, sib } = near1 ? await near1.settle(kin) : kin()
  const near = full && !c.private && whole ? g.nearest(id, 6) : []
  const m = await rows([...par, ...sp, ...ch, ...sib, ...near.map(n => n.id)])
  const ls = await q('select id, type, a, b, status, source, cite from link where (a=$1 or b=$1)', [id]); const st = new Map<string, any>(); for (const l of ls) st.set(`${l.type}${l.a === id ? l.b : l.a}`, l)
  const rel = (ids: Iterable<number>, t: string): Rel[] => [...ids].map(i => m.get(i)).filter(Boolean).map(x => { const l = st.get(t + x.id), k = card(x, me); return { ...k, status: l?.status ?? 'recorded', linkId: l?.id, linkSource: l?.source, linkCite: c.private || k.private || !l ? undefined : linkCitation(l, l.b === id ? r : x) ?? undefined } }).sort(byYear)
  const flags = await q(`select id, reason, case when a=$1 then b else a end other from link where status='disputed' and (a=$1 or b=$1)`, [id]), fr = await rows(flags.map(f => f.other))
  // records of the same person in other sources, which were merged into this one
  const also = c.private ? [] : await q('select source, ext_id from person where merged_into=$1 and not withheld and ext_id is not null order by id limit 20', [id])
  const mt = full ? (await one(`select count(*)::int n from match where status='open' and (a=$1 or b=$1)`, [id]))!.n : 0
  const comp = v.component(id)
  return {
    ...(whole ? {} : { partial: true }), ...c, extId: c.private ? null : r.ext_id, birthPlace: c.private ? null : r.birth_place, deathPlace: c.private ? null : r.death_place, occupation: c.private ? null : r.occupation, wikiTitle: c.private ? null : r.wiki_title, cite: c.private ? null : citations(r.source, r.ext_id, r.cite), also: also.map(x => ({ source: x.source, extId: x.ext_id })),
    angle: v.angle[r.id], records: r.records, component: comp, familySize: v.familySize(id, comp),
    family: { parents: rel(par, 'P'), spouses: rel(sp, 'S'), children: rel(ch, 'P'), siblings: rel(sib, 'B') },
    nearest: near.map(n => ({ steps: n.steps, person: card(m.get(n.id), me) })), flags: flags.map(f => ({ id: f.id, reason: f.reason, other: card(fr.get(f.other), me) })), matches: mt,
  }
}
app.get('/api/person/:id', async (r: any) => { const me = await who(r); return person(await real(num(r.params.id)), me?.id ?? null) })
app.get('/api/person/:id/history', async (r: any) => changes(num(r.params.id)))

app.get('/api/tree/:id', async (r: any) => treeOf(num(r.params.id), await who(r), r.query))
async function treeOf(id: number, me: { id: number } | null, query: { up?: unknown; down?: unknown; siblings?: unknown }): Promise<Tree> {
  const root = await real(id), up = Math.min(+(query.up ?? 3), 6), down = Math.min(+(query.down ?? 2), 4)
  const whole = !!g, near = whole ? null : new Nearby(), v: View = near ?? g, CAP = 420
  const gather = () => {
  const gen = new Map<number, number>([[root, 0]])
  let f = [root]
  for (let d = 1; d <= up; d++) { const nx: number[] = []; for (const x of f) for (const p of v.of(x, PARENT)) if (!gen.has(p) && gen.size < CAP) { gen.set(p, -d); nx.push(p) } f = nx }
  f = [root]
  for (let d = 1; d <= down; d++) { const nx: number[] = []; for (const x of f) for (const c of v.of(x, CHILD)) if (!gen.has(c) && gen.size < CAP) { gen.set(c, d); nx.push(c) } f = nx }
  for (const [x, d] of [...gen]) if (d >= 0) for (const s of v.of(x, SPOUSE)) if (!gen.has(s) && gen.size < CAP) gen.set(s, d)
  if (query.siblings !== '0') for (const p of v.of(root, PARENT)) for (const s of v.of(p, CHILD)) if (!gen.has(s) && gen.size < CAP) gen.set(s, 0)
  // the other parent of each half-brother or half-sister, so the tree can say which marriage they came from
  if (query.siblings !== '0') for (const [x, d] of [...gen]) if (d === 0 && x !== root) for (const p of v.of(x, PARENT)) if (!gen.has(p) && gen.size < CAP + 40) gen.set(p, -1)
  for (const x of gen.keys()) v.of(x, PARENT) // so that everyone's other relatives can be counted
  return gen
  }
  const gen = near ? await near.settle(gather) : gather()
  const m = await rows([...gen.keys()]), nodes: TreeNode[] = []
  for (const [x, d] of gen) { const row = m.get(x); if (!row) continue; const hid = (k: number) => v.of(x, k).filter(y => !gen.has(y)).length; nodes.push({ ...card(row, me?.id), gen: d, reach: d <= 0 ? v.reach(x) : 0, angle: v.angle[x], more: { up: hid(PARENT), down: hid(CHILD), spouse: hid(SPOUSE) } }) }
  const ls = await q('select type,a,b,status from link where a=any($1) and b=any($1) and status<>\'disputed\'', [[...gen.keys()]])
  return { ...(whole ? {} : { partial: true as const }), root, nodes, parents: ls.filter(l => l.type === 'P').map(l => [l.a, l.b, l.status]), spouses: ls.filter(l => l.type === 'S').map(l => [l.a, l.b, l.status]) }
}

async function chain(ids: number[], me: number | null) { return (await cards(ids, me)).map((c, i) => ({ ...c, angle: g.angle[ids[i]] })) }
app.get('/api/path', async (r: any) => pathOf(num(r.query.a), num(r.query.b), await who(r)))
async function pathOf(from: number, to: number, me: { id: number } | null) {
  const a = await real(from), b = await real(to), t = performance.now()
  const p = g.path(a, b), bl = g.blood(a, b), ms = performance.now() - t
  const [ca, cb] = await cards([a, b], me?.id)
  if (!p) { return { found: false, a: ca, b: cb ?? ca, ms, visited: 0, sizeA: g.familySize(a), sizeB: g.familySize(b) } }
  const sexOf = async (ids: number[]) => { const m = await rows(ids); return ids.map(i => (m.get(i)?.sex ?? 'U') as Sex) }
  const named = async (ids: number[], steps: number[]) => {
    const up = (i: number) => (ids[i] == null ? [] : g.of(ids[i], PARENT)), l = legs(steps, await sexOf(ids), { parents: i => up(i).length > 1, half: i => { const x = up(i - 1), y = up(i + 1); return x.length > 1 && y.length > 1 && x.filter(p => y.includes(p)).length === 1 } })
    return { l, words: phrase(l) }
  }, way = p.steps.length ? await named(p.ids, p.steps) : null
  return {
    found: true, a: ca, b: cb ?? ca, ms, visited: p.visited, chain: { people: await chain(p.ids, me?.id ?? null), steps: p.steps, words: way && way.l.length <= 3 ? way.words : undefined },
    blood: bl ? { people: await chain(bl.ids, me?.id ?? null), steps: bl.steps, ancestor: bl.ancestor, words: (await named(bl.ids, bl.steps)).words || 'the same person' } : null,
  }
}
app.get('/api/islands', async (r: any) => { // well-known people nobody has connected yet
  const x = start ? await q(`select ${COLS} from person where id=any($1) and not hidden and merged_into is null order by fame desc, id`, [start.islands]) : await q(`select ${COLS} from person where fame>=90 and component<>1 and not hidden and merged_into is null order by fame desc, id limit 200`)
  return x.filter(p => g.component(p.id) !== 1).slice(0, +(r.query.limit ?? 12)).map(p => ({ ...card(p), familySize: 0 }))
})
/** What the automatic check made of a record that it left to people. */
const opinion = (f?: { verdict: string; because: Because[] | null }) => (f?.because?.length ? `${({ same: 'Probably the same person', different: 'Probably different people', dates: 'Probably a wrong date', wrong: 'Probably not the parent' } as Record<string, string>)[f.verdict] ?? 'Not settled'}: ${inWords(f.because)}.` : null)
app.get('/api/flagged', async (r: any) => {
  const most = Math.min(+(r.query.limit ?? 20), 100)
  let ls = start ? await q(`select id, a, b, reason, source from link where id=any($1) and status='disputed' order by array_position($1, id) limit $2`, [start.disputed, most]) : []
  // sorting every disputed link takes seconds, so online the first few thousand are ranked in advance
  if (ls.length < most) ls = await q(`select l.id, l.a, l.b, l.reason, l.source from link l join person p on p.id=l.a join person c on c.id=l.b where l.status='disputed' order by p.fame+c.fame desc, l.id limit $1`, [most])
  const m = await rows(ls.flatMap(l => [l.a, l.b])), f = new Map((await q(`select target,verdict,because from finding where kind='link' and target=any($1)`, [ls.map(l => l.id)])).map(x => [Number(x.target), x]))
  return ls.map(l => ({ id: l.id, reason: l.reason, note: opinion(f.get(Number(l.id))), parent: card(m.get(l.a)), child: card(m.get(l.b)) }))
})

// ---------- contributing ----------
app.get('/api/me', async (r: any) => { const c = await who(r); if (!c) return null; const mine = (await one('select count(*)::int n from person where created_by=$1', [c.id]))!.n; const trees = (await one('select count(*)::int n from tree where contributor_id=$1', [c.id]))!.n; return { name: c.name, mePerson: c.me_person, added: mine, trees } })
app.post('/api/contributor', async (r: any) => {
  const name = String(r.body?.name ?? '').trim().slice(0, 60); if (!name && r.body?.unnamed !== true) throw fail(400, 'A contributor name is required')
  const token = randomBytes(18).toString('base64url'); await q('insert into contributor(name,token) values($1,$2)', [name, hashed(token)]); return { token, name }
})
app.patch('/api/contributor', async (r: any) => { const me = await holder(r), name = String(r.body?.name ?? '').trim().slice(0, 60); if (!name) throw fail(400, 'A contributor name is required'); await q('update contributor set name=$1 where id=$2', [name, me.id]); return { name } })
/** Checks a change once the person who made it has been answered. Nobody waits for it, and nothing they sent is lost if it fails. */
function check(revision: number | null | undefined) {
  if (!revision) return
  const work = (async () => { try { if (await on() && await look(revision)) { stats = null; if (HOSTED) await clear(); else await catchUp(g) } } catch (e) { console.error('not checked:', revision, (e as Error).message) } })()
  if (HOSTED) waitUntil(work)
}
type In = { key: string; existing?: number; name?: string; sex?: string; birthDate?: string | null; deathDate?: string | null; birthPlace?: string | null; deathPlace?: string | null; occupation?: string | null; description?: string | null; cite?: string | null; deceased?: boolean; self?: boolean; hide?: boolean }
const clean = (s: unknown, n = 200) => { const t = String(s ?? '').trim().slice(0, n); return t || null }
export const cleanDate = (s: unknown) => { const r = readDate(clean(s, 40)); if (r.error) throw fail(400, r.error); if (r.choices) throw fail(400, `"${s}" could be ${r.choices.join(' or ')}. Enter the month as a word.`); return r.value ?? null }
async function insertPerson(db: any, d: In, me: number) {
  const bd = cleanDate(d.birthDate), dd = cleanDate(d.deathDate), by = yearOf(bd), dy = yearOf(dd), name = clean(d.name, 160); if (!name) throw fail(400, 'A full or partial name is required')
  if (by && dy && dy < by) throw fail(400, `The death date of ${name} is before the birth date`)
  const living = mayBeLiving({ birthYear: by, deathYear: dy, deceased: d.deceased }), withheld = d.hide === true
  const r = (await db.query(`insert into person(source,name,sex,birth_year,birth_date,death_year,death_date,birth_place,death_place,occupation,description,est_year,living,hidden,withheld,created_by,cite)
    values('community',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$3,$11,$12,$13,$14,$15) returning id`, [name, ['M', 'F'].includes(d.sex ?? '') ? d.sex : 'U', by, bd, dy, dd, clean(d.birthPlace), clean(d.deathPlace), clean(d.occupation), clean(d.description, 600), living, living || withheld, withheld, me, clean(d.cite, 300)])).rows[0]
  return { id: r.id as number, est: by, hidden: living || withheld, name }
}
const checkParent = async (db: any, a: number, b: number) => {
  const m = new Map((await db.query('select id,name,birth_year,death_year from person where id=any($1)', [[a, b]])).rows.map((x: any) => [x.id, x])) as any, p = m.get(a), c = m.get(b)
  if (p?.birth_year != null && c?.birth_year != null && c.birth_year - p.birth_year < 11) throw fail(400, `${p.name} (born ${p.birth_year}) is too young to be a parent of ${c.name} (born ${c.birth_year})`)
  for (let f = [b], seen = new Set(f); f.length;) { const n: number[] = []; for (const x of f) for (const y of g.of(x, CHILD)) { if (y === a) throw fail(400, `${p?.name} is already a descendant of ${c?.name}`); if (!seen.has(y) && seen.size < 50_000) { seen.add(y); n.push(y) } } f = n }
}
app.post('/api/family', async (r: any) => addFamily(await need(r), address(r), r.body?.people ?? [], r.body?.links ?? []))
async function addFamily(me: Me, ip: string, people: In[], links: { type: 'P' | 'S'; a: string; b: string }[], tree?: number) {
  if (!people.length || people.length > 20_000) throw fail(400, people.length ? 'The limit is 20,000 people per import. Larger files must be divided.' : 'No people were entered')
  // a family has about three links for each person, and any beyond that count as people
  const fresh = people.filter(p => !p.existing).length, size = fresh + Math.max(0, links.length - 3 * people.length)
  const db = await pool.connect(); const ids = new Map<string, number>(), made: Awaited<ReturnType<typeof insertPerson>>[] = [], linked: any[] = []; let skipped = 0, saved = 0
  try {
    await db.query('begin'); await allow(db, me, ip, size)
    for (const p of people) { if (p.existing) ids.set(p.key, await real(num(p.existing))); else { const x = await insertPerson(db, p, me.id); made.push(x); ids.set(p.key, x.id); if (p.self) await db.query('update contributor set me_person=$1 where id=$2', [x.id, me.id]) } }
    for (const l of links) {
      const a = ids.get(l.a), b = ids.get(l.b); if (!a || !b || a === b || !['P', 'S'].includes(l.type)) continue
      if ([...g.around(a <= g.n ? a : 0)].some(([n, k]) => n === b && k === (l.type === 'P' ? CHILD : SPOUSE))) continue
      if (l.type === 'P') try { await checkParent(db, a, b) } catch (e) { if (people.length < 25) throw e; skipped++; continue }
      const x = (await db.query(`insert into link(type,a,b,source,created_by) values($1,$2,$3,'community',$4) returning id`, [l.type, a, b, me.id])).rows[0]; linked.push({ ...l, a, b, id: x.id })
    }
    const nm = made.length === 1 ? made[0].name : `${made.length} people`
    const visible = made.length === 1 && made[0].hidden ? 'a private person' : nm
    const target = made.find(m => !m.hidden)?.id ?? made[0]?.id ?? null
    if (made.length || linked.length) { const v = await db.query(`insert into revision(person_id,contributor_id,action,summary,after) values($1,$2,'add',$3,$4) returning id`, [target, me.id, made.length ? `Added ${visible}` : `Linked ${linked.length} ${linked.length === 1 ? 'relative' : 'relatives'}`, JSON.stringify({ people: made.map(m => m.id), links: linked.map(l => l.id), pairs: linked.map(l => [l.type, l.a, l.b]) })]); saved = Number(v.rows[0].id); if (tree) await db.query('update tree set revision_id=$1, updated_at=now() where id=$2', [v.rows[0].id, tree]) }
    await db.query('commit')
  } catch (e) { await db.query('rollback'); throw e } finally { db.release() }
  for (const m of made) g.addPerson(m.id, { est: m.est, hidden: m.hidden }); for (const l of linked) g.addLink(l.type, l.a, l.b)
  stats = null; check(saved)
  return { ids: Object.fromEntries(ids), added: made.length, linked: linked.length, skipped }
}
app.post('/api/candidates', async (r: any) => { const me = await who(r); return candidates({ ...r.body, name: String(r.body?.name ?? '').slice(0, 160), birthYear: yearOf(r.body?.birthDate), deathYear: yearOf(r.body?.deathDate) }, me?.id ?? null) })
app.post('/api/gedcom', async (r: any) => { try { return parseGedcom(String(r.body ?? '')) } catch (e: any) { throw fail(400, e.message) } })
type Tie = { type: string; a: string; b: string }
/** A relative: how they are related, their name, and their year of birth if known. */
type Near = [number, string, number | null]
/** Existing entries that may be the same people. Only people who have died are compared: living people are never matched. Someone whose birth year isn't known is compared too, but then a relative has to agree. */
async function compare(people: In[], me: number | null, links: Tie[] = []) {
  const out: Record<string, Awaited<ReturnType<typeof candidates>>> = {}, all = people.filter(p => !p.existing && p.name && p.name !== NAMELESS).map(p => ({ key: String(p.key), name: String(p.name).slice(0, 160), sex: p.sex, birthDate: readDate(p.birthDate).value ?? null, birthPlace: p.birthPlace, birthYear: yearOf(readDate(p.birthDate).value), deathYear: yearOf(readDate(p.deathDate).value), deceased: p.deceased })).filter(p => !mayBeLiving(p))
  const names = new Map(people.map(p => [String(p.key), String(p.name ?? '')])), born = new Map(people.map(p => [String(p.key), yearOf(readDate(p.birthDate).value)])), kin = new Map<string, Near[]>()
  for (const l of links.slice(0, 40_000)) for (const [x, y, k] of l?.type === 'P' ? [[l.b, l.a, PARENT], [l.a, l.b, CHILD]] as const : [[l?.a, l?.b, SPOUSE], [l?.b, l?.a, SPOUSE]] as const) { const n = names.get(String(y)); if (n && n !== NAMELESS && n.includes(' ')) kin.set(String(x), [...(kin.get(String(x)) ?? []), [k, n, born.get(String(y)) ?? null]]) }
  const list = all.filter(p => p.birthYear != null || kin.has(p.key)).slice(0, 3000)
  for (let i = 0; i < list.length; i += 8) await Promise.all(list.slice(i, i + 8).map(async p => { const near = kin.get(p.key) ?? [], c = await alike(await candidates(p, me, near.length ? 8 : 3), near, p.birthYear == null); if (c.length && c[0].score > 0.72) out[p.key] = c.slice(0, 3) }))
  return { matches: out, checked: list.length }
}
/** Raises entries whose relatives have the same names and, where known, were born about the same time. Relatives whose details are hidden are never compared, since a match would give their name away. `must`: leave out entries without such a relative. */
async function alike(c: Awaited<ReturnType<typeof candidates>>, near: Near[], must: boolean) {
  if (!c.length || !near.length || !g) return must ? [] : c
  const at = c.map(x => [...g.around(x.person.id)].filter(([y, k]) => k !== SIBLING && !g.hidden[y]).slice(0, 40)), m = await rows(at.flatMap(l => l.map(([y]) => y))), WORD: Record<number, string> = { [PARENT]: 'parent', [CHILD]: 'child', [SPOUSE]: 'spouse' }
  return c.flatMap((x, i) => { const said = new Set<string>(); for (const [y, k] of at[i]) { const r = m.get(y); if (r && !card(r).private && near.some(([kk, n, year]) => kk === k && likeness(n, r.name) > 0.75 && (year == null || r.birth_year == null || Math.abs(year - r.birth_year) <= 5))) said.add(`Same ${WORD[k]}: ${r.name}`) } return must && !said.size ? [] : [{ ...x, score: Math.min(1, x.score + Math.min(0.4, said.size * 0.25)), why: [...x.why, ...[...said].slice(0, 3).map(text => ({ ok: true, text }))] }] }).sort((a, b) => b.score - a.score)
}
const listOf = (r: any) => { const p = r.body?.people; if (!Array.isArray(p) || p.length > 20_000) throw fail(400, 'No people were entered'); return p as In[] }
app.post('/api/compare', async (r: any) => compare(listOf(r), (await who(r))?.id ?? null, Array.isArray(r.body.links) ? r.body.links : []))
/** What a family that is not public can learn. Nothing sent here is kept. */
app.post('/api/finds', async (r: any) => findsFor(g, tidy(r.body), (await who(r))?.id ?? null))
app.get('/api/finds/:id', async (r: any) => findsOf(g, await real(num(r.params.id)), (await who(r))?.id ?? null))

// ---------- family trees kept by one contributor ----------
// A private tree lives only in this table. Nothing in it reaches the person, link or search tables until its owner publishes it.
/** The tree is locked with the secret in its owner's browser, so nobody else can read it, not even in the database. */
const lock = (r: any, d: Draft) => JSON.stringify({ sealed: seal('tree', r.headers['x-contributor'], d).toString('base64') })
const unlock = (r: any, data: any): Draft => (data?.sealed ? unseal('tree', r.headers['x-contributor'], Buffer.from(data.sealed, 'base64')) : data)
const own = async (r: any) => { const me = await holder(r), t = await one(`select t.*, coalesce(not v.reverted, false) public, v.after from tree t left join revision v on v.id=t.revision_id where t.id=$1 and t.contributor_id=$2`, [Number(r.params.id) || 0, me.id]); if (!t) throw fail(404, 'No such tree exists, or it belongs to another contributor'); return { me, t: { ...t, data: unlock(r, t.data) } } }
const FIELDS = ['key', 'name', 'sex', 'birthDate', 'deathDate', 'birthPlace', 'deathPlace', 'occupation', 'description', 'cite', 'deceased', 'hide', 'existing', 'no', 'unsure'] as const
function tidy(b: any): Draft {
  if (!Array.isArray(b?.people) || !b.people.length) throw fail(400, 'No people were entered'); if (b.people.length > 20_000) throw fail(400, 'The limit is 20,000 people per tree. Larger files must be divided.')
  const people = b.people.map((p: any) => { const o: any = {}; for (const k of FIELDS) if (p?.[k] != null && p[k] !== '') o[k] = p[k]; o.key = String(o.key); o.name = clean(o.name, 160); if (!o.name) throw fail(400, 'A full or partial name is required'); o.birthDate = cleanDate(o.birthDate); o.deathDate = cleanDate(o.deathDate); return o }), has = new Set(people.map((p: any) => p.key))
  return { title: clean(b.title, 120) ?? 'Family tree', people, links: (b.links ?? []).filter((l: any) => ['P', 'S'].includes(l?.type) && has.has(l.a) && has.has(l.b) && l.a !== l.b).map((l: any) => ({ type: l.type, a: l.a, b: l.b })), me: has.has(b.me) ? b.me : undefined }
}
app.get('/api/trees', async (r: any) => { const me = await who(r); if (!me) return []; return (await q(`select t.id, t.data, t.updated_at at, coalesce(not v.reverted,false) public from tree t left join revision v on v.id=t.revision_id where t.contributor_id=$1 order by t.updated_at desc`, [me.id])).map(({ data, ...t }) => { const d = unlock(r, data); return { ...t, title: d.title, people: d.people.length } }) })
app.get('/api/trees/:id', async (r: any) => { const { t } = await own(r); return { id: t.id, ...t.data, public: t.public, at: t.updated_at, entry: t.public ? t.after.people[0] ?? null : null } })
app.post('/api/trees', async (r: any) => { const me = await holder(r), d = tidy(r.body); if ((await one('select count(*)::int n from tree where contributor_id=$1', [me.id]))!.n >= 30) throw fail(429, 'Up to 30 trees can be saved'); return (await one('insert into tree(contributor_id,data) values($1,$2) returning id', [me.id, lock(r, d)]))! })
app.put('/api/trees/:id', async (r: any) => { const { t } = await own(r); if (t.public) throw fail(409, 'This tree is public. Its entries are edited on their own pages.'); await q('update tree set data=$1, updated_at=now() where id=$2', [lock(r, tidy(r.body)), t.id]); return { id: t.id } })
app.delete('/api/trees/:id', async (r: any) => { const { t } = await own(r); if (t.public) throw fail(409, 'This tree is public. Make it private before deleting it.'); await q('delete from tree where id=$1', [t.id]); return { ok: true } })
app.post('/api/trees/:id/publish', async (r: any) => {
  const me = await need(r), { t } = await own(r); if (t.public) throw fail(409, 'This tree is already public'); const d = t.data as Draft
  return addFamily(me, address(r), d.people.map(p => (p.existing ? { key: p.key, existing: p.existing } : { ...p, self: p.key === d.me })) as In[], d.links, t.id)
})
app.post('/api/trees/:id/withdraw', async (r: any) => { const { me, t } = await own(r); if (!t.public) throw fail(409, 'This tree is already private'); await revert(t.revision_id, me); return { ok: true } })

// ---------- reading documents ----------
app.get('/api/read', async () => ({ ready: ready() && await left(), max: (HOSTED ? 4.2 : 27) * 1024 * 1024 })) // Vercel accepts requests of up to 4.5 MB
const LIMIT = Number(process.env.READS_PER_HOUR ?? 30), used = new Map<string, number[]>()
app.post('/api/read', async (r: any, rep) => {
  if (!ready()) throw fail(503, 'Document reading is not set up on this server')
  const now = Date.now(), mine = (used.get(address(r)) ?? []).filter(t => now - t < 3_600_000); if (mine.length >= LIMIT) throw fail(429, 'The hourly limit for reading documents has been reached. Try again later.'); used.set(address(r), [...mine, now])
  // one line of JSON at a time, so names can be shown as they are found
  const stop = new AbortController(); rep.raw.on('close', () => stop.abort())
  // the most this could cost: a PDF can hold many pages, a photograph is always small
  const most = cost(MODEL, Array.isArray(r.body?.files) && r.body.files.some((f: any) => f?.type === 'application/pdf') ? 600_000 : 99_000, MAX_OUTPUT), bill = await reserve(address(r), most), spent: Used = { input: 0, output: 0, finished: false }
  // a reading that was cut short is counted at its full length, because the part that was charged is not known
  const pay = () => settle(bill, spent.finished ? cost(MODEL, spent.input, spent.output) : spent.input ? cost(MODEL, spent.input, MAX_OUTPUT) : 0).catch(e => console.error('cost not recorded:', e?.message))
  async function* lines() { try { for await (const x of readDocuments(r.body, stop.signal, spent)) yield JSON.stringify(x) + '\n' } catch (e: any) { if (!e.statusCode) console.error('reading failed:', e?.status ?? '', e?.name ?? ''); yield JSON.stringify({ error: e.statusCode ? e.message : 'The documents could not be read. Try again.' }) + '\n' } finally { await pay() } }
  return rep.type('application/x-ndjson').header('cache-control', 'no-store').send(Readable.from(lines()))
})
const EDIT = { name: 'name', sex: 'sex', birthDate: 'birth_date', deathDate: 'death_date', birthPlace: 'birth_place', deathPlace: 'death_place', occupation: 'occupation', description: 'description' } as const
const LABEL: Record<string, string> = { name: 'name', sex: 'sex', birth_date: 'birth date', death_date: 'death date', birth_place: 'birthplace', death_place: 'place of death', occupation: 'occupation', description: 'description' }
async function applyEdit(id: number, set: Record<string, any>) {
  const s: Record<string, any> = { ...set }
  if ('birth_date' in s) { s.birth_year = yearOf(s.birth_date); if (s.birth_year != null) s.est_year = s.birth_year }
  if ('death_date' in s) s.death_year = yearOf(s.death_date)
  const k = Object.keys(s); await q(`update person set ${k.map((x, i) => `${x}=$${i + 2}`).join(',')} where id=$1`, [id, ...k.map(x => s[x])])
  const r = (await one(`update person set living = death_year is null and coalesce(birth_year,est_year,${YEAR}) > ${YEAR - 110}, hidden = death_year is null and coalesce(birth_year,est_year,${YEAR}) > ${YEAR - 110} and not (wiki_title is not null and fame>=3) or withheld where id=$1 returning est_year,hidden,fame`, [id]))!
  g.est[id] = r.est_year ?? g.est[id]; g.hidden[id] = r.hidden ? 1 : 0
}
app.patch('/api/person/:id', async (r: any) => {
  const me = await need(r), id = await real(num(r.params.id)), row = await one(`select ${COLS} from person where id=$1`, [id])
  if (row.hidden && row.created_by !== me.id) throw fail(403, 'The details of this person are hidden. Only the contributor who added them can edit the entry.')
  const before: any = {}, after: any = {}
  for (const [k, col] of Object.entries(EDIT)) if (k in (r.body ?? {})) {
    const v = k.endsWith('Date') ? cleanDate(r.body[k]) : k === 'sex' ? (['M', 'F'].includes(r.body[k]) ? r.body[k] : 'U') : clean(r.body[k], k === 'description' ? 600 : 200)
    if (k === 'name' && !v) throw fail(400, 'A full or partial name is required'); if (v !== row[col]) { before[col] = row[col]; after[col] = v }
  }
  const keys = Object.keys(after); if (!keys.length) return { changed: 0 }
  const by = yearOf(after.birth_date ?? row.birth_date), dy = yearOf(after.death_date ?? row.death_date); if (by != null && dy != null && dy < by) throw fail(400, 'The death date is before the birth date')
  await allowOne(me, address(r)); await applyEdit(id, after)
  const note = clean(r.body.note, 200), saved = await one(`insert into revision(person_id,contributor_id,action,summary,before,after) values($1,$2,'edit',$3,$4,$5) returning id`, [id, me.id, `Changed ${keys.map(k => LABEL[k]).join(', ')}${note ? `: ${note}` : ''}`, before, after])
  check(Number(saved!.id)); return { changed: keys.length }
})
/** Shown in place of a summary that would name someone whose details are hidden. */
const VEILED: Record<string, string> = { add: 'Added a private person', edit: 'Changed the details of a private person', merge: 'Merged two records of a private person', reject: 'Marked two records as different people', flag: 'Reviewed a disputed parent', revert: 'Reverted a change', restore: 'Restored a change', doubt: 'Set aside a parent', repair: 'Removed a date that belongs to someone else' }
async function changes(person?: number, auto = false) {
  const x = await q(`select r.id, r.action, r.summary, r.reverted, r.created_at at, c.name who, c.blocked_at, p.id pid, p.name pname, p.hidden from revision r left join contributor c on c.id=r.contributor_id left join person p on p.id=r.person_id where r.action<>'hide' ${person ? 'and r.person_id=$1' : `and ${auto ? '' : 'not '}coalesce(r.contributor_id in ${AUTO}, false)`} order by r.id desc limit 60`, person ? [person] : [])
  return x.map(r => ({ id: Number(r.id), action: r.action, summary: r.hidden ? VEILED[r.action] ?? 'Changed a private person' : r.summary, reverted: r.reverted, at: r.at, who: r.blocked_at ? 'Blocked contributor' : r.who || 'Unknown contributor', person: r.pid ? { id: r.pid, name: r.hidden ? 'Private person' : r.pname } : null, canRevert: !r.reverted && !['revert', 'restore'].includes(r.action) }))
}
app.get('/api/changes', async (r: any) => changes(undefined, r.query.by === 'auto'))

type Moved = { id: number; type: 'P' | 'S' | 'B'; a: number; b: number; na: number; nb: number }
async function merge(keep: number, drop: number): Promise<Moved[]> {
  const ls = await q(`select id,type,a,b,status from link where (a=$1 or b=$1) and status<>'disputed'`, [drop]), moved: Moved[] = []
  for (const l of ls) { const na = l.a === drop ? keep : l.a, nb = l.b === drop ? keep : l.b; g.removeLink(l.type, l.a, l.b); if (na !== nb) { g.addLink(l.type, na, nb); await q('update link set a=$1,b=$2 where id=$3', [na, nb, l.id]); moved.push({ id: l.id, type: l.type, a: l.a, b: l.b, na, nb }) } }
  await q('update person set merged_into=$1 where id=$2', [keep, drop]); return moved
}
app.get('/api/matches', async (r: any) => {
  const me = await who(r), ms = await q(`select m.*, f.verdict, f.because from match m join person a on a.id=m.a join person b on b.id=m.b left join finding f on f.kind='match' and f.target=m.id where m.status='open' ${r.query.person ? 'and (m.a=$2 or m.b=$2)' : 'and $2::int is null'} order by m.score desc, least(a.fame,40) desc, m.id limit $1`, [Math.min(+(r.query.limit ?? 8), 30), r.query.person ? num(r.query.person) : null])
  return Promise.all(ms.map(async m => ({ id: m.id, score: m.score, joins: g.component(m.a) === g.component(m.b) ? null : [g.familySize(m.a), g.familySize(m.b)], status: m.status, note: opinion(m), a: await person(m.a, me?.id ?? null, false), b: await person(m.b, me?.id ?? null, false) })))
})
app.post('/api/matches/:id', async (r: any) => {
  const me = await need(r), m = await one(`select * from match where id=$1 and status='open'`, [Number(r.params.id) || 0]); if (!m) throw fail(409, 'This item has already been reviewed'); await allowOne(me, address(r))
  const same = r.body?.same === true, a = await real(m.a), b = await real(m.b); await q('update match set status=$1, decided_by=$2, decided_at=now() where id=$3', [same ? 'accepted' : 'rejected', me.id, m.id])
  const nm = (await one('select name from person where id=$1', [a]))!.name, before = same && a !== b ? { moved: await merge(a, b), drop: b, match: m.id } : { match: m.id }
  await q(`insert into revision(person_id,contributor_id,action,summary,before) values($1,$2,$3,$4,$5)`, [a, me.id, same ? 'merge' : 'reject', same ? `Merged two records of ${nm}` : `Marked two records of ${nm} as different people`, before]); stats = null; return { ok: true }
})
app.post('/api/flagged/:id', async (r: any) => {
  const me = await need(r), l = await one(`select * from link where id=$1 and status='disputed'`, [Number(r.params.id) || 0]); if (!l) throw fail(409, 'This item has already been reviewed'); await allowOne(me, address(r))
  const ok = r.body?.correct === true, nm = await one('select name from person where id=$1', [l.b])
  if (ok) { await q(`update link set status='confirmed' where id=$1`, [l.id]); g.addLink(l.type, l.a, l.b) } else await q('delete from link where id=$1', [l.id])
  await q(`insert into revision(person_id,contributor_id,action,summary,before) values($1,$2,'flag',$3,$4)`, [l.b, me.id, ok ? `Confirmed a disputed parent of ${nm!.name}` : `Removed a disputed parent of ${nm!.name}`, { link: l, ok }]); stats = null; return { ok: true }
})
app.post('/api/revert/:id', async (r: any) => { const me = await need(r); await allowOne(me, address(r)); return revert(Number(r.params.id) || 0, me, me.role === 'admin') })
/** Undoes one change. With `force`, which only administrators have, added people are removed whoever added them, along with anything since attached to them. */
async function revert(id: number, me: { id: number }, force = false): Promise<{ ok: boolean }> {
  if ((await one('select action from revision where id=$1', [id]))?.action !== 'add') return undo(id, me, force)
  const db = await pool.connect() // upkeep must not merge these people while they are being removed
  try {
    await db.query(`begin; set local lock_timeout='8s'`); await db.query('select pg_advisory_xact_lock($1)', [JOINING]).catch(() => { throw fail(503, 'The server is busy. Please try again in a moment.') })
    return await undo(id, me, force)
  } finally { await db.query('rollback').catch(() => {}); db.release() }
}
async function undo(id: number, me: { id: number }, force: boolean) {
  const v = await one('select * from revision where id=$1 and not reverted', [id]); if (!v) throw fail(409, 'This change has already been reverted')
  const t = touched(v)
  if (v.action === 'edit') {
    let back = v.before
    if (force) { const now = await one(`select ${COLS} from person where id=$1`, [v.person_id]); back = Object.fromEntries(Object.entries(v.before).filter(([k]) => now?.[k] === v.after[k])) } // a later correction by someone else is kept
    if (Object.keys(back).length) await applyEdit(v.person_id, back)
  } else if (v.action === 'merge') { const b = v.before; for (const l of b.moved as Moved[]) { const kept = await q('update link set a=$1,b=$2 where id=$3 returning id', [l.a, l.b, l.id]); g.removeLink(l.type, l.na, l.nb); if (kept.length) g.addLink(l.type, l.a, l.b) } await q('update person set merged_into=null where id=$1', [b.drop]); if (b.was) await gain(v.person_id, v.after, b.was); await q(`update match set status='open' where id=$1`, [b.match]); await catchUpWith(t) }
  else if (v.action === 'reject') await q(`update match set status='open' where id=$1`, [v.before.match])
  else if (v.action === 'flag') { const l = v.before.link; if (v.before.ok) { await q(`update link set status='disputed' where id=$1`, [l.id]); g.removeLink(l.type, l.a, l.b) } else await q('insert into link(type,a,b,source,status,reason) values($1,$2,$3,$4,$5,$6)', [l.type, l.a, l.b, l.source, 'disputed', l.reason]) }
  else if (v.action === 'doubt' || v.action === 'repair') { await flip(v, true); await catchUpWith(t) }
  else if (v.action === 'add') {
    const people: number[] = v.after.people, programs = people.length ? [await actor('Automatic checks'), await actor('AI checks')] : []
    // relatives linked by upkeep are nobody's own family, so anyone may take them out
    if (v.contributor_id !== me.id && !force && people.length) throw fail(403, 'Only the contributor who added these people, or an administrator, can remove them')
    if (!force) {
      // a merge that a program made must not stop people from taking back their own family
      for (const m of await q(`select id from revision where action='merge' and not reverted and contributor_id=any($2) and (person_id=any($1) or (before->>'drop')::int=any($1)) order by id desc`, [people, programs])) await revert(Number(m.id), me)
      const later = await one('select 1 x from link where (a=any($1) or b=any($1)) and not id=any($2) union all select 1 from person where merged_into=any($1) or (id=any($1) and merged_into is not null) limit 1', [people, v.after.links]); if (later) throw fail(409, 'These people cannot be removed because other relatives or records have since been joined to them')
    } else for (const m of await q(`select id from revision where action='merge' and not reverted and (person_id=any($1) or (before->>'drop')::int=any($1)) order by id desc`, [people])) await revert(Number(m.id), me, true)
    for (const l of await q('delete from link where id=any($1) or a=any($2) or b=any($2) returning type,a,b', [v.after.links, people])) { g.removeLink(l.type, l.a, l.b); t.pairs.push([l.type, l.a, l.b]) }
    await q('update contributor set me_person=null where me_person=any($1)', [people]); await q('update revision set person_id=null where person_id=any($1)', [people]); await q('delete from match where a=any($1) or b=any($1)', [people]); await q('delete from person where id=any($1)', [people]); for (const x of people) g.dropPerson(x)
  } else throw fail(400, 'This change cannot be reverted')
  await q('update revision set reverted=true where id=$1', [v.id]); await q(`insert into revision(person_id,contributor_id,action,summary,before) values($1,$2,'revert',$3,$4)`, [v.action === 'add' ? null : v.person_id, me.id, `Reverted: ${v.summary}`, { ...t, of: Number(v.id) }]); stats = null; return { ok: true }
}
/** Brings the graph in line with the database for a few people and links. */
async function catchUpWith(t: ReturnType<typeof touched>) {
  for (const p of await q('select id,est_year,hidden from person where id=any($1)', [t.people])) { g.est[p.id] = p.est_year ?? g.est[p.id]; g.hidden[p.id] = p.hidden ? 1 : 0 }
  for (const [type, a, b] of t.pairs) if ((await q(`select 1 from link where type=$1 and a=$2 and b=$3 and status<>'disputed' limit 1`, [type, a, b])).length) g.addLink(type, a, b); else g.removeLink(type, a, b)
}
/** Gives an entry the details of the record that was merged into it, or takes them away again. What has been corrected since is kept. */
async function gain(id: number, from: any, to: any) {
  const now = await one(`select ${COLS} from person where id=$1`, [id]), set = Object.fromEntries(Object.entries(to).filter(([k]) => Object.values(EDIT).includes(k as any) && now?.[k] === from[k])); if (Object.keys(set).length) await applyEdit(id, set)
}
/** Makes a change again after someone reverted it. */
async function restore(id: number, me: { id: number }) {
  const r = await one(`select * from revision where id=$1 and action='revert' and not reverted`, [id]), v = r?.before?.of && await one('select * from revision where id=$1 and reverted', [r.before.of]); if (!v) throw fail(409, 'This change cannot be restored')
  if (v.action === 'edit') await applyEdit(v.person_id, v.after)
  else if (v.action === 'merge') { const drop = v.before.drop, x = await one('select merged_into m from person where id=$1', [drop]); if (!x || x.m) throw fail(409, 'These records cannot be merged again'); v.before = { ...v.before, moved: await merge(v.person_id, drop) }; await q('update revision set before=$2 where id=$1', [v.id, v.before]); if (v.before.was) await gain(v.person_id, v.before.was, v.after); await q(`update match set status='accepted' where id=$1`, [v.before.match]) }
  else if (v.action === 'reject') await q(`update match set status='rejected' where id=$1`, [v.before.match])
  else if (v.action === 'doubt' || v.action === 'repair') { await flip(v, false); await catchUpWith(touched(v)) }
  else if (v.action === 'flag') { const l = v.before.link; if (v.before.ok) { await q(`update link set status='confirmed' where id=$1`, [l.id]); g.addLink(l.type, l.a, l.b) } else await q(`delete from link where type=$1 and a=$2 and b=$3 and status='disputed'`, [l.type, l.a, l.b]) }
  else throw fail(409, 'People who were removed cannot be restored here')
  await q('update revision set reverted=(id=$2) where id=any($1)', [[v.id, r.id], r.id]); await q(`insert into revision(person_id,contributor_id,action,summary,before) values($1,$2,'restore',$3,$4)`, [v.person_id, me.id, `Restored: ${v.summary}`, touched(v)]); stats = null
}

// ---------- requests and reports ----------
app.post('/api/requests', async (r: any) => {
  const b = r.body ?? {}, kind = ['remove', 'privacy', 'report', 'large'].includes(b.kind) ? b.kind : null, message = clean(b.message, 2000), email = clean(b.email, 200), person = Number(b.person) || null, v = visitor(address(r)), me = await who(r)
  if (!kind) throw fail(400, 'Select the kind of request'); if (!message) throw fail(400, 'A description is required'); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400, 'The email address is not valid')
  if (kind === 'remove' && !person) throw fail(400, 'Select the entry'); if (person && !(await one('select 1 x from person where id=$1', [person]))) throw fail(400, 'No entry exists with this number')
  const s = (await one(`select count(*) filter (where visitor=$1)::int mine, count(*)::int n from request where created_at > now()-interval '1 day'`, [v]))!; if (s.mine >= 5 || s.n >= 1000) throw fail(429, 'The daily limit for requests has been reached. Try again tomorrow.')
  return one('insert into request(kind,person_id,contributor_id,relation,message,email,visitor) values($1,$2,$3,$4,$5,$6,$7) returning id', [kind, person, me?.id ?? null, clean(b.relation, 60), message, email, v])
})

// ---------- administration ----------
const boss = async (r: any): Promise<Me> => { const me = await who(r); if (me?.role !== 'admin') throw fail(403, 'This page is for administrators'); return me }
app.get('/api/admin', async (r: any) => { const me = await who(r); if (!me) return { id: null, admin: false }; if (me.role !== 'admin') return { id: me.id, admin: false }; return { id: me.id, admin: true, paused: await paused(), open: (await one(`select count(*)::int n from request where status='open'`))!.n } })
app.get('/api/admin/contributors', async (r: any) => {
  await boss(r)
  return q(`select c.id, c.name, c.role, c.blocked_at is not null blocked, x.last, x.changes, x.undone, (select count(*)::int from person where created_by=c.id) people, (select left(visitor,6) from trace where contributor_id=c.id order by at desc limit 1) origin
    from (select contributor_id id, max(created_at) last, count(*) filter (where not reverted)::int changes, count(*) filter (where reverted)::int undone from revision where action not in ('revert','restore','hide') group by 1 order by 2 desc limit 100) x join contributor c on c.id=x.id where c.token not like 'disabled-%' order by x.last desc`)
})
app.post('/api/admin/contributors/:id', async (r: any) => {
  const me = await boss(r), id = Number(r.params.id) || 0, b = r.body ?? {}; if (id === me.id) throw fail(400, 'Administrators cannot change their own access')
  const c = await one('select role from contributor where id=$1', [id]); if (!c) throw fail(404, 'No such contributor exists'); if (c.role === 'admin') throw fail(403, 'Another administrator cannot be changed here')
  if (typeof b.blocked === 'boolean') await q('update contributor set blocked_at=case when $2 then now() end where id=$1', [id, b.blocked]); if (['new', 'trusted'].includes(b.role)) await q('update contributor set role=$2 where id=$1', [id, b.role]); return { ok: true }
})
/** Undoes everything one contributor changed, newest first, and puts back what they reverted. */
app.post('/api/admin/contributors/:id/undo', async (r: any) => {
  const me = await boss(r), id = Number(r.params.id) || 0; if ((await one('select role from contributor where id=$1', [id]))?.role === 'admin') throw fail(403, 'The changes of an administrator cannot be undone together')
  let undone = 0, left = 0; const began = Date.now()
  for (const v of await q(`select id, action from revision where contributor_id=$1 and not reverted and action not in ('restore','hide') order by id desc`, [id])) {
    if (Date.now() - began > 200_000) { left++; continue }
    try { if (v.action === 'revert') await restore(Number(v.id), me); else await revert(Number(v.id), me, true); undone++ } catch (e: any) { if (e.statusCode === 409 && v.action !== 'revert') continue; left++; if (!e.statusCode) console.error('not undone:', v.id, e.message) }
  }
  return { undone, left }
})
app.post('/api/admin/pause', async (r: any) => { await boss(r); await q(`insert into meta(key,value) values('paused',$1) on conflict(key) do update set value=excluded.value`, [JSON.stringify(r.body?.on === true)]); return { ok: true } })
app.get('/api/admin/upkeep', async (r: any) => { await boss(r); return status() })
app.post('/api/admin/upkeep', async (r: any) => { await boss(r); await setMeta('upkeep', r.body?.on === true); return { ok: true } })
/** The daily round, started by the host's timer. It needs no secret: it runs at most once in 20 hours whoever asks, and does only what it would have done anyway. */
app.get('/api/upkeep/run', async () => { await tidyUp(); const x = await round(HOSTED ? 200_000 : 60_000, refresh); if ('looked' in x) { stats = null; if (HOSTED) await clear(); else await catchUp(g) } return { ran: 'looked' in x } })
app.get('/api/admin/requests', async (r: any) => { await boss(r); return q(`select r.id, r.kind, r.relation, r.message, r.email, r.status, r.created_at at, r.contributor_id contributor, c.name who, c.role, p.id person, p.name, p.withheld from request r left join contributor c on c.id=r.contributor_id left join person p on p.id=r.person_id order by (r.status='open') desc, r.id desc limit 200`) })
app.post('/api/admin/requests/:id', async (r: any) => { const me = await boss(r), s = r.body?.status; if (!['open', 'done', 'declined'].includes(s)) throw fail(400, 'Select a status'); await q(`update request set status=$2, handled_by=$3, handled_at=now(), email=case when $2='open' then email end where id=$1`, [Number(r.params.id) || 0, s, me.id]); return { ok: true } })
/** Hides an entry, shows it again, or erases its details for good. Records merged into it are treated the same way. */
app.post('/api/admin/person/:id', async (r: any) => {
  const me = await boss(r), id = await real(num(r.params.id)), how = r.body?.how, ids = [id, ...(await q('with recursive m as (select id from person where merged_into=$1 union select p.id from person p join m on p.merged_into=m.id) select id from m', [id])).map(x => x.id)]
  if (how === 'hide') {
    const was = await q('select id, hidden, withheld from person where id=any($1)', [ids]); await q('update person set withheld=true, hidden=true where id=any($1)', [ids]); for (const x of ids) g.hidden[x] = 1
    await q(`insert into revision(person_id,contributor_id,action,summary,before) values($1,$2,'hide','Hid an entry',$3)`, [id, me.id, { people: ids, pairs: [], was }])
  } else if (how === 'show') {
    const h = await one(`select before from revision where action='hide' and person_id=$1 and before ? 'was' order by id desc limit 1`, [id]); if (!h) throw fail(409, 'This entry was not hidden by an administrator')
    for (const w of h.before.was) { await q('update person set hidden=$2, withheld=$3 where id=$1', [w.id, w.hidden, w.withheld]); g.hidden[w.id] = w.hidden ? 1 : 0 }
    await q(`insert into revision(person_id,contributor_id,action,summary,before) values($1,$2,'hide','Showed an entry again',$3)`, [id, me.id, { people: ids, pairs: [] }])
  } else if (how === 'erase') {
    const names = (await q('select name from person where id=any($1)', [ids])).map(x => x.name)
    await q(`update revision set summary='Removed details', before=null, after=null, reverted=true where action='edit' and person_id=any($1)`, [ids])
    for (const nm of names) await q(`update revision set summary=replace(summary,$2,'a private person') where person_id=any($1) or before->'people' @> any(select to_jsonb(x) from unnest($1::int[]) x)`, [ids, nm])
    await q('delete from match where a=any($1) or b=any($1)', [ids])
    await q(`update person set name='Removed', sex='U', birth_year=null, birth_date=null, death_year=null, death_date=null, birth_place=null, death_place=null, occupation=null, description=null, cite=null, image=null, wiki_title=null, fame=0, records=0, est_year=null, withheld=true, hidden=true, living=true, created_by=null, ext_id='removed-'||id where id=any($1)`, [ids]); for (const x of ids) { g.hidden[x] = 1; g.fame[x] = 0 }
    await q(`update revision set before=before-'was' where action='hide' and person_id=$1`, [id]); await q(`insert into revision(person_id,contributor_id,action,summary,before) values($1,$2,'hide','Erased an entry',$3)`, [id, me.id, { people: ids, pairs: [] }])
  } else throw fail(400, 'Select what to do')
  stats = null; return { ok: true }
})
// ---------- families prepared by a person's own AI, and the open API ----------
app.get('/api/drafts', async (r: any, rep) => { rep.header('cache-control', 'private, no-store'); return openDraft(r.headers['x-draft']) })
app.delete('/api/drafts', async (r: any) => { await dropDraft(r.headers['x-draft']); return { ok: true } })
openApi(app, {
  ready: upToDate, id: num, stats: async () => { if (!stats) await count(); return stats }, person: async id => person(await real(id), null), tree: (id, up, down) => treeOf(id, null, { up, down }), path: (a, b) => pathOf(a, b, null),
  search: (text, limit) => search(text, null, { limit }), compare: (people, links) => compare(people as In[], null, links), family: (body, r) => keepFamily(body, visitor(address(r))), read: readOnly, drop: dropDraft,
  finds: async id => findsOf(g, await real(id), null), open: openDraft, learn: tree => findsFor(g, tree, null, 12),
})
app.setErrorHandler((e: any, _r, rep) => { const c = e.statusCode ?? 500; if (c >= 500) console.error(e?.stack ?? String(e)); rep.code(c).send({ error: c >= 500 ? 'An internal error occurred. Try again.' : e.message }) })
if (!LIVE) app.get('/api/spare', async () => true) // tells the tests that they may add and change entries here
if (!HOSTED) { const port = Number(process.env.API_PORT ?? 5181); await app.listen({ port, host: '127.0.0.1' }); console.log(`api on http://localhost:${port}`) }
