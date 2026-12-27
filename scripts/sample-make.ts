/** Picks a few thousand people from the full database for db/sample. Nobody who may be living, hidden or added by a contributor is included.
 *  Run: DATABASE_URL=<a clean full copy> node --max-old-space-size=8192 --import tsx scripts/sample-make.ts */
import { mkdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { pool, q } from '../server/db.ts'
import { Graph } from '../server/graph.ts'
import { HOME } from '../src/start/paths.ts'
const g = await Graph.load(), charles = (await q(`select id from person where ext_id='Q3044'`))[0].id as number
const ok = new Set<number>(), no = new Set<number>(), chosen = new Set<number>()
const OPEN = `not living and not hidden and not withheld and merged_into is null and created_by is null and source in ('wikidata','openarchives') and (death_year is not null or est_year<1900)`
const check = async (ids: number[]) => { const ask = ids.filter(x => !ok.has(x) && !no.has(x)); if (ask.length) { for (const r of await q(`select id from person where id=any($1) and ${OPEN}`, [ask])) ok.add(r.id); for (const x of ask) if (!ok.has(x)) no.add(x) } return ids.filter(x => ok.has(x)) }
/** Someone and their closest relatives, up to `most` people. */
async function around(id: number, most: number) { const seen = new Set(await check([id])); let front = [...seen]; while (front.length && seen.size < most) { const next = await check([...new Set(front.flatMap(x => [...g.around(x)].map(([y]) => y)))].filter(x => !seen.has(x))); for (const x of next) if (seen.size < most) seen.add(x); front = next } for (const x of seen) chosen.add(x) }
const route = async (a: number, b: number) => { const p = g.path(a, b); if (p) for (const x of await check(p.ids)) chosen.add(x); return !!p && p.ids.every(x => ok.has(x)) }
const ext = new Map((await q('select id, ext_id from person where ext_id=any($1)', [[...HOME.pairs.flat(), ...HOME.start, 'Q762', 'Q1339', 'Q8023', 'Q5592', 'Q254', 'Q255', 'Q5588', 'Q8027', 'Q7251', 'Q307', 'Q1001', 'Q868', 'Q1035', 'Q91']])).map(r => [r.ext_id as string, r.id as number]))
for (const id of ext.values()) await around(id, 60)
for (const [a, b] of [...HOME.pairs, ['Q1035', 'Q91'], ['Q1035', 'Q9439']]) console.log(a, b, await route(ext.get(a)!, ext.get(b)!) ? 'whole route' : 'route has a gap')
const famous = await q(`select id from person where component=1 and source='wikidata' and ${OPEN} order by fame desc limit 220`); for (const { id } of famous) { await around(id, 14); await route(id, charles) }
// Dutch families, some joined to the rest and some on their own
const dutch = await q(`select id from (select id, component, row_number() over (partition by component=1 order by md5(id::text)) k from person where source='openarchives' and ${OPEN} and est_year between 1780 and 1880 and component < 400000) x where k <= 30`); for (const { id } of dutch) { await around(id, 25); if (g.component(id) === 1) await route(id, charles) }
// work for the Review page
const matches = await q(`select m.a, m.b from match m join person a on a.id=m.a join person b on b.id=m.b where m.status='open' order by (a.name='Dirk Jan de Geer') desc, m.id limit 60`); for (const m of matches) { await around(m.a, 8); await around(m.b, 8) }
const doubts = await q(`(select a,b from link where status='disputed' and source='wikidata' order by md5(id::text) limit 40) union all (select a,b from link where status='disputed' and source='openarchives' order by md5(id::text) limit 20)`); for (const d of doubts) if ((await check([d.a, d.b])).length === 2) { await around(d.a, 6); await around(d.b, 6) }

const ids = [...chosen], P = ['id', 'source', 'ext_id', 'name', 'sex', 'birth_year', 'birth_date', 'death_year', 'death_date', 'birth_place', 'death_place', 'occupation', 'description', 'image', 'wiki_title', 'fame', 'records', 'est_year']
const people = await q(`select ${P} from person where id=any($1) and ${OPEN} order by id`, [ids]), links = await q('select type,a,b,source,status,reason from link where a=any($1) and b=any($1) order by a,b,type', [ids]), pairs = await q(`select a,b,score,evidence from match where status='open' and a=any($1) and b=any($1) order by id`, [ids])
if (people.length !== ids.length) throw new Error('Someone who should be left out was chosen')
mkdirSync('db/sample', { recursive: true }); const put = (f: string, rows: any[]) => { const z = gzipSync(rows.map(r => JSON.stringify(Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null && v !== 0 || false)))).join('\n'), { level: 9 }); writeFileSync(`db/sample/${f}.jsonl.gz`, z); console.log(f, rows.length, `${Math.round(z.length / 1024)} KB`) }
put('people', people.map(p => ({ ...p, angle: g.angle[p.id] < 0 ? null : +g.angle[p.id].toFixed(6) }))); put('links', links); put('matches', pairs); console.log(people.reduce((o, p) => ({ ...o, [p.source]: (o[p.source] ?? 0) + 1 }), {} as Record<string, number>), 'disputed', links.filter(l => l.status === 'disputed').length)
await pool.end()
