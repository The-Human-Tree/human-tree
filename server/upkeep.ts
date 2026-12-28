/** Automatic upkeep of the public tree: checks what people add and change, joins certain duplicates, and works through the doubtful records.
 *  Every change it makes is an ordinary entry in Recent changes, with its reasons, and can be reverted by anyone. What someone reverted is never done again.
 *  It never deletes a person or a link, never touches a hidden entry, and never shows one. */
import type { PoolClient } from 'pg'
import { one, pool, q } from './db.ts'
import { candidates } from './match.ts'
import { paused } from './safety.ts'
import { impossible, inWords, judgeMatch, sameRelative, strength, type Because, type Kin, type Rec, type Verdict } from './judge.ts'
import { ask, canAsk, LIMIT, MODELS, spent, VERSION, type Kind } from './ask.ts'

const COLS = 'id,name,sex,birth_year,birth_date,death_year,death_date,birth_place,death_place,occupation,description,source,ext_id,fame,hidden,living,merged_into,component,created_by'
export type Full = Rec & { occupation: string | null; description: string | null; source: string; ext_id: string | null; fame: number; hidden: boolean; living: boolean; merged_into: number | null; component: number | null; created_by: number | null }
type Link = { id: number; type: 'P' | 'S' | 'B'; a: number; b: number; status: string }
export type Actor = 'Automatic checks' | 'AI checks'
const actors = new Map<Actor, number>()
export async function actor(n: Actor) { let i = actors.get(n); if (!i) { i = (await one(`select id from contributor where name=$1 and token like 'disabled-%'`, [n]))?.id; if (!i) throw new Error('db/upkeep.sql has not been applied'); actors.set(n, i) } return i }
/** Contributors that are programs. */
/** Held while records are joined, and while someone takes their family back, so that the two never happen at once. */
export const JOINING = 550016
export const AUTO = `(select id from contributor where token like 'disabled-%')`
const people = async (ids: number[]) => new Map((await q<Full>(`select ${COLS} from person where id=any($1)`, [ids])).map(p => [p.id, p]))
async function tx<T>(f: (db: PoolClient) => Promise<T>): Promise<T> { const db = await pool.connect(); try { await db.query('begin'); const r = await f(db); await db.query('commit'); return r } catch (e) { await db.query('rollback'); throw e } finally { db.release() } }

/** Parents, spouses and children who are not hidden. A link that is itself disputed is left out. */
export async function kin(id: number): Promise<Kin> {
  const ls = await q<Link>(`select id,type,a,b,status from link where (a=$1 or b=$1) and type<>'B' and status<>'disputed' limit 200`, [id]), m = await people(ls.map(l => (l.a === id ? l.b : l.a)))
  const pick = (f: (l: Link) => boolean) => [...new Set(ls.filter(f).map(l => (l.a === id ? l.b : l.a)))].map(i => m.get(i)!).filter(p => p && !p.hidden)
  return { parents: pick(l => l.type === 'P' && l.b === id), spouses: pick(l => l.type === 'S'), children: pick(l => l.type === 'P' && l.a === id) }
}
const note = (kind: Kind, target: number, by: string, v: Verdict, revision: number | null = null) => q(`insert into finding(kind,target,by,verdict,certain,because,revision_id) values($1,$2,$3,$4,$5,$6,$7) on conflict(kind,target) do update set by=excluded.by, verdict=excluded.verdict, certain=excluded.certain, because=excluded.because, revision_id=coalesce(excluded.revision_id,finding.revision_id), at=now()`, [kind, target, by, v.verdict, v.certain, JSON.stringify(v.because), revision])
const why = (b: Because[]) => (b.length ? `: ${inWords(b)}` : '')

// ---------- the few things upkeep can do ----------
/** Joins two records. The same steps, and the same entry in the history, as when a person presses Merge. */
export async function merge(keep: Full, drop: Full, match: number, by: Actor, because: Because[]): Promise<number | null> {
  const me = await actor(by)
  return tx(async db => {
    await db.query('select pg_advisory_xact_lock($1)', [JOINING])
    const now = (await db.query('select id from person where id=any($1) and merged_into is null and not hidden order by id for update', [[keep.id, drop.id]])).rows; if (now.length < 2) return null
    if (!(await db.query(`update match set status='accepted', decided_by=$2, decided_at=now() where id=$1 and status='open' returning id`, [match, me])).rowCount) return null
    const moved: any[] = []
    for (const l of (await db.query(`select id,type,a,b from link where (a=$1 or b=$1) and status<>'disputed'`, [drop.id])).rows) { const na = l.a === drop.id ? keep.id : l.a, nb = l.b === drop.id ? keep.id : l.b; if (na === nb) continue; await db.query('update link set a=$1,b=$2 where id=$3', [na, nb, l.id]); moved.push({ ...l, na, nb }) }
    await db.query('update person set merged_into=$1 where id=$2', [keep.id, drop.id])
    return Number((await db.query(`insert into revision(person_id,contributor_id,action,summary,before) values($1,$2,'merge',$3,$4) returning id`, [keep.id, me, `Merged two records of ${keep.name}${why(because)}`, { moved, drop: drop.id, match }])).rows[0].id)
  })
}
/** Leaves an impossible parent out of the tree until someone has looked at it. */
async function doubt(l: Link, reason: string, child: Full) {
  const me = await actor('Automatic checks')
  return tx(async db => {
    if (!(await db.query(`update link set status='disputed', reason=$2 where id=$1 and status<>'disputed'`, [l.id, reason])).rowCount) return null
    return Number((await db.query(`insert into revision(person_id,contributor_id,action,summary,before) values($1,$2,'doubt',$3,$4) returning id`, [child.id, me, `Set aside a parent of ${child.name}. ${reason}`, { link: { id: l.id, type: l.type, a: l.a, b: l.b, status: l.status } }])).rows[0].id)
  })
}
const DATE = { birth: { birth_date: null, birth_year: null }, death: { death_date: null, death_year: null, death_place: null } } as const
export const LIVES = `living = death_year is null and coalesce(birth_year,est_year,2100) > extract(year from now()) - 110, hidden = death_year is null and coalesce(birth_year,est_year,2100) > extract(year from now()) - 110 and not (wiki_title is not null and fame>=3) or withheld`
/** Takes away a date that belongs to someone else, and puts back the links that it made impossible. */
export async function repair(p: Full, clear: ('birth' | 'death')[], links: Link[], by: Actor, because: Because[]): Promise<number | null> {
  const me = await actor(by)
  return tx(async db => {
    const now = (await db.query(`select ${COLS} from person where id=$1 and merged_into is null and not hidden for update`, [p.id])).rows[0]; if (!now) return null
    const after = Object.assign({}, ...clear.map(c => DATE[c])), before = Object.fromEntries(Object.keys(after).map(k => [k, now[k]])), keys = Object.keys(after)
    await db.query(`update person set ${keys.map(k => `${k}=null`).join(',')} where id=$1`, [p.id]); await db.query(`update person set ${LIVES} where id=$1`, [p.id])
    const back = (await db.query(`update link set status=case when source='wikidata' then 'recorded' when source='community' then 'recorded' else 'probable' end where id=any($1) and status='disputed' returning id,type,a,b`, [links.map(l => l.id)])).rows
    const what = clear.length > 1 ? 'birth and death dates that belong' : `${clear[0]} date that belongs`
    return Number((await db.query(`insert into revision(person_id,contributor_id,action,summary,before,after) values($1,$2,'repair',$3,$4,$5) returning id`, [p.id, me, `Removed ${clear.length > 1 ? '' : 'a '}${what} to someone else${back.length ? `, and restored ${back.length} ${back.length === 1 ? 'relative' : 'relatives'}` : ''}${why(because)}`, { ...before, links: back }, after])).rows[0].id)
  })
}
/** Undoes, or makes again, a change of the two kinds above. Called when someone reverts it. */
export async function flip(v: any, undo: boolean) {
  if (v.action === 'doubt') { const l = v.before.link; await q('update link set status=$2 where id=$1', [l.id, undo ? l.status : 'disputed']); return }
  const { links, ...was } = v.before, now = await one(`select ${COLS} from person where id=$1`, [v.person_id]), from = undo ? was : v.after, seen = undo ? v.after : was
  const keys = Object.keys(from).filter(k => String(now?.[k] ?? '') === String(seen[k] ?? '')) // a later correction is kept
  if (keys.length) await q(`update person set ${keys.map((k, i) => `${k}=$${i + 2}`).join(',')} where id=$1`, [v.person_id, ...keys.map(k => from[k])])
  await q(`update person set ${LIVES} where id=$1`, [v.person_id])
  await q(undo ? `update link set status='disputed' where id=any($1)` : `update link set status=case when source in ('wikidata','community') then 'recorded' else 'probable' end where id=any($1) and status='disputed'`, [links.map((l: Link) => l.id)])
}

// ---------- when it may act ----------
export type Exam = Partial<Record<Kind, { model: string; version: number; asked: number; acted: number; wrong: number; at: string }>>
const meta = async <T>(key: string) => (await one<{ value: T }>('select value from meta where key=$1', [key]))?.value
export const setMeta = (key: string, v: unknown) => q('insert into meta(key,value) values($1,$2) on conflict(key) do update set value=excluded.value', [key, JSON.stringify(v)])
export const on = async () => (await meta<boolean>('upkeep')) !== false && !(await paused())
/** The AI may change the tree only if this very model, with this very wording, was wrong in at most 1 of 100 cases with known answers, on at least 100 of them. */
export const passed = (e: Exam | undefined, k: Kind) => { const x = e?.[k]; return !!x && x.model === MODELS[k] && x.version === VERSION && x.acted >= 100 && x.wrong / x.acted <= 0.01 }
export async function status() { const exam = await meta<Exam>('upkeep_exam'); return { on: (await meta<boolean>('upkeep')) !== false, ready: canAsk(), limit: LIMIT, spent: await spent(), may: { match: passed(exam, 'match'), link: passed(exam, 'link'), edit: passed(exam, 'edit') }, last: await meta<any>('upkeep_last') } }
/** Whether a person has already undone this. Their word is final. */
const undone = async (pair: [number, number]) => (await q(`select 1 from revision v where action='merge' and reverted and ((person_id=$1 and (before->>'drop')::int=$2) or (person_id=$2 and (before->>'drop')::int=$1)) limit 1`, pair)).length > 0
/** More than a thousand people: a wrong merge would mislead everyone in both families. */
const large = async (p: Full) => p.component != null && p.component > 0 && (await q('select 1 from person where component=$1 limit 1001', [p.component])).length > 1000

/** What the AI is told about a person. Never anyone who may be living and is hidden, and nothing about who added them. */
const brief = (p: Full, k?: Kin) => ({ name: p.name, sex: p.sex, born: p.birth_date, birthplace: p.birth_place, died: p.death_date, deathplace: p.death_place, occupation: p.occupation, known_as: p.description, ...(k ? Object.fromEntries((['parents', 'spouses', 'children'] as const).map(r => [r, k[r].slice(0, 12).map(x => ({ name: x.name, born: x.birth_date, died: x.death_date }))])) : {}) })

export const matchFacts = async (a: Full, b: Full) => { const [ka, kb] = await Promise.all([kin(a.id), kin(b.id)]); return { ka, kb, facts: { first: brief(a, ka), second: brief(b, kb) } } }
/** Decides one possible duplicate: by the rules if they settle it, otherwise by the AI, otherwise by people. */
export async function settleMatch(id: number, ai = true): Promise<number | null> {
  const m = await one(`select id,a,b from match where id=$1 and status='open'`, [id]); if (!m) return null
  const top = async (x: number) => { for (let i = 0; i < 9; i++) { const p = (await people([x])).get(x); if (!p?.merged_into) return p; x = p.merged_into } }
  let a = await top(m.a), b = await top(m.b); if (!a || !b || a.id === b.id || a.hidden || b.hidden) return null
  // the better known record is kept, then the one that was there first
  if (b.fame > a.fame) [a, b] = [b, a]
  const { ka, kb, facts } = await matchFacts(a, b); let v = judgeMatch(a, b, ka, kb), by = 'rules'
  if (await undone([a.id, b.id])) return null
  const big = a.component !== b.component && (await large(a)) && (await large(b)), enough = (x: Verdict) => x.verdict === 'same' && x.certain && (!big || strength(x) > 1)
  const clash = v.because.some(x => ['other_sex', 'other_birth', 'other_death'].includes(x))
  if (!enough(v) && !(v.verdict === 'different' && v.certain) && ai && canAsk()) { const x = await ask('match', facts); if (x) { v = x.verdict === 'same' && clash ? { ...x, certain: false } : x; by = MODELS.match } }
  const may = by === 'rules' || passed(await meta<Exam>('upkeep_exam'), 'match'); let rev: number | null = null
  if (may && (by === 'rules' ? enough(v) : v.verdict === 'same' && v.certain && !big)) { rev = await merge(a, b, m.id, by === 'rules' ? 'Automatic checks' : 'AI checks', v.because); if (rev) await follow(a.id, b.id) }
  else if (may && v.verdict === 'different' && v.certain) rev = Number((await q(`with x as (update match set status='rejected', decided_by=$2, decided_at=now() where id=$1 and status='open' returning id) insert into revision(person_id,contributor_id,action,summary,before) select $3,$2,'reject',$4,$5 from x returning id`, [m.id, await actor(by === 'rules' ? 'Automatic checks' : 'AI checks'), a.id, `Marked two records of ${a.name} as different people${why(v.because)}`, { match: m.id }]))[0]?.id) || null
  await note('match', m.id, by, v, rev); return rev
}
/** After a merge a person may have two fathers with one name, who are then one father too. */
async function follow(id: number, _gone: number, depth = 0): Promise<void> {
  if (depth > 6) return; const k = await kin(id)
  for (const r of ['parents', 'spouses', 'children'] as const) for (let i = 0; i < k[r].length; i++) for (let j = i + 1; j < k[r].length; j++) {
    const m = await people([k[r][i].id, k[r][j].id]); let a = m.get(k[r][i].id)!, b = m.get(k[r][j].id)!; if (a.merged_into || b.merged_into || a.source === b.source || !sameRelative(r, a, b) || (await undone([a.id, b.id]))) continue
    if (b.fame > a.fame || (b.source === 'wikidata' && a.source !== 'wikidata')) [a, b] = [b, a]
    const x = await one(`insert into match(a,b,score) values($1,$2,1) on conflict(a,b) do update set score=match.score returning id,status`, [a.id, b.id]); if (x!.status !== 'open') continue
    const because: Because[] = ['same_name', 'merged_child'], rev = await merge(a, b, x!.id, 'Automatic checks', because); if (rev) { await note('match', x!.id, 'rules', { verdict: 'same', certain: true, because }, rev); await follow(a.id, b.id, depth + 1) }
  }
}

export const linkFacts = async (parent: Full, child: Full, reason: string) => {
  const kids = await q<Full>(`select ${COLS} from person where id in (select b from link where a=$1 and type='P') and id<>$2 and not hidden limit 12`, [parent.id, child.id]), pk = await kin(parent.id), ck = await kin(child.id)
  return { problem: reason, parent: brief(parent, { ...pk, children: [] }), other_children_of_the_parent: kids.map(x => ({ name: x.name, born: x.birth_date, died: x.death_date })), child: brief(child, { ...ck, children: [] }) }
}
/** Asks the AI about one impossible parent. Whatever it says, the link stays out unless a single date is to blame. */
export async function settleLink(id: number): Promise<boolean> {
  const l = await one(`select id,type,a,b,status,reason from link where id=$1 and status='disputed'`, [id]); if (!l) return true
  const m = await people([l.a, l.b]), p = m.get(l.a)!, c = m.get(l.b)!; if (p.hidden || c.hidden) return true
  const v = await ask('link', await linkFacts(p, c, l.reason ?? '')); if (!v) return false; let rev: number | null = null
  const wrong = (['parent_birth', 'parent_death', 'child_birth'] as const).filter(x => v.because.includes(x))
  if (v.verdict === 'dates' && v.certain && wrong.length === 1 && passed(await meta<Exam>('upkeep_exam'), 'link') && !(await q(`select 1 from revision where action='repair' and reverted and person_id=any($1) limit 1`, [[p.id, c.id]])).length) {
    const who = wrong[0] === 'child_birth' ? c : p, what = wrong[0] === 'parent_death' ? 'death' as const : 'birth' as const, fixed = { ...who, ...DATE[what] } as Full
    // a well-known date is not removed on the AI's word, and the rest of the dates must then make sense
    if (who.fame < 3 && !impossible(who === p ? fixed : p, who === c ? fixed : c)) rev = await repair(who, [what], [l], 'AI checks', wrong)
  }
  await note('link', l.id, MODELS.link, v, rev); return true
}

// ---------- what people send in ----------
const FIELDS: Record<string, string> = { name: 'name', sex: 'sex', birth_date: 'birth date', death_date: 'death date', birth_place: 'birthplace', death_place: 'place of death', occupation: 'occupation', description: 'description' }
/** Looks at one change made by a person, just after it was saved. Returns how many changes were made because of it. */
export async function look(id: number): Promise<number> {
  const v = await one(`select v.* from revision v join contributor c on c.id=v.contributor_id where v.id=$1 and not v.reverted and c.token not like 'disabled-%' and c.role<>'admin'`, [id]); let n = 0
  if (!v || !['add', 'edit'].includes(v.action)) return 0
  const ids: number[] = v.action === 'edit' ? [v.person_id] : v.after.people ?? [], links: number[] = v.after?.links ?? []
  // dates that cannot be true
  const ls = await q<Link>(v.action === 'edit' ? `select id,type,a,b,status from link where (a=any($1) or b=any($1)) and type='P' and status<>'disputed'` : `select id,type,a,b,status from link where id=any($1) and type='P' and status<>'disputed'`, [v.action === 'edit' ? ids : links])
  const m = await people([...new Set([...ls.flatMap(l => [l.a, l.b]), ...ids])]), bad = ls.map(l => ({ l, reason: impossible(m.get(l.a)!, m.get(l.b)!) })).filter(x => x.reason && !m.get(x.l.a)!.hidden && !m.get(x.l.b)!.hidden)
  if (v.action === 'edit') {
    const p = m.get(v.person_id); if (!p || p.hidden) return 0
    // someone who makes a change again after it was undone has answered the check, and people decide from there
    const again = (await q(`select 1 from revision where action='revert' and person_id=$1 and contributor_id in ${AUTO} limit 1`, [p.id])).length > 0
    if (!again && bad.length && (v.after.birth_date !== undefined || v.after.death_date !== undefined) && (v.before.birth_date || v.before.death_date)) { await revertEdit(v, 'Automatic checks', ['impossible']); await note('edit', v.id, 'rules', { verdict: 'undo', certain: true, because: ['impossible'] }); return 1 }
    if (canAsk() && !p.hidden && Object.values(v.before).some(x => x != null && x !== 'U')) {
      const x = await ask('edit', { entry: brief(p, await kin(p.id)), changes: Object.keys(v.after).map(k => ({ field: FIELDS[k] ?? k, before: v.before[k], after: v.after[k] })), explanation: String(v.summary).split(': ').slice(1).join(': ') || null })
      if (x) { const go = !again && x.verdict === 'undo' && x.certain && passed(await meta<Exam>('upkeep_exam'), 'edit'); await note('edit', v.id, MODELS.edit, x); if (go) { await revertEdit(v, 'AI checks', x.because); return 1 } }
    }
  }
  for (const { l, reason } of bad) if (await doubt(l, reason!, m.get(l.b)!)) n++
  // records that may already be in the tree
  const fresh = ids.map(i => m.get(i)!).filter(p => p && !p.hidden && !p.living && !p.merged_into && p.birth_year != null).slice(0, 400)
  for (const p of fresh) for (const c of await candidates({ name: p.name, sex: p.sex, birthYear: p.birth_year, birthDate: p.birth_date, deathYear: p.death_year, birthPlace: p.birth_place }, null, 4)) {
    if (c.person.id === p.id || c.score < 0.72 || ids.includes(c.person.id)) continue
    const x = await tx(async db => { await db.query('select pg_advisory_xact_lock($1)', [JOINING]); return (await db.query(`insert into match(a,b,score,evidence) select $1::int,$2::int,$3,'{}' where not exists (select 1 from match where a=$2 and b=$1) and (select count(*) from person where id in ($1,$2))=2 on conflict(a,b) do nothing returning id`, [c.person.id, p.id, c.score])).rows[0] }); if (x && await settleMatch(x.id)) { n++; break }
  }
  return n
}
async function revertEdit(v: any, by: Actor, because: Because[]) {
  const me = await actor(by), now = await one(`select ${COLS} from person where id=$1`, [v.person_id]), back = Object.keys(v.before).filter(k => String(now?.[k] ?? '') === String(v.after[k] ?? '')); if (!back.length) return
  const s: Record<string, any> = Object.fromEntries(back.map(k => [k, v.before[k]])), year = (d: string | null) => { const x = d?.match(/-?\d{1,4}/); return x ? Number(x[0]) : null }
  if ('birth_date' in s) { s.birth_year = year(s.birth_date); if (s.birth_year != null) s.est_year = s.birth_year } if ('death_date' in s) s.death_year = year(s.death_date); const k = Object.keys(s)
  await tx(async db => {
    if (!(await db.query('update revision set reverted=true where id=$1 and not reverted', [v.id])).rowCount) return
    await db.query(`update person set ${k.map((x, i) => `${x}=$${i + 2}`).join(',')} where id=$1`, [v.person_id, ...k.map(x => s[x])]); await db.query(`update person set ${LIVES} where id=$1`, [v.person_id])
    await db.query(`insert into revision(person_id,contributor_id,action,summary,before) values($1,$2,'revert',$3,$4)`, [v.person_id, me, `Reverted: ${v.summary}. Reason${why(because)}`, { people: [v.person_id], pairs: [], of: Number(v.id) }])
  })
}

// ---------- the daily round ----------
/** Takes what is waiting, most important first, until the time is up. Safe to start at any time: it runs at most once in 20 hours, however often it is asked. */
export async function round(ms: number, wikidata?: (until: number) => Promise<any>, force = false) {
  if (!(await on())) return { off: true }
  const go = await q(`insert into meta(key,value) values('upkeep_started', to_jsonb(extract(epoch from now()))) on conflict(key) do update set value=excluded.value where $1 or (meta.value#>>'{}')::float8 < extract(epoch from now()) - 72000 returning 1`, [force]); if (!go.length) return { recent: true }
  const end = Date.now() + ms, r = { looked: 0, merged: 0, links: 0, changed: 0, wikidata: null as any }
  // changes that were missed when they were made
  const from = Number(await meta<number>('upkeep_seen') ?? 0), fresh = await q(`select id from revision v where id>$1 and action in ('add','edit') and not reverted and contributor_id not in ${AUTO} and created_at < now()-interval '10 minutes' and not exists (select 1 from finding where kind='edit' and target=v.id) order by id limit 500`, [from])
  let seen = from; for (const v of fresh) { if (Date.now() > end - ms * 0.6) break; try { r.changed += await look(Number(v.id)) } catch (e) { console.error('not checked:', v.id, (e as Error).message) } r.looked++; seen = Number(v.id) } if (seen > from) await setMeta('upkeep_seen', seen)
  for (const m of await q(`select m.id from match m left join finding f on f.kind='match' and f.target=m.id where m.status='open' and (f.id is null or (f.by='rules' and $1)) order by m.score desc, m.id limit 300`, [canAsk()])) { if (Date.now() > end - ms * 0.45) break; try { if (await settleMatch(m.id)) r.merged++ } catch (e) { console.error('not settled:', m.id, (e as Error).message) } }
  if (canAsk()) { const l = await q(`select l.id from link l join person p on p.id=l.a join person c on c.id=l.b left join finding f on f.kind='link' and f.target=l.id where l.status='disputed' and f.id is null and not p.hidden and not c.hidden limit 400`); let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (i < l.length && Date.now() < end - ms * 0.3) { if (!(await settleLink(l[i++].id))) { i = l.length; break } r.links++ } })) }
  if (wikidata) try { r.wikidata = await wikidata(end) } catch (e) { console.error('wikidata:', (e as Error).message) }
  await setMeta('upkeep_last', { at: new Date().toISOString(), ...r }); return r
}
