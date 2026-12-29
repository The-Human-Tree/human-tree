/** What a family can learn from the tree: the notable people it is related to and how, how far back its line goes, and who was born on the same day. */
import { bloodName, legs, phrase, type Sex } from '../shared/kinship.ts'
import { kin, lookup, NAMELESS, plain, surname, years, type Draft, type TreePerson } from '../shared/tree.ts'
import { readDate } from '../shared/dates.ts'
import type { Card, Finds } from '../shared/types.ts'
import { NONE, q } from './db.ts'
import { CHILD, PARENT, SPOUSE, type Graph } from './graph.ts'
import { card, COLS, rows } from './people.ts'
type Way = { steps: number[]; sexes: Sex[] }
/** Someone in the public tree, and how the person asking is connected to them. `of`: whose relatives they are, when that is not the person asking. */
type Start = Way & { id: number; of?: string }
/** How well known someone must be: a cousin with an article is worth hearing of, a stranger many marriages away only if people know the name. */
const COUSIN = 5, FAR = 40, sexOf = (s?: string): Sex => (s === 'M' || s === 'F' ? s : 'U')
/** The way from one person in a family to everyone else in it. */
function ways(d: Draft, from: string) {
  const at = lookup(d), m = new Map<string, Way>([[from, { steps: [], sexes: [sexOf(at.get(from)?.sex)] }]]); let f = [from]
  while (f.length) { const nx: string[] = []; for (const x of f) { const w = m.get(x)!, k = kin(d, x); for (const [l, s] of [[k.parents, PARENT], [k.children, CHILD], [k.spouses, SPOUSE]] as const) for (const y of l) if (!m.has(y)) { m.set(y, { steps: [...w.steps, s], sexes: [...w.sexes, sexOf(at.get(y)?.sex)] }); nx.push(y) } } f = nx }
  return m
}
// where each person was reached from, kept between searches because it is as long as the tree. A search never waits for anything, so two cannot mix.
let from = new Int32Array(0), how = new Uint8Array(0)
/** Notable people nearest to someone. The way there may pass through people whose details are hidden, but never ends at one. `blood`: only up to an ancestor and down again, so that everyone found shares one. */
function around(g: Graph, id: number, blood: boolean, want: number, limit: number) {
  if (from.length <= g.n) { from = new Int32Array(g.n + 50_000); how = new Uint8Array(g.n + 50_000) }
  const least = blood ? COUSIN : FAR, seen = [id], out: { ids: number[]; steps: number[] }[] = [], FALLING = 8, edited = new Set<number>(g.extra.keys()); from[id] = id; how[id] = 0
  // only people whose links were edited since the graph was made need the slower way
  for (const x of g.removed) edited.add(Number(x.slice(0, x.indexOf(':'))))
  for (let i = 0, end = 1; i < seen.length && seen.length < limit && out.length < want; end = seen.length) {
    const hits: number[] = []
    const visit = (x: number, y: number, k: number) => { if (y >= from.length || from[y] || (blood && (k === SPOUSE || (how[x] & FALLING && k !== CHILD)))) return; from[y] = x; how[y] = k | (how[x] & FALLING || k !== PARENT ? FALLING : 0); seen.push(y); if (g.fame[y] >= least && !g.hidden[y]) hits.push(y) }
    for (; i < end; i++) { const x = seen[i]; if (!edited.has(x)) for (let j = g.off[x]; j < g.off[x + 1]; j++) visit(x, g.nbr[j], g.kind[j]); else for (const [y, k] of g.around(x)) visit(x, y, k) }
    for (const h of hits.sort((a, b) => g.fame[b] - g.fame[a])) { const ids = [h], steps: number[] = []; for (let x = h; x !== id; x = from[x]) { ids.unshift(from[x]); steps.unshift(how[x] & 7) } out.push({ ids, steps }) }
  }
  for (const x of seen) from[x] = 0
  return out.slice(0, want)
}
async function relatives(g: Graph, starts: Start[], want: number): Promise<Finds['relatives']> {
  type Found = { s: Start; ids: number[]; steps: number[]; blood: boolean }
  const best = new Map<number, Found>(), size = (x: Found) => x.s.steps.length + x.steps.length
  const look = (s: Start, blood: boolean) => { for (const w of [...(blood && g.fame[s.id] >= COUSIN && s.steps.length ? [{ ids: [s.id], steps: [] }] : []), ...around(g, s.id, blood, blood ? 150 : 30, blood ? 300_000 : 1_200_000)]) { const k = w.ids.at(-1)!, had = best.get(k), x = { s, blood, ...w }; if (!had || (had.blood === blood && size(x) < size(had))) best.set(k, x) } }
  for (const s of starts) look(s, true); if (best.size < 3 && starts[0]) look(starts[0], false)
  // blood relatives first, then nearness against fame: a famous name is worth a few more steps
  const rank = (x: Found) => (x.blood ? 0 : 1000) + size(x) - 2 * Math.log2(g.fame[x.ids.at(-1)!] / COUSIN)
  const list: Found[] = [], end = (x: Found) => x.ids.at(-1)!
  // many marriages away, one royal house would fill the list, so nobody is listed who is only on the way to someone else or beyond them
  for (const x of [...best.values()].sort((a, b) => rank(a) - rank(b))) { if (list.length >= want) break; if (x.blood || !list.some(y => !y.blood && (y.ids.includes(end(x)) || x.ids.includes(end(y))))) list.push(x) }
  const all = [...new Set(list.flatMap(x => x.ids))], m = await rows(all)
  const unsure = new Set((await q(`select a,b from link where status='probable' and a=any($1) and b=any($1)`, [all])).flatMap(l => [`${l.a} ${l.b}`, `${l.b} ${l.a}`]))
  return list.flatMap(({ s, ids, steps, blood }) => {
    const r = m.get(ids.at(-1)!), c = r && card(r); if (!c || c.private) return []
    const way = [...s.steps, ...steps], l = legs(way, [...s.sexes.slice(0, -1), ...ids.map(i => { const r = m.get(i); return r && !r.hidden ? sexOf(r.sex) : 'U' as Sex })])
    return [{ person: c, steps: way.length, ...(blood ? { blood } : {}), ...(l.length <= (blood ? 3 : 2) && !l.some(x => x.words === 'co-parent') ? { words: phrase(l) } : {}), ...(s.of ? { of: s.of } : {}), ...(ids.some((x, i) => i && unsure.has(`${ids[i - 1]} ${x}`)) ? { probable: true } : {}) }]
  })
}
/** Everyone before the people a family is connected to, and the earliest of them. Genealogies from before about 800 are often legendary, so they are left out. */
async function line(g: Graph, starts: Start[]): Promise<Finds['line']> {
  const seen = new Set<number>(); let oldest: { id: number; up: number; s: Start } | null = null
  for (const s of starts) { let f = [s.id], up = 0; const mine = new Set(f); while (f.length && mine.size < 20_000) { const nx: number[] = []; up++; for (const x of f) for (const [y, k] of g.around(x)) if (k === PARENT && !mine.has(y) && (g.est[y] >= 800 || g.est[y] === NONE)) { mine.add(y); nx.push(y); if (g.hidden[y]) continue; seen.add(y); if (g.est[y] !== NONE && (!oldest || g.est[y] < g.est[oldest.id])) oldest = { id: y, up, s } } f = nx } }
  if (!oldest) return null
  const family = new Set<number>(); for (const s of starts) { let f: [number, boolean][] = [[s.id, false]]; const had = new Set([s.id]); while (f.length && had.size < 5_000) { const nx: [number, boolean][] = []; for (const [x, falling] of f) for (const [y, k] of g.around(x)) if (!had.has(y) && k !== SPOUSE && !(falling && k !== CHILD)) { had.add(y); nx.push([y, falling || k !== PARENT]) } f = nx } for (const x of had) family.add(x) }
  const { id, up, s } = oldest, r = (await rows([id])).get(id), c = r && card(r); if (!c || c.private) return null
  return { ancestors: seen.size, relatives: Math.max(seen.size, family.size - starts.length), oldest: c, ...(s.steps.every(x => x === PARENT) ? { words: bloodName(s.steps.length + up, 0, sexOf(c.sex)) } : {}), ...(s.of ? { of: s.of } : {}) }
}
/** Notable people born on the same day. Only those who died some time ago, since the full birth date of a living person is never shown. */
async function birthdays(d: Draft): Promise<Finds['birthdays']> {
  const on = new Map<string, string>(); for (const p of d.people) { const v = readDate(p.birthDate).value; if (v && /^\d{4}-\d\d-\d\d$/.test(v) && !v.endsWith('-01-01')) on.set(v, p.key) }
  if (!on.size) return []
  const got = await q(`select distinct on (birth_date) ${COLS} from person where fame>=20 and source='wikidata' and death_year < extract(year from now()) - 15 and not living and not hidden and merged_into is null and birth_date=any($1) order by birth_date, fame desc`, [[...on.keys()].slice(0, 2000)])
  return got.sort((a, b) => b.fame - a.fame).slice(0, 3).map(r => ({ key: on.get(r.birth_date)!, person: card(r) }))
}
/** The family's own people first, nearest the person asking, since a long file has far more names than can be shown. */
const nearest = (d: Draft) => { const w = d.me && lookup(d).has(d.me) ? ways(d, d.me) : null, far = (p: TreePerson) => { const s = w?.get(p.key)?.steps; return s ? s.length + (s.every(x => x === PARENT) ? 0 : 10) : 99 }; return [...d.people].filter(p => p.name !== NAMELESS).sort((a, b) => far(a) - far(b)) }
/** Notable people with the same surname. Something for every family, however little of it is known. */
async function names(d: Draft): Promise<Finds['names']> {
  const had = new Map<string, string>(); for (const p of nearest(d)) { const s = surname(p.name); if (s && !had.has(plain(s))) had.set(plain(s), s); if (had.size === 6) break }
  const found = await Promise.all([...had].map(async ([k, name]) => {
    const got = await q(`select ${COLS} from person where fame>=10 and merged_into is null and not hidden and to_tsvector('simple', known_as(name, wiki_title)) @@ to_tsquery('simple',norm($1)) order by fame desc limit 300`, [k.split(' ').join(' & ')]), same = got.filter(r => { const s = surname(r.name); return s && plain(s) === k && !d.people.some(p => p.existing === r.id) })
    return same.length ? [{ name, people: same.length, person: card(same[0]) }] : []
  })); return found.flat().slice(0, 3)
}
/** Notable people born in the same town, nearest in time to the relative born there. */
async function places(d: Draft): Promise<Finds['places']> {
  const had = new Map<string, { place: string; key: string; year: number | null }>(); for (const p of nearest(d)) { const place = p.birthPlace?.split(',')[0].trim(), k = place && plain(place); if (k && k.length > 2 && !had.has(k)) had.set(k, { place: place!, key: p.key, year: years(p).birthYear }); if (had.size === 6) break }
  if (!had.size) return []
  const got = await q(`select ${COLS} from person where fame>=10 and source='wikidata' and merged_into is null and not hidden and norm(split_part(birth_place, ',', 1))=any(select norm(x) from unnest($1::text[]) x) order by fame desc limit 2000`, [[...had.values()].map(x => x.place)])
  return [...had].flatMap(([k, x]) => { const same = got.filter(r => plain(r.birth_place.split(',')[0]) === k && !d.people.some(p => p.existing === r.id)), near = same.filter(r => x.year != null && r.birth_year != null && Math.abs(r.birth_year - x.year) <= 25), best = near[0] ?? same[0]; return best ? [{ place: x.place, key: x.key, people: same.length, person: card(best) }] : [] }).slice(0, 3)
}
/** For a family that is not public. Only entries the person has confirmed are used. */
export async function findsFor(g: Graph, d: Draft, viewer: number | null, want = 3): Promise<Finds> {
  // nothing is said about the relatives of someone whose details are hidden from this visitor
  const real = d.people.filter(p => Number.isInteger(p.existing) && p.existing! > 0 && p.existing! <= g.n).slice(0, 200), found = await rows(real.map(p => p.existing!)), open = real.filter(p => { const r = found.get(p.existing!); return r && !card(r, viewer).private })
  const me = d.me && lookup(d).has(d.me) ? ways(d, d.me) : null, starts = open.map((p): Start => ({ id: p.existing!, ...(me?.get(p.key) ?? { steps: [], sexes: [sexOf(p.sex)], of: p.key }) })).sort((a, b) => Number(!!a.of) - Number(!!b.of) || a.steps.length - b.steps.length).slice(0, 8)
  const [r, l, b, n, p] = await Promise.all([starts.length ? relatives(g, starts, 12) : [], starts.length ? line(g, starts) : null, birthdays(d), names(d), places(d)])
  return { relatives: r.slice(0, want), more: Math.max(0, r.length - want), line: l, birthdays: b, names: n, places: p }
}
/** For someone in the public tree. */
export async function findsOf(g: Graph, id: number, viewer: number | null, want = 12): Promise<Finds> {
  const r = (await rows([id])).get(id); if (!r || card(r, viewer).private) return { relatives: [], more: 0, line: null, birthdays: [], names: [], places: [] }
  const s: Start[] = [{ id, steps: [], sexes: [sexOf(r.sex)] }], [l, a] = await Promise.all([relatives(g, s, want), line(g, s)])
  return { relatives: l, more: 0, line: a, birthdays: [], names: [], places: [] }
}
