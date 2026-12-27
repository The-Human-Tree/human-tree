/**
 * Prepares the main page's diagram from .cache/web/graph.bin and a clean copy of the database:
 * its shape, the entry numbers, the names, and how many recorded people were born by each decade.
 * Every line is one step (a parent, child or marriage) of the shortest path to Charlemagne, who is at the center.
 */
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { DATA, pool, one, q, NONE } from '../server/db.ts'
import { Graph } from '../server/graph.ts'
const g = Graph.open(DATA + '/graph.bin'), N = g.n, root = (await one(`select id from person where ext_id='Q3044'`))!.id as number
const depth = new Int16Array(N + 1).fill(-1), order = new Uint32Array(N); let h = 0, t = 0
order[t++] = root; depth[root] = 0
while (h < t) { const x = order[h++]; for (const [y] of g.around(x)) if (depth[y] < 0) { depth[y] = depth[x] + 1; order[t++] = y } }
const gap = (a: number, b: number) => { const d = Math.abs(g.angle[a] - g.angle[b]); return Math.min(d, 1 - d) }
/** The next person toward the center: of the possible ones, the one on the same branch. */
const inward = (x: number) => { let best = 0, d = 9; for (const [y] of g.around(x)) if (depth[y] === depth[x] - 1 && gap(x, y) < d) { d = gap(x, y); best = y } return best }
const famous = [...order.subarray(0, t)].filter(x => !g.hidden[x]).sort((a, b) => g.fame[b] - g.fame[a]).slice(0, 9000)
const at = new Map<number, number>(), list: number[] = [], take = (x: number) => { if (!at.has(x)) { at.set(x, list.length); list.push(x) } }
take(root); for (const f of famous) { if (list.length > 60000) break; for (let x = f; !at.has(x); x = inward(x)) take(x) }
for (let i = 0; i < t && list.length < 95000; i += Math.max(1, Math.floor(t / 34000))) take(order[i])
const n = list.length, angle = new Uint16Array(n), est = new Int16Array(n), fame = new Uint8Array(n), up = new Uint32Array(n), far = new Uint16Array(n), id = new Uint32Array(n)
let was = 0, loose = 0
list.forEach((x, i) => {
  const v = Math.round(g.angle[x] * 65536) & 65535; angle[i] = v - was; was = v; est[i] = g.est[x] === NONE ? 1700 : g.est[x]; fame[i] = Math.min(255, g.fame[x]); far[i] = depth[x]; id[i] = g.hidden[x] ? 0 : x
  let y = x; if (x !== root) do y = inward(y); while (!at.has(y))
  up[i] = at.get(y)!; if (depth[x] - depth[y] > 1) loose++
})
const planes = (x: Uint16Array | Int16Array | Uint32Array) => { const s = x.BYTES_PER_ELEMENT, i = new Uint8Array(x.buffer), o = new Uint8Array(i.length); for (let k = 0; k < s; k++) for (let j = 0; j < n; j++) o[k * n + j] = i[j * s + k]; return o }
const put = (name: string, b: Buffer) => { const z = gzipSync(b, { level: 9 }); writeFileSync(`src/ring/${name}.bin`, z); console.log(name, Math.round(z.length / 1000), 'KB') }
put('shape', Buffer.concat([planes(angle), planes(est), fame, planes(up), planes(far)])); put('ids', Buffer.from(planes(id)))
const names = new Map((await q('select id,name from person where id=any($1) and not hidden and merged_into is null', [list])).map((r: any) => [r.id, r.name.replace(/\n/g, ' ')])), top = famous.slice(0, 1500).filter(x => at.has(x))
put('names', Buffer.from(list.map(x => names.get(x) ?? '').join('\n')))
const years: [number, number][] = []; let sum = 0
for (const r of await q(`select least(2020, ceil(est_year/10.0)*10)::int y, count(*)::int c from person where est_year is not null and merged_into is null group by 1 order by 1`)) { sum += r.c; if (r.y >= 1000) years.push([r.y, sum]) }
writeFileSync('src/start/scale.json', JSON.stringify({ shown: n, years, notable: top.slice(0, 260).map(x => [at.get(x), names.get(x)]) }))
console.log(n, 'people,', loose, 'without their neighbour, farthest', Math.max(...far), 'from', t); await pool.end()
