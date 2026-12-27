/** Keeps entries that came from Wikidata up to date with it. People's own edits always win: a detail that anyone has changed here is left alone, and so is everything about a hidden person. */
import { one, pool, q } from './db.ts'
import { actor, LIVES, merge, setMeta, type Full } from './upkeep.ts'
import { impossible } from './judge.ts'
const API = 'https://www.wikidata.org/w/api.php', AGENT = 'HumanTreeUpkeep/1.0 (https://thehumantree.org)'
/** Wikidata is itself corrected by many people. A page that has rested this long has usually had any vandalism removed. */
const REST = 7 * 86_400_000
type Date1 = { text: string; year: number; precision: number }
export type Item = { id: string; from: string; modified: string; birth: Date1[]; death: Date1[]; parents: string[]; children: string[]; spouses: string[] }
/** Wikidata's date, written the way this tree writes them: 1809-02-12, 1809-02, 1809 or "about 1800". Null when it is vaguer than a century. */
export function dateOf(v: any): Date1 | null {
  const m = String(v?.time ?? '').match(/^([+-])(\d+)-(\d\d)-(\d\d)T/), p = v?.precision; if (!m || !(p >= 7)) return null
  const n = Number(m[2]), year = m[1] === '-' ? -n : n; if (!n || n > 9999) return null; const s = `${year < 0 ? '-' : ''}${String(n).padStart(4, '0')}`
  return { year, precision: p, text: p >= 11 ? `${s}-${m[3]}-${m[4]}` : p === 10 ? `${s}-${m[3]}` : p === 9 ? String(year) : `about ${year}` }
}
/** The statements Wikidata itself would show: preferred ones, or the ordinary ones if there are none. */
const best = (l: any[] | undefined) => { const ok = (l ?? []).filter(x => x.rank !== 'deprecated' && x.mainsnak?.snaktype === 'value'), top = ok.filter(x => x.rank === 'preferred'); return (top.length ? top : ok).map(x => x.mainsnak.datavalue.value) }
export function itemOf(e: any, from: string): Item {
  const c = e.claims ?? {}, ids = (p: string) => best(c[p]).map(v => v.id).filter(Boolean), dates = (p: string) => best(c[p]).map(dateOf).filter((x): x is Date1 => !!x).sort((a, b) => b.precision - a.precision || a.text.localeCompare(b.text))
  return { id: e.id, from, modified: e.modified, birth: dates('P569'), death: dates('P570'), parents: [...ids('P22'), ...ids('P25')], children: ids('P40'), spouses: ids('P26') }
}
/** The entries among these that were changed since, in full. First only the dates of the last changes are asked for, which is much lighter. */
async function fetchItems(all: string[], since: string): Promise<Item[]> {
  const info = await entities(all, 'info'), ids = all.filter(id => { const e = info.find(x => x.from === id)?.e; return e && (e.id !== id || e.modified >= since) }); if (!ids.length) return []
  return (await entities(ids, 'info%7Cclaims')).map(x => itemOf(x.e, x.from))
}
async function entities(ids: string[], props: string): Promise<{ e: any; from: string }[]> {
  const r = await fetch(`${API}?action=wbgetentities&format=json&formatversion=2&redirects=yes&props=${props}&ids=${ids.join('%7C')}`, { headers: { 'user-agent': AGENT, 'accept-encoding': 'gzip' }, signal: AbortSignal.timeout(30_000) })
  if (!r.ok) throw new Error(`Wikidata answered ${r.status}`); const j: any = await r.json(); if (j.error) throw new Error(`Wikidata: ${j.error.code}`)
  const moved = new Map<string, string>(); for (const e of Object.values<any>(j.entities ?? {})) if (e.redirects) moved.set(e.redirects.from, e.redirects.to)
  return ids.flatMap(id => { const e = j.entities?.[id] ?? Object.values<any>(j.entities).find(x => x.id === moved.get(id) || x.redirects?.from === id); return e && !('missing' in e) && e.type === 'item' ? [{ e, from: id }] : [] })
}
/** What should change in a date. Only when Wikidata agrees with itself, and either nothing is recorded here, or the same date is known more precisely, or the recorded one is no longer there at all. */
export function better(now: string | null, theirs: Date1[]): Date1 | null {
  if (!theirs.length || theirs.some(d => d.text === now)) return null; const d = theirs[0]
  if (d.year < 1 || now?.replace('about ', '').startsWith('-')) return null // years before Christ are counted in two ways, one apart
  if (new Set(theirs.map(x => x.year)).size > 1) return null
  if (now == null) return d
  const weight = (s: string) => (s.startsWith('about') ? 0 : /^-?\d+$/.test(s) ? 1 : s.replace(/^-/, '').split('-').length)
  return weight(d.text) >= weight(now) ? d : null
}
/** Has a person changed this detail, or undone the change upkeep made to it? */
const touched = async (id: number, col: string) => !!(await one(`select 1 x from revision v left join contributor c on c.id=v.contributor_id where v.person_id=$1 and v.action in ('edit','repair') and (v.before ? $2) and (v.reverted or coalesce(c.token,'') not like 'disabled-%') limit 1`, [id, col]))
export async function sync(p: Full, w: Item, known: Map<string, Full>): Promise<number> {
  let n = 0; const me = await actor('Automatic checks')
  if (w.id !== p.ext_id) { // Wikidata's editors joined two items
    const to = (await one<Full>(`select * from person where ext_id=$1 and merged_into is null`, [w.id])); if (!to || to.hidden || p.hidden || to.id === p.id) return 0
    if (await one(`select 1 x from revision where action='merge' and reverted and ((person_id=$1 and (before->>'drop')::int=$2) or (person_id=$2 and (before->>'drop')::int=$1))`, [to.id, p.id])) return 0
    const m = await one(`insert into match(a,b,score) values($1,$2,1) on conflict(a,b) do update set score=match.score returning id,status`, [to.id, p.id]); return m!.status === 'open' && (await merge(to, p, m!.id, 'Automatic checks', ['merged_child'])) ? 1 : 0
  }
  if (Date.now() - Date.parse(w.modified) < REST) return 0
  const set: Record<string, any> = {}, was: Record<string, any> = {}
  for (const [k, col] of [['birth', 'birth_date'], ['death', 'death_date']] as const) { const d = better(p[col], w[k]); if (d && !(await touched(p.id, col))) { was[col] = p[col]; set[col] = d.text; set[`${k}_year`] = d.year } }
  const next = { ...p, ...set } as Full
  if (Object.keys(set).length && !(next.birth_year != null && next.death_year != null && (next.death_year < next.birth_year || next.death_year - next.birth_year > 115))) {
    const ls = await q(`select a,b from link where type='P' and status<>'disputed' and (a=$1 or b=$1)`, [p.id]), kin = new Map((await q<Full>('select * from person where id=any($1)', [ls.flatMap(l => [l.a, l.b])])).map(x => [x.id, x]))
    // a new date is not taken over if it would make a parent or child impossible
    if (!ls.some(l => { const a = l.a === p.id ? next : kin.get(l.a)!, b = l.b === p.id ? next : kin.get(l.b)!, before = impossible(l.a === p.id ? p : a, l.b === p.id ? p : b); return !before && impossible(a, b) })) {
      if (set.birth_year != null) set.est_year = set.birth_year; const k = Object.keys(set), cols = Object.keys(was), db = await pool.connect()
      try {
        await db.query('begin'); const ok = await db.query(`update person set ${k.map((x, i) => `${x}=$${i + 2}`).join(',')} where id=$1 and not hidden`, [p.id, ...k.map(x => set[x])])
        if (ok.rowCount) { await db.query(`update person set ${LIVES} where id=$1`, [p.id]); await db.query(`insert into revision(person_id,contributor_id,action,summary,before,after) values($1,$2,'edit',$3,$4,$5)`, [p.id, me, `Changed ${cols.map(c => c.replace('_', ' ')).join(', ')}: updated from Wikidata, ${w.id}`, was, Object.fromEntries(cols.map(c => [c, set[c]]))]); n++ } await db.query('commit')
      } catch (e) { await db.query('rollback'); throw e } finally { db.release() }
    }
  }
  // relatives who are both in the tree already
  const want = [...w.parents.map(x => ['P', x, p.ext_id!]), ...w.children.map(x => ['P', p.ext_id!, x]), ...w.spouses.map(x => ['S', p.ext_id!, x])] as ['P' | 'S', string, string][]
  for (const [type, x, y] of want) {
    let a = x === p.ext_id ? next : known.get(x), b = y === p.ext_id ? next : known.get(y); if (!a || !b || a.hidden || b.hidden || a.merged_into || b.merged_into || a.id === b.id) continue; if (type === 'S' && a.id > b.id) [a, b] = [b, a]
    if (type === 'P' && (impossible(a, b) || (await one(`select 1 x from link where type='P' and a=$2 and b=$1`, [a.id, b.id])))) continue
    // nothing that is there already in any form, or that anyone has removed
    if (await one(`select 1 x from link where type=$1 and ((a=$2 and b=$3) or (type='S' and a=$3 and b=$2)) union all select 1 from revision where person_id=any($4) and reverted and after->'pairs' @> $5::jsonb union all select 1 from revision where action='flag' and person_id=$3 and (before->'link'->>'a')::int=$2 limit 1`, [type, a.id, b.id, [a.id, b.id], JSON.stringify([[type, a.id, b.id]])])) continue
    if (type === 'P' && (await one(`select 1 x from link l join person o on o.id=l.a where l.type='P' and l.b=$1 and l.status<>'disputed' and o.sex=$2 and $2<>'U'`, [b.id, a.sex]))) continue // there is a father or mother already
    const l = await one(`insert into link(type,a,b,source,created_by) values($1,$2,$3,'wikidata',$4) returning id`, [type, a.id, b.id, me])
    await q(`insert into revision(person_id,contributor_id,action,summary,after) values($1,$2,'add',$3,$4)`, [b.id, me, type === 'P' ? `Linked ${a.name} as a parent of ${b.name}: recorded on Wikidata, ${w.id}` : `Linked ${a.name} and ${b.name} as married: recorded on Wikidata, ${w.id}`, JSON.stringify({ people: [], links: [l!.id], pairs: [[type, a.id, b.id]] })]); n++
  }
  return n
}
/** How far a round has come, when it began, and the time since which changes count. */
type Place = { fame: number; id: number; since: string; began: string }
/** When the people in this tree were first taken from Wikidata. */
const LOADED = '2026-12-19T00:00:00Z', before = (t: string, days: number) => new Date(Date.parse(t) - days * 86_400_000).toISOString()
/** Goes round everyone who came from Wikidata, best known first, a few thousand a day, and starts again at the end. */
export async function refresh(until: number, fetcher = fetchItems) {
  let at = (await one(`select value from meta where key='upkeep_wikidata'`))?.value as Place | undefined, seen = 0, changed = 0, failed = 0
  while (Date.now() < until - 20_000) {
    const l: Full[] = await q(`select * from person where fame>=5 and source='wikidata' and merged_into is null and not hidden and ext_id like 'Q%' ${at?.id ? 'and (fame<$1 or (fame=$1 and id>$2))' : ''} order by fame desc, id limit 50`, at?.id ? [at.fame, at.id] : [])
    if (!l.length) { await setMeta('upkeep_wikidata', { since: before(at?.began ?? new Date().toISOString(), 8) }); break }
    const since = at?.since ?? LOADED, began = at?.began ?? new Date().toISOString()
    let items: Item[]; try { items = await fetcher(l.map(p => p.ext_id!), since); failed = 0 } catch (e) { if (++failed > 4) throw e; await new Promise(r => setTimeout(r, 4000 * failed)); continue } // one request at a time, and slower when Wikidata is busy
    const ext = [...new Set(items.flatMap(i => [...i.parents, ...i.children, ...i.spouses]))], known = new Map((await q<Full>('select * from person where ext_id=any($1)', [ext])).map(p => [p.ext_id!, p])), byQ = new Map(l.map(p => [p.ext_id!, p]))
    for (const w of items) changed += await sync(byQ.get(w.from)!, w, known)
    seen += l.length; at = { fame: l.at(-1)!.fame, id: l.at(-1)!.id, since, began }; await setMeta('upkeep_wikidata', at)
  }
  return { seen, changed }
}
