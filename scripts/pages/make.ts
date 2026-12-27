/** Chooses and prepares the content of the pages made in advance. Reads the clean local copy of the tree, never the online database.
 *  DATABASE_URL=... DATA_DIR=.cache/web node --max-old-space-size=8192 --import tsx scripts/pages/make.ts
 *  Living people appear by name only if they are public figures (PUBLIC in kin.ts). */
import { readFileSync, writeFileSync } from 'node:fs'
import { DATA, NONE, pool, q } from '../../server/db.ts'
import { card, COLS } from '../../server/people.ts'
import type { Sex } from '../../shared/kinship.ts'
import type { Branch, HousePage, IndexPage, Kinsman, Link, ListPage, Page, PairPage, PersonPage, Route, Who } from '../../src/landing/types.ts'
import { Kin, LIVING, OPEN, PUBLIC, type Line } from './kin.ts'
type Wanted = { people: string[]; pairs: [string, string][]; houses: { founder: string; name: string; /** Women through whom the family continued. */ through?: string[]; note?: string }[]; /** Child and parent, where the record states as fact what is only alleged. */ alleged: [string, string][] }
const want = JSON.parse(readFileSync(new URL('./wanted.json', import.meta.url), 'utf8')) as Wanted, t0 = Date.now()
const g = await Kin.read(DATA + '/graph.bin')
// Everyone who can be named here, with enough about them to choose from
type Known = { id: number; ext_id: string; name: string; wiki: string | null; fame: number; description: string | null; birth_year: number | null; death_year: number | null }
const known = await q<Known>(`select id, ext_id, name, wiki_title wiki, fame, description, birth_year, death_year from person where source='wikidata' and (fame>=5 or ext_id=any($1)) and ${OPEN}`, [want.houses.map(h => h.founder)])
const byExt = new Map(known.map(k => [k.ext_id, k])), byId = new Map(known.map(k => [k.id, k]))
for (const [c, p] of want.alleged) { const r = await q<{ id: number }>('select id from person where ext_id=any($1) order by array_position($1, ext_id)', [[c, p]]); if (r.length === 2) g.alleged.set(r[0].id, r[1].id); else console.log('alleged link not found', c, p) }
/** Wikipedia's title is the name that people know: "Queen Victoria", where the record says "Victoria". */
const title = (wiki: string | null, name: string) => { const t = wiki && decodeURIComponent(wiki.replace(/^.*\/wiki\//, '').replace(/^.*\//, '')).replace(/_/g, ' ').replace(/\s*\([^)]*\)$/, ''); return t && !/^(Death|Murder|Assassination|Killing|List|Family|Marriage) of /.test(t) ? t : name }
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[øØ]/g, 'o').replace(/[łŁ]/g, 'l').replace(/[æÆ]/g, 'ae').replace(/['’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const pageOf = new Map<number, string>(), taken = new Set<string>()
// Names are filled in at the end, all at once: until then a person is only a number.
const who = (id: number) => ({ id }) as Who, sexes = new Map<number, Sex>(); for (const r of await q(`select id, sex from person where sex<>'U'`)) sexes.set(r.id, r.sex)
const sex = (id: number) => sexes.get(id) ?? 'U', est = (id: number) => (g.est[id] === NONE ? null : g.est[id]), born = (a: number, b: number) => (est(a) ?? 0) - (est(b) ?? 0) || a - b
const early = (l: Line) => [...l.top, ...l.left, ...l.right].some(x => (est(x) ?? 2000) < 800)
const route = (l: Line, a: number, b: number): Route => ({ top: l.top.map(who), left: l.left.map(who), right: l.right.map(who), words: Kin.words(l, sex(b)), back: Kin.words({ ...l, left: l.right, right: l.left }, sex(a)), early: early(l), adopted: [...l.top, ...l.left, ...l.right].some(x => (est(x) ?? 2000) < 500), unsure: g.doubts(l).map(who) })
const name = (id: number) => { const k = byId.get(id)!; return title(k.wiki, k.name) }
/** The closest relationship by blood along undisputed parents. */
const relation = (a: number, b: number) => { const l = g.sure(() => g.lines(a, b, 0, 1))[0]; return l && !g.weak(l) ? { l, words: Kin.words(l, sex(b)), steps: l.left.length + l.right.length } : null }
const CHARLES = byExt.get('Q3044')!.id
const pages: Page[] = []

// ---- family trees of people ----
const dropped: Record<string, number> = {}, drop = (why: string) => { dropped[why] = (dropped[why] ?? 0) + 1; return null }
const chosen = want.people.map(x => byExt.get(x)).filter((k): k is Known => !!k)
function person(k: Known): PersonPage | null {
  const x = k.id, parents = g.parents(x), kids = g.children(x).sort(born), mates = g.spouses(x).sort(born), sibs = [...new Set([...parents.flatMap(p => g.children(p)), ...g.of(x, 4)])].filter(s => s !== x).sort(born)
  const grand = [...new Set(kids.flatMap(c => g.children(c)))].sort(born), alive = !!g.alive[x], gens = alive ? g.down(x) : g.counting(() => g.down(x)), living = gens.flat().filter(y => g.shut[y]).length, ancestors = g.up(x).size - 1
  const close = new Set([x, ...parents, ...kids, ...mates, ...sibs])
  if (alive && g.unsure(x)) return drop('living, with uncertain parents')
  // Too little to say: a page needs a real family, not one or two names. A living person's children are often left out, so a long recorded ancestry counts instead
  if (close.size < (alive && ancestors > 100 ? 4 : 6)) return drop('fewer than five close relatives')
  if (!(parents.length && (kids.length || ancestors > 5)) && gens.length < 2) return drop('only one or two generations')
  const all = g.notable(x, 9, 30).filter(r => !close.has(r.id) && byId.has(r.id) && byId.get(r.id)!.wiki).map(r => ({ ...r, rank: r.up + r.down - g.fame[r.id] / 22 })).sort((a, b) => a.rank - b.rank)
  const kin = (l: typeof all) => { const out: Kinsman[] = []; for (const r of l) { const z = relation(x, r.id); if (z) out.push({ p: who(r.id), words: z.words }); if (out.length === 12) break } return out }, heirs = kin(all.filter(r => !r.up)), notable = kin(all.filter(r => r.up))
  const both = new Map<number | 0, number[]>(); for (const m of mates) both.set(m, []); for (const c of kids) { const others = g.parents(c).filter(p => p !== x), o = others.find(p => mates.includes(p)) ?? (others.length === 1 && !g.unsure(c) ? others[0] : 0); both.set(o, [...(both.get(o) ?? []), c]) }
  const half = (s: number) => { const ps = g.counting(() => g.parents(s)), mine = g.counting(() => g.parents(x)); return ps.length > 1 && mine.length > 1 && ps.filter(p => mine.includes(p)).length === 1 }
  const older = parents.flatMap(p => g.parents(p)), shown = [...new Set([...older, ...parents, x, ...mates.slice(0, 6), ...kids.slice(0, 16)])], on = new Set(shown), links: PersonPage['chart']['links'] = []
  for (const c of shown) { for (const p of g.parents(c)) if (on.has(p) && !(kids.includes(p) && kids.includes(c))) links.push({ type: 'P', a: String(p), b: String(c) }); for (const s of g.spouses(c)) if (s > c && on.has(s) && (c === x || s === x || (older.includes(c) && older.includes(s)) || (parents.includes(c) && parents.includes(s)))) links.push({ type: 'S', a: String(c), b: String(s) }) }
  const c = x === CHARLES ? null : relation(x, CHARLES), up = g.up(x), counts = g.counting(() => [g.parents(x), g.children(x), g.spouses(x), g.children(x).flatMap(y => g.children(y))].map(l => new Set(l).size).reduce((a, b) => a + b, 0))
  return { kind: 'person', path: '', title: `${name(x)} family tree: parents, children and descendants`, dates: [k.birth_year, k.death_year].map(y => (y ? (y < 0 ? `${-y} BC` : y) : '')).join('–'), about: '', p: who(x), full: k.name, qid: k.ext_id, wiki: k.wiki!.replace(/^.*\//, ''), parents: parents.map(who), siblings: sibs.slice(0, 24).map(s => ({ p: who(s), words: (half(s) ? 'half-' : '') + { M: 'brother', F: 'sister', U: 'sibling' }[sex(s)] })),
    marriages: [...both].map(([m, l]) => ({ spouse: m ? who(m) : null, wed: mates.includes(m), children: l.map(who) })), grandchildren: grand.slice(0, 30).map(who), chart: { people: shown.map(who), links }, generations: gens.map(l => l.length), living, omitted: alive ? 0 : counts - parents.length - kids.length - mates.length - grand.length, ancestors, unsure: g.unsure(x),
    charlemagne: c && up.has(CHARLES) ? { words: c.words, steps: c.steps } : undefined, notable, heirs, related: [] }
}
const address = (base: string, s: string, tie: string) => { let p = `${base}/${s}`; if (taken.has(p)) p += '-' + tie.toLowerCase(); taken.add(p); return p }
const people: PersonPage[] = []
for (const k of chosen) { const p = person(k); if (!p) continue; p.path = address('/family-trees', slug(name(k.id)), k.ext_id); pageOf.set(k.id, p.path); people.push(p) }
console.log(`${people.length} family trees of ${chosen.length} wanted, ${Date.now() - t0} ms`, dropped)

for (const p of people) if (people.some(o => o !== p && name(o.p.id) === name(p.p.id))) p.title = `${name(p.p.id)} (${p.dates}) family tree`

// ---- how two people were related ----
const pairs: PairPage[] = [], paired = new Set<string>(), key = (a: number, b: number) => (a < b ? a + ':' + b : b + ':' + a), thin: Record<string, number> = {}
function pair(a: number, b: number): PairPage | null {
  if (a === b || paired.has(key(a, b)) || name(a) === name(b)) return null
  // the earlier person first, so that "great-granddaughter" reads forwards in time
  if ((est(b) ?? 0) < (est(a) ?? 0) - 15) [a, b] = [b, a]
  const clear = g.sure(() => g.lines(a, b)), lines = clear.length ? clear : g.lines(a, b), routes = lines.filter(l => !g.weak(l)).map(l => route(l, a, b)), way = g.sure(() => g.path(a, b)) ?? g.path(a, b), best = routes[0] ? routes[0].left.length + routes[0].right.length : Infinity, wed = way && way.steps.length < best - 1 ? { people: way.ids.map(who), steps: way.steps as number[] } : undefined
  if (lines.length && !routes.length) { thin['line too uncertain'] = (thin['line too uncertain'] ?? 0) + 1; return null }
  if (routes.length && best > 45) { thin['too distant'] = (thin['too distant'] ?? 0) + 1; return null }
  if (!routes.length && !wed) { thin['not connected'] = (thin['not connected'] ?? 0) + 1; return null }
  if (!routes.length && wed!.steps.length > 16) { thin['too distant'] = (thin['too distant'] ?? 0) + 1; return null }
  if (Math.min(best, wed?.steps.length ?? 99) < 2) { thin['parent, child or spouse'] = (thin['parent, child or spouse'] ?? 0) + 1; return null }
  paired.add(key(a, b)); const A = name(a), B = name(b)
  const r: PairPage = { kind: 'pair', path: address('/related', `${slug(A)}-and-${slug(B)}`, String(a)), title: g.alive[a] && g.alive[b] ? `How are ${A} and ${B} related?` : g.alive[b] ? `How is ${B} related to ${A}?` : g.alive[a] ? `How is ${A} related to ${B}?` : `How were ${A} and ${B} related?`, about: routes[0] ? `${B} ${g.alive[b] ? 'is' : 'was'} ${A}’s ${routes[0].words}. The line of descent is shown generation by generation.` : `No common ancestor is recorded. ${A} and ${B} are connected by marriage through ${wed!.steps.length} steps, each shown here.`, a: who(a), b: who(b), routes, chain: wed && wed.steps.length <= 18 ? wed : undefined, related: [] }
  pairs.push(r); return r
}
for (const [x, y] of want.pairs) { const a = byExt.get(x), b = byExt.get(y); if (a && b) pair(a.id, b.id) }
console.log(`${pairs.length} pairs of ${want.pairs.length} wanted, ${Date.now() - t0} ms`, thin)

// two people can share a name
for (const p of pairs.filter(p => pairs.some(o => o !== p && o.title === p.title))) for (const x of [p.a.id, p.b.id]) if (known.some(k => k.id !== x && k.fame > 60 && name(k.id) === name(x))) p.title = p.title.replace(name(x), `${name(x)} (${[byId.get(x)!.birth_year, byId.get(x)!.death_year].filter(Boolean).join('–')})`)

// ---- lists ----
const lists: ListPage[] = [], pairLink = (a: number, b: number) => pairs.find(p => key(p.a.id, p.b.id) === key(a, b))?.path
const ids = (l: string[]) => l.map(x => byExt.get(x)?.id).filter((x): x is number => !!x), via = (l: Line) => (l.left.length && l.right.length ? l.top.map(t => t) : [])
type Listed = { a: number; b: number; l: Line; words: string; steps: number }
const among = (set: number[], max: number): Listed[] => { const out: Listed[] = []; for (let i = 0; i < set.length; i++) for (let j = i + 1; j < set.length; j++) { const [a, b] = born(set[i], set[j]) <= 0 ? [set[i], set[j]] : [set[j], set[i]], r = relation(a, b); if (r && r.steps <= max) out.push({ a, b, ...r }) } return out.sort((p, q) => p.steps - q.steps || born(p.a, q.a)) }
const VIA = new Map<object, number[]>()
const show = (l: Listed) => { const o = { a: who(l.a), b: who(l.b), words: `${{ M: 'He', F: 'She', U: 'They' }[sex(l.b)]} was `, to: pairLink(l.a, l.b) }; o.words = `${name(l.b)} ${g.alive[l.b] ? 'is' : 'was'} ${name(l.a)}’s ${l.words}`; VIA.set(o, via(l.l)); return o }
const list = (path: string, d: Omit<ListPage, 'kind' | 'path' | 'related'>) => { taken.add('/lists/' + path); lists.push({ kind: 'list', path: '/lists/' + path, related: [], ...d }) }

const PRESIDENTS = 'George Washington|John Adams|Thomas Jefferson|James Madison|James Monroe|John Quincy Adams|Andrew Jackson|Martin Van Buren|William Henry Harrison|John Tyler|James K. Polk|Zachary Taylor|Millard Fillmore|Franklin Pierce|James Buchanan|Abraham Lincoln|Andrew Johnson|Ulysses S. Grant|Rutherford B. Hayes|James A. Garfield|Chester A. Arthur|Grover Cleveland|Benjamin Harrison|William McKinley|Theodore Roosevelt|William Howard Taft|Woodrow Wilson|Warren G. Harding|Calvin Coolidge|Herbert Hoover|Franklin D. Roosevelt|Harry S. Truman|Dwight D. Eisenhower|John F. Kennedy|Lyndon B. Johnson|Richard Nixon|Gerald Ford|Jimmy Carter|Ronald Reagan|George H. W. Bush|Bill Clinton|George W. Bush|Barack Obama|Donald Trump|Joe Biden'.split('|')
/** The best-known person with a name. */
const called = (n: string) => known.filter(k => name(k.id) === n).sort((a, b) => b.fame - a.fame)[0]?.id ?? (() => { throw new Error(`${n} was not found`) })()
const presidents = PRESIDENTS.map(called)
console.log('presidents', presidents.length, presidents.map(name).join(', '))
const pp = among(presidents, 40), john = byExt.get('Q129308')?.id, descend = (top: number, set: number[]) => set.map(x => ({ x, r: relation(top, x) })).filter(o => o.r && !o.r.l.left.length)
for (const p of pp.filter(p => p.steps <= 16 && p.steps > 1).slice(0, 14)) pair(p.a, p.b)
const jd = john ? descend(john, presidents) : []
list('related-us-presidents', { title: 'US presidents who are related', about: `Which US presidents are cousins, how closely, and which descended from King John of England. Computed from recorded family links.`, intro: `Of the ${presidents.length} people who have been president of the United States, ${new Set(pp.flatMap(p => [p.a, p.b])).size} share a recorded ancestor with at least one other.`,
  sections: [{ heading: 'Closest relatives', pairs: pp.slice(0, 24).map(show) }, ...(jd.length ? [{ heading: 'Descendants of King John of England', note: `It is often said that all presidents but one descend from King John. A recorded line exists for ${jd.length} of these ${presidents.length}. For the others, none has been recorded in Human Tree.`, people: jd.map(o => ({ p: who(o.x), words: `King John’s ${o.r!.words}` })) }] : [])] })

const monarchs = ids(['Q269412', 'Q2677', 'Q40787', 'Q51056', 'Q18363', 'Q150747', 'Q150642', 'Q151494', 'Q154927', 'Q55008046', 'Q52890', 'Q156617', 'Q151667', 'Q152099', 'Q57146', 'Q211827', 'Q283255', 'Q44393', 'Q159075'])
console.log('monarchs', monarchs.map(name).join(', '))
const mp = among(monarchs, 8); for (const p of mp.filter(p => p.steps <= 6).slice(0, 24)) pair(p.a, p.b)
const MONARCH_IDS = monarchs.length
list('related-monarchs-of-1914', { title: 'How Europe’s monarchs of 1914 were related', about: 'The kings, emperors and tsars reigning when the First World War began, and exactly how they were cousins.', intro: `Many of the monarchs who reigned in Europe in 1914 were cousins. The closest relationships by blood between ${MONARCH_IDS} of them are listed here.`, sections: [{ heading: 'Closest relatives', pairs: mp.slice(0, 50).map(show) }] })

const monarch = ids(['Q43274', 'Q191045', 'Q45068', 'Q155004', 'Q165241', 'Q1004037', 'Q161319', 'Q154952', 'Q3910', 'Q57454'])
console.log('reigning', monarch.map(name).join(', '))
const now = among(monarch, 60); for (const p of now.filter(p => p.steps <= 24)) pair(p.a, p.b)
const from = (ext: string) => { const top = byExt.get(ext)!.id, l = descend(top, monarch); return l.length ? [{ heading: `Descendants of ${name(top)}`, people: l.map(o => ({ p: who(o.x), words: o.r!.words })) }] : [] }
list('related-monarchs-today', { title: 'How Europe’s reigning monarchs are related', about: 'The kings, queens, princes and grand dukes reigning in Europe today, and exactly how they are cousins.', intro: `The closest relationships by blood between ${monarch.length} monarchs reigning in Europe.`, sections: [{ heading: 'Closest relatives', pairs: now.slice(0, 45).map(show) }, ...from('Q9439'), ...from('Q151305')] })

const noble = /\b(king|queen|emperor|empress|tsar|prince|princess|duke|duchess|count|countess|earl|marquess|margrav|elector|monarch|sultan|caliph|pharaoh|ruler|pope|landgrav|consort|infant[ae]|archduke|archduchess|baron|lord|lady|royal|nobleman|noblewoman|grand duch|dynasty|regent|dauphin|khan|shah|aristocrat|viscount|viceroy|heir|son of|daughter of|wife of|husband of|mother of|father of|sister of|brother of)\b/i
const since = (x: number) => (est(x) ?? 0) >= 1200 // earlier records often give adopted children as children by birth
const wed: Listed[] = []; for (const k of known) if (k.fame >= 45 && k.wiki && since(k.id) && !g.alive[k.id]) for (const s of g.spouses(k.id)) { const o = byId.get(s); if (!o || g.alive[s] || (o.fame >= 45 && o.id < k.id)) continue; const r = relation(k.id, s); if (r && r.steps > 2 && r.steps <= 6 && r.l.left.length && r.l.right.length) wed.push({ a: k.id, b: s, ...r }) }
const top = (l: Listed[]) => l.sort((p, q) => g.fame[q.a] + g.fame[q.b] / 4 - g.fame[p.a] - g.fame[p.b] / 4), plain = (l: Listed) => !noble.test(byId.get(l.a)!.description ?? 'king')
list('famous-people-who-married-cousins', { title: 'Famous people who married their cousins', about: 'Scientists, writers, politicians and monarchs whose husband or wife was a cousin, with the exact relationship and shared ancestors.', intro: 'People whose recorded husband or wife was also a relative by blood, up to second cousin. Only people born since 1200 are included.', sections: [{ heading: 'Scientists, writers, artists and politicians', pairs: top(wed.filter(plain)).slice(0, 40).map(show) }, { heading: 'Monarchs and nobility', pairs: top(wed.filter(l => !plain(l))).slice(0, 40).map(show) }] })

// well-known people outside the ruling families who were cousins, uncles or aunts of each other
const cousins: Listed[] = []; for (const k of known) if (k.fame >= 75 && k.wiki && !g.alive[k.id] && since(k.id) && !noble.test(k.description ?? 'king')) for (const r of g.notable(k.id, 9, 75)) { const o = byId.get(r.id); if (!o?.wiki || g.alive[o.id] || o.id < k.id || !since(o.id) || noble.test(o.description ?? 'king') || r.up + r.down < 3) continue; const [a, b] = born(k.id, o.id) <= 0 ? [k.id, o.id] : [o.id, k.id], z = relation(a, b); if (z) cousins.push({ a, b, ...z }) }
cousins.sort((p, q) => p.steps - q.steps - (g.fame[p.a] + g.fame[p.b] - g.fame[q.a] - g.fame[q.b]) / 60); for (const c of cousins.slice(0, 60)) pair(c.a, c.b)
list('famous-relatives-in-history', { title: 'Famous people in history who were related', about: 'Writers, scientists, artists and leaders who were cousins, uncles, nieces or more distant relatives of each other, with the shared ancestors.', intro: 'Well-known people outside the ruling families who shared a recorded ancestor.', sections: [{ heading: 'Closest relatives', pairs: cousins.slice(0, 60).map(show) }] })

const down = g.down(CHARLES), gen = new Map<number, number>(); down.forEach((l, i) => l.forEach(x => gen.set(x, i + 1)))
const heirs = known.filter(k => gen.has(k.id) && k.wiki), some = heirs.filter(k => !noble.test(k.description ?? 'king')).sort((a, b) => b.fame - a.fame).slice(0, 110).filter(k => relation(CHARLES, k.id)).slice(0, 60)
list('famous-descendants-of-charlemagne', { title: 'Famous descendants of Charlemagne', about: 'Writers, scientists, presidents and actors with a recorded line of descent from Charlemagne, and how many generations lie between.', intro: 'People outside the ruling families who have a recorded line of descent from Charlemagne. Most people with European ancestry probably descend from him, but few can trace a line.', sections: [{ heading: 'Best known', people: some.map(k => ({ p: who(k.id), words: `${gen.get(k.id)} generations after Charlemagne` })) }] })
console.log(`lists: married ${wed.length}, cousins ${cousins.length}, heirs ${heirs.length}; ${Date.now() - t0} ms`)

// ---- houses: descent in the male line ----
const houses: HousePage[] = []
for (const h of want.houses) {
  const k = byExt.get(h.founder); if (!k) { console.log('no founder', h.name); continue }
  const also = new Set(ids(h.through ?? [])), male: number[] = [k.id], from = new Map<number, number>(); for (const x of male) if (x === k.id || sex(x) === 'M' || also.has(x)) for (const c of g.children(x)) if (!from.has(c) && c !== k.id) { from.set(c, x); male.push(c) }
  const keep = new Set([k.id]), rank = male.slice(1).filter(x => byId.has(x)).sort((a, b) => g.fame[b] - g.fame[a]); for (const x of rank) { if (keep.size >= 110) break; for (let y = x; !keep.has(y); y = from.get(y)!) keep.add(y) }
  if (keep.size < 12) { console.log('too small', h.name, keep.size); continue }
  const grow = (x: number): Branch => ({ p: who(x), spouses: g.spouses(x).slice(0, 6) as any, children: g.children(x).filter(c => keep.has(c) && from.get(c) === x).sort(born).map(grow) })
  houses.push({ kind: 'house', path: address('/family-trees', slug(h.name), 'house'), title: `${h.name} family tree`, about: `The ${h.name} family tree by generation, from ${name(k.id)} onwards, with pictures, dates and marriages.`, name: h.name, root: grow(k.id), people: male.length - 1, shown: keep.size - 1, whole: !!h.note, note: h.note ?? `Descendants of ${name(k.id)} in the male line, by generation.`, related: [] })
}
console.log(houses.map(h => `${h.name} ${h.shown}/${h.people}`).join(', '))

// ---- links between pages ----
const mine = new Map<number, PairPage[]>(); for (const p of pairs) for (const x of [p.a.id, p.b.id]) mine.set(x, [...(mine.get(x) ?? []), p])
const link = (p: PairPage, from?: number): Link => ({ to: p.path, text: `${name(p.a.id)} and ${name(p.b.id)}`, note: p.routes[0]?.words && (from === p.b.id ? p.routes[0].back : p.routes[0].words) })
const worth = (p: PairPage) => g.fame[p.a.id] + g.fame[p.b.id]
const houseOf = (x: number) => houses.filter(h => { const has = (b: Branch): boolean => b.p.id === x || b.children.some(has); return has(h.root) }).map(h => ({ to: h.path, text: `${h.name} family tree` }))
const listOf = (x: number) => lists.filter(l => l.sections.some(s => s.pairs?.some(p => p.a.id === x || p.b.id === x) || s.people?.some(p => p.p.id === x))).map(l => ({ to: l.path, text: l.title }))
for (const p of people) p.related = [...(mine.get(p.p.id) ?? []).sort((a, b) => worth(b) - worth(a)).slice(0, 14).map(x => link(x)), ...houseOf(p.p.id), ...listOf(p.p.id)]
for (const p of pairs) p.related = [...[p.a.id, p.b.id].filter(x => pageOf.has(x)).map(x => ({ to: pageOf.get(x)!, text: `${name(x)} family tree` })), ...[p.a.id, p.b.id].flatMap(x => (mine.get(x) ?? []).filter(o => o !== p).sort((a, b) => worth(b) - worth(a)).slice(0, 5)).filter((o, i, l) => l.indexOf(o) === i).map(o => link(o))]
for (const l of lists) l.related = lists.filter(o => o !== l).map(o => ({ to: o.path, text: o.title }))
for (const h of houses) h.related = houses.filter(o => o !== h).slice(0, 40).map(o => ({ to: o.path, text: `${o.name} family tree` }))
// every page can be reached from one of three indexes, grouped by century
const century = (x: number) => { const y = est(x) ?? 0; return y < 500 ? 'Antiquity' : y < 1500 ? 'Middle Ages' : `${Math.floor(y / 100) + 1}th century` }, order = (a: string, b: string) => (a === 'Antiquity' ? -1 : b === 'Antiquity' ? 1 : a === 'Middle Ages' ? -1 : b === 'Middle Ages' ? 1 : a.localeCompare(b))
const group = <T,>(l: T[], by: (t: T) => string) => { const m = new Map<string, T[]>(); for (const x of l) m.set(by(x), [...(m.get(by(x)) ?? []), x]); return [...m].sort((a, b) => order(a[0], b[0])) }
const index: IndexPage[] = [
  { kind: 'index', path: '/family-trees', title: 'Family trees', about: 'Family trees of historical figures and notable families, with parents, children, descendants and relatives.', intro: 'Family trees of historical figures and notable families.', faces: people.filter(p => g.fame[p.p.id] > 0).sort((a, b) => g.fame[b.p.id] - g.fame[a.p.id]).slice(0, 18).map(p => p.p), groups: [{ heading: 'Families and dynasties', links: houses.map(h => ({ to: h.path, text: h.name })) }, ...group(people, p => century(p.p.id)).map(([heading, l]) => ({ heading: heading === 'Antiquity' || heading === 'Middle Ages' ? heading : `Born in the ${heading}`, links: l.sort((a, b) => name(a.p.id).localeCompare(name(b.p.id))).map(p => ({ to: p.path, text: name(p.p.id) })) }))] },
  { kind: 'index', path: '/related', title: 'How historical figures were related', about: 'How well-known historical figures were related to each other, by blood or by marriage, with every step shown.', intro: 'Relationships between historical figures, by blood or by marriage, with every step shown.', faces: [], groups: [{ heading: 'By blood', links: pairs.filter(p => p.routes.length).sort((a, b) => worth(b) - worth(a)).map(p => link(p)) }, { heading: 'By marriage', links: pairs.filter(p => !p.routes.length).sort((a, b) => worth(b) - worth(a)).map(p => link(p)) }] },
  { kind: 'index', path: '/lists', title: 'Lists of relatives', about: 'Lists of related presidents, monarchs, cousins and descendants, computed from recorded family links.', intro: 'Lists computed from the family links recorded in Human Tree.', faces: [], groups: [{ heading: 'Lists', links: lists.map(l => ({ to: l.path, text: l.title })) }] },
]
pages.push(...index, ...lists, ...houses, ...people, ...pairs)

// ---- names, pictures and dates ----
const need = new Set<number>(); const visit = (x: any) => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) return x.forEach(visit); if (typeof x.id === 'number') need.add(x.id); for (const k in x) if (k === 'spouses') x[k].forEach((s: number) => need.add(s)); else visit(x[k]) }; visit(pages); for (const l of VIA.values()) l.forEach(x => need.add(x))
const named = new Map(pages.map(p => { const on = new Set<number>(), look = (x: any): void => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) return x.forEach(look); if (typeof x.id === 'number') on.add(x.id); VIA.get(x)?.forEach(i => on.add(i)); for (const k in x) if (k === 'spouses') x[k].forEach((i: number) => on.add(i)); else look(x[k]) }; look(p); return [p, on] }))
const full = new Map<number, Who>(); for (const r of await q(`select ${COLS} from person where id=any($1)`, [[...need]])) {
  if (r.hidden || r.merged_into || g.shut[r.id]) throw new Error(`Entry ${r.id} may be living and must not be shown`) // the rule that matters most, checked once more
  const c = card(r); full.set(r.id, { id: c.id, name: r.fame > 0 ? title(r.wiki_title, c.name) : c.name, sex: c.sex, born: c.born, died: c.died, est: c.est, image: c.image, description: c.description, page: pageOf.get(r.id), ...(g.alive[r.id] ? { living: true } : {}) }) }
const unknown = await q(`select id from person where id=any($1) and ${LIVING} and not ${PUBLIC}`, [[...need]]); if (unknown.length) throw new Error(`Entries ${unknown.map(r => r.id)} may be living and are not public figures`)
if (full.size !== need.size) throw new Error('Some people were not found')
const fill = (x: any): void => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) return x.forEach(fill); if (typeof x.id === 'number') Object.assign(x, full.get(x.id)); if (VIA.has(x)) { const v = VIA.get(x)!; if (v.length) x.via = v.map(i => full.get(i)!.name).join(' and ') } for (const k in x) if (k === 'spouses') x[k] = x[k].map((s: number) => full.get(s)!.name); else fill(x[k]) }; fill(pages)
for (const p of people) { const total = p.generations.reduce((a, b) => a + b, 0), l = [p.parents.length && `parents ${p.parents.map(x => x.name).join(' and ')}`, p.generations[0] && `${p.generations[0]} ${p.generations[0] === 1 ? 'child' : 'children'}`, total > (p.generations[0] ?? 0) && `${total.toLocaleString('en')} recorded descendants`, (p.notable[0] ?? p.heirs[0]) && `notable relatives such as ${(p.notable[0] ?? p.heirs[0]).p.name}`].filter(Boolean); p.about = `Family tree of ${p.p.name}: ${l.join(', ')}.` }
for (const p of pages) p.names = p.kind === 'index' ? [] : [...named.get(p)!]
writeFileSync(DATA + '/pages.json', JSON.stringify({ people: [...need], pages })); await pool.end()
console.log(`${pages.length} pages naming ${need.size} people, ${Math.round((Date.now() - t0) / 1000)} s`)
