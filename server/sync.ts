/** Online, several copies of the server run at once, each with its own graph. They stay in step by reading the list of changes. */
import type { Graph } from './graph.ts'
import { q } from './db.ts'
type Pair = [type: 'P' | 'S' | 'B', a: number, b: number]
type Touched = { people: number[]; pairs: Pair[] }
/** The people and links that a change may have altered. What they are now is always read from the database. */
export function touched(v: any): Touched {
  const b = v.before ?? {}, a = v.after ?? {}
  if (['revert', 'restore', 'hide'].includes(v.action)) return { people: b.people ?? [], pairs: b.pairs ?? [] }
  if (v.action === 'add') return { people: a.people ?? [], pairs: a.pairs ?? [] }
  if (v.action === 'edit') return { people: v.person_id ? [v.person_id] : [], pairs: [] }
  if (v.action === 'merge') return { people: [], pairs: (b.moved ?? []).flatMap((l: any) => [[l.type, l.a, l.b], [l.type, l.na, l.nb]] as Pair[]) }
  if (v.action === 'repair') return { people: v.person_id ? [v.person_id] : [], pairs: (b.links ?? []).map((l: any) => [l.type, l.a, l.b] as Pair) }
  if (['flag', 'doubt'].includes(v.action) && b.link) return { people: [], pairs: [[b.link.type, b.link.a, b.link.b]] }
  return { people: [], pairs: [] }
}
let last = 0, seen = new Set<number>(), going: Promise<boolean> | null = null
/** The changes up to this one are in the file the graph was opened from. */
export const startAfter = (n: number) => { last = Math.max(last, n) }
/** Takes in changes made elsewhere. Repeating one is harmless. */
export const catchUp = (g: Graph) => (going ??= run(g).finally(() => { going = null }))
async function run(g: Graph) {
  // a change can become visible slightly after one with a higher number, so the most recent ones are looked at again
  const fresh = await q('select id,action,person_id,before,after from revision where id>$1 and not id=any($2) order by id', [last - 40, [...seen]]); if (!fresh.length) return false
  const people = new Set<number>(), pairs = new Map<string, Pair>()
  for (const v of fresh) { const t = touched(v); for (const p of t.people) people.add(p); for (const l of t.pairs) pairs.set(l.join(), l) }
  if (people.size) {
    const now = new Map((await q('select id,est_year,fame,hidden from person where id=any($1)', [[...people]])).map(p => [p.id, p])), base = g.base
    for (const id of people) { const p = now.get(id); if (!p) { if (g.known.has(id)) { for (const [y, k] of [...g.around(id)]) g.removeLink(k === 3 ? 'S' : k === 4 ? 'B' : 'P', k === 1 ? y : id, k === 1 ? id : y); g.dropPerson(id) } } else if (id > base && !g.known.has(id)) g.addPerson(id, { est: p.est_year, fame: p.fame, hidden: p.hidden }); else { g.est[id] = p.est_year ?? g.est[id]; g.hidden[id] = p.hidden ? 1 : 0 } }
  }
  if (pairs.size) {
    const l = [...pairs.values()], now = new Set((await q(`select distinct l.type,l.a,l.b from link l join unnest($1::text[],$2::int[],$3::int[]) x(t,a,b) on l.type=x.t and l.a=x.a and l.b=x.b where l.status<>'disputed'`, [l.map(x => x[0]), l.map(x => x[1]), l.map(x => x[2])])).map(x => `${x.type},${x.a},${x.b}`))
    for (const [k, [t, a, b]] of pairs) if (now.has(k)) g.addLink(t, a, b); else g.removeLink(t, a, b)
  }
  for (const v of fresh) { seen.add(Number(v.id)); last = Math.max(last, Number(v.id)) } for (const x of seen) if (x <= last - 40) seen.delete(x)
  return true
}
