/** Fills an empty database with the sample people in db/sample. Run: npm run sample */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { DATA, notLive, pool, q } from '../server/db.ts'
const read = (f: string): any[] => gunzipSync(readFileSync(new URL(`../db/sample/${f}.jsonl.gz`, import.meta.url))).toString().split('\n').map(l => JSON.parse(l)), sql = (f: string) => readFileSync(new URL(`../db/${f}.sql`, import.meta.url), 'utf8')
notLive()
const stop = async (why: string) => { console.log(why); await pool.end(); process.exit(0) }
if ((await q(`select to_regclass('public.person') t`))[0].t && (await q('select 1 from person limit 1')).length) await stop('This database already has people in it, so nothing was changed.')
if (existsSync(DATA + '/angle.bin') && !existsSync(DATA + '/sample')) await stop(`${DATA}/angle.bin belongs to another copy of the tree. Set DATA_DIR to an empty folder and run this again.`)
const people = read('people'), links = read('links'), matches = read('matches')
// connected families, numbered from the largest
const up = new Map<number, number>(people.map(p => [p.id, p.id])), top = (x: number): number => { while (up.get(x) !== x) { up.set(x, up.get(up.get(x)!)!); x = up.get(x)! } return x }
for (const l of links) if (l.status !== 'disputed') up.set(top(l.a), top(l.b))
const size = new Map<number, number>(); for (const p of people) size.set(top(p.id), (size.get(top(p.id)) ?? 0) + 1)
const order = [...size].sort((a, b) => b[1] - a[1]), rank = new Map(order.map(([x], i) => [x, i + 1]))
await q(sql('schema')); await q(sql('trees')); await q(sql('safety'))
const COLS: Record<string, string> = { id: 'int', source: 'text', ext_id: 'text', name: 'text', sex: 'text', birth_year: 'int', birth_date: 'text', death_year: 'int', death_date: 'text', birth_place: 'text', death_place: 'text', occupation: 'text', description: 'text', image: 'text', wiki_title: 'text', fame: 'int', records: 'int', est_year: 'int', component: 'int' }, names = Object.keys(COLS)
const add = (table: string, cols: Record<string, string>, rows: any[], pick = (c: string) => c) => q(`insert into ${table}(${Object.keys(cols)}) select ${Object.keys(cols).map(pick)} from jsonb_to_recordset($1::jsonb) x(${Object.entries(cols).map(([c, t]) => `${c} ${t}`)})`, [JSON.stringify(rows)])
await add('person', COLS, people.map(p => ({ ...p, component: rank.get(top(p.id)) })), c => (c === 'fame' || c === 'records' ? `coalesce(${c},0)` : c))
await add('link', { type: 'text', a: 'int', b: 'int', source: 'text', status: 'text', reason: 'text' }, links); await add('match', { a: 'int', b: 'int', score: 'real', evidence: 'jsonb' }, matches, c => (c === 'score' ? 'coalesce(score,0)' : c === 'evidence' ? `coalesce(evidence,'{}')` : c))
await q(`select setval(pg_get_serial_sequence('person','id'), (select max(id) from person))`)
await q('create index if not exists link_a on link(a); create index if not exists link_b on link(b)'); await q(sql('indexes').replace(/^(alter table|vacuum).*$/gm, '')); await q('analyze')
for (const [k, v] of [['families', order.slice(0, 50).map(x => x[1])], ['family_count', order.filter(x => x[1] > 1).length], ['computed_at', new Date().toISOString()]] as const) await q('insert into meta values($1,$2) on conflict(key) do update set value=$2', [k, JSON.stringify(v)])
const angle = new Float32Array(Math.max(...people.map(p => p.id)) + 1).fill(-1); for (const p of people) if (p.angle != null) angle[p.id] = p.angle
mkdirSync(DATA, { recursive: true }); writeFileSync(DATA + '/angle.bin', Buffer.from(angle.buffer)); writeFileSync(DATA + '/sample', '')
console.log(`Loaded ${people.length.toLocaleString('en')} people and ${links.length.toLocaleString('en')} links. Start the site with: npm run dev`); await pool.end()
