/** Works out what the raw links imply: connected families, estimated birth years, who may be living, and positions on the rings. */
import { Graph, PARENT, CHILD, saveAngles } from '../server/graph.ts'
import { copyInts, copyIn, DATA, NONE, notLive, one, pool, q } from '../server/db.ts'
notLive()
const THIS_YEAR = new Date().getFullYear(), LIFESPAN = 110
const g = await Graph.load()
const N = g.n
const birth = new Int16Array(N + 1).fill(NONE), death = new Int16Array(N + 1).fill(NONE), hasWiki = new Uint8Array(N + 1), dutch = new Uint8Array(N + 1), closed = new Uint8Array(N + 1) // sources with nothing from the last 110 years
await copyInts(`select id, birth_year, death_year, (wiki_title is not null)::int, (source='openarchives')::int, (source in('suriname','sweden'))::int from person`, 6, r => { closed[r[0]] = r[5]; birth[r[0]] = r[1]; death[r[0]] = r[2]; hasWiki[r[0]] = r[3]; dutch[r[0]] = r[4] })

// Birth years: recorded where known, otherwise carried over from relatives, nearest first.
const est = new Int16Array(N + 1).fill(NONE), hops = new Uint8Array(N + 1).fill(255)
let front: number[] = []
for (let i = 1; i <= N; i++) {
  if (birth[i] !== NONE) { est[i] = birth[i]; hops[i] = 0; front.push(i) }
  else if (death[i] !== NONE) { est[i] = death[i] - 60; hops[i] = 1; front.push(i) }
}
for (let d = 1; front.length && d < 250; d++) {
  const cand = new Set<number>()
  for (const x of front) for (let e = g.off[x]; e < g.off[x + 1]; e++) if (est[g.nbr[e]] === NONE) cand.add(g.nbr[e])
  const vals: [number, number][] = []
  for (const x of cand) {
    let s = 0, c = 0
    for (let e = g.off[x]; e < g.off[x + 1]; e++) { const y = g.nbr[e]; if (est[y] === NONE) continue; const k = g.kind[e]; s += est[y] + (k === PARENT ? 30 : k === CHILD ? -30 : 0); c++ }
    vals.push([x, Math.round(s / c)])
  }
  for (const [x, v] of vals) { est[x] = v; hops[x] = d }
  front = vals.map(v => v[0])
}
// Anyone who could still be alive is hidden, unless they are an adult with their own Wikipedia article.
const living = new Uint8Array(N + 1), hidden = new Uint8Array(N + 1); let nl = 0, nh = 0
for (let i = 1; i <= N; i++) {
  if (death[i] !== NONE || closed[i]) continue
  const latest = est[i] === NONE ? THIS_YEAR : est[i] + Math.min(hops[i], 6) * 25
  if (latest > THIS_YEAR - LIFESPAN) { living[i] = 1; nl++; if (!(hasWiki[i] && g.fame[i] >= 3 && birth[i] !== NONE && birth[i] <= THIS_YEAR - 18)) { hidden[i] = 1; nh++ } }
}
console.log(`may be living ${nl}, hidden ${nh}`)

// Connected families, numbered from the largest.
const comp = new Int32Array(N + 1), queue = new Uint32Array(N + 1); const sizes: [number, number][] = []; let c = 0
for (let i = 1; i <= N; i++) if (!comp[i]) {
  c++; let h = 0, t = 0; queue[t++] = i; comp[i] = c
  while (h < t) { const x = queue[h++]; for (let e = g.off[x]; e < g.off[x + 1]; e++) { const y = g.nbr[e]; if (!comp[y]) { comp[y] = c; queue[t++] = y } } }
  sizes.push([c, t])
}
sizes.sort((a, b) => b[1] - a[1]); const rank = new Int32Array(c + 1); sizes.forEach(([id], i) => (rank[id] = i + 1))
for (let i = 1; i <= N; i++) comp[i] = rank[comp[i]]
console.log('largest families', sizes.slice(0, 6).map(s => s[1]).join(', '), 'of', c)

// Ring angles: a spanning tree from Charlemagne, so lines tend to run outwards; every branch owns an arc the size of its family.
// The Dutch records are far denser than the rest, so each of those people counts for less or they would fill the whole circle.
const weight = (x: number) => (dutch[x] ? 0.1 : 1)
const charles = await one<{ id: number }>(`select id from person where ext_id='Q3044'`)
let rootId = charles && comp[charles.id] === 1 ? charles.id : 1
if (comp[rootId] !== 1) for (let i = 1; i <= N; i++) if (comp[i] === 1) { rootId = i; break }
const order = queue; let h = 0, t = 0; const par = new Uint32Array(N + 1), size = new Float64Array(N + 1), angle = new Float32Array(g.cap + 1).fill(-1)
order[t++] = rootId; par[rootId] = rootId
while (h < t) { const x = order[h++]; for (let e = g.off[x]; e < g.off[x + 1]; e++) { const y = g.nbr[e]; if (!par[y]) { par[y] = x; order[t++] = y } } }
for (let i = t - 1; i >= 0; i--) { const x = order[i]; size[x] += weight(x); if (x !== rootId) size[par[x]] += size[x] }
const start = new Float64Array(N + 1), used = new Float64Array(N + 1)
for (let i = 0; i < t; i++) { const x = order[i]; if (x !== rootId) { const p = par[x]; start[x] = start[p] + used[p]; used[p] += size[x] } angle[x] = (start[x] + size[x] / 2) / size[rootId] }
saveAngles(angle)

// Hero sample: well-known people plus everyone on their way back to the middle.
const famous: number[] = []; for (let i = 0; i < t; i++) if (!hidden[order[i]]) famous.push(order[i])
famous.sort((a, b) => g.fame[b] - g.fame[a])
const pick = new Map<number, number>(); const list: number[] = []
const take = (x: number) => { if (!pick.has(x)) { pick.set(x, list.length); list.push(x) } }
take(rootId)
for (const f of famous.slice(0, 9000)) { if (list.length > 60000) break; for (let x = f; !pick.has(x); x = par[x]) take(x) }
for (let i = 0; i < t && list.length < 95000; i += Math.max(1, Math.floor(t / 34000))) take(order[i])
const buf = new Float32Array(list.length * 5)
list.forEach((x, i) => { buf[i * 5] = hidden[x] ? 0 : x; buf[i * 5 + 1] = angle[x]; buf[i * 5 + 2] = est[x]; buf[i * 5 + 3] = g.fame[x]; buf[i * 5 + 4] = pick.get(par[x]) ?? -1 })
const { writeFileSync } = await import('node:fs'); writeFileSync(DATA + '/ring.bin', Buffer.from(buf.buffer))
console.log('ring sample', list.length, 'of', t, 'root', rootId)

function* rows() { for (let i = 1; i <= N; i++) yield `${i}\t${est[i] === NONE ? '\\N' : est[i]}\t${living[i] ? 't' : 'f'}\t${hidden[i] ? 't' : 'f'}\t${comp[i]}` }
await q('drop table if exists derived'); await q('create unlogged table derived(id int, est smallint, living bool, hidden bool, comp int)')
await copyIn('derived', rows()); await q('create index on derived(id)'); await q('analyze derived')
await q(`update person p set est_year=d.est, living=d.living, hidden=d.hidden or p.withheld, component=d.comp from derived d where d.id=p.id
  and (p.est_year is distinct from d.est or p.living<>d.living or p.hidden<>(d.hidden or p.withheld) or p.component is distinct from d.comp)`)
await q('drop table derived')
const s = (k: string, v: unknown) => q('insert into meta values($1,$2) on conflict(key) do update set value=$2', [k, JSON.stringify(v)])
await s('families', sizes.slice(0, 50).map(x => x[1])); await s('family_count', sizes.filter(x => x[1] > 1).length)
await s('computed_at', new Date().toISOString())
await pool.end(); console.log('done')
