/** Repairs Dutch parents who carry the dates of a namesake that died as a child. Says what it would do; with --write it does it.
 *  One entry in the history for each person, so each can be reverted on its own. Safe to repeat: a person who was repaired once, or whose repair was reverted, is passed over. */
import { pool, q } from '../../server/db.ts'
import { actor, LIVES } from '../../server/upkeep.ts'
import { impossible, namesake } from '../../server/judge.ts'
const WRITE = process.argv.includes('--write'), SIZE = 500, me = await actor('Automatic checks')
const people = await q(`select p.id,p.name,p.sex,p.birth_year,p.birth_date,p.death_year,p.death_date,p.birth_place,p.death_place from person p where p.id=any(array(select distinct a from link where status='disputed' and type='P')) and p.source='openarchives' and p.merged_into is null and not p.hidden and p.death_year-p.birth_year<14
  and not exists (select 1 from revision v where v.person_id=p.id and v.action in ('repair','edit')) order by p.id`)
const links = await q(`select l.id,l.type,l.a,l.b,l.status,c.birth_year,c.birth_date from link l join person c on c.id=l.b where l.type='P' and l.a=any($1) and c.birth_year is not null`, [people.map(p => p.id)])
const kids = new Map<number, any[]>(); for (const l of links) { if (!kids.has(l.a)) kids.set(l.a, []); kids.get(l.a)!.push(l) }
// a child who already has a father is not given a second one
const taken = new Map((await q(`select l.b, array_agg(distinct o.sex) s from link l join person o on o.id=l.a where l.type='P' and l.status<>'disputed' and l.b=any($1) group by 1`, [[...new Set(links.map(l => l.b))]])).map(r => [r.b, r.s as string[]]))
type Job = { p: any; before: any; after: any; back: any[]; summary: string }
const jobs: Job[] = []; let second = 0, still = 0
for (const p of people) {
  const l = kids.get(p.id) ?? [], bad = l.filter(x => x.status === 'disputed'), n = bad.length ? namesake(p, l.map(x => x.birth_year)) : null; if (!n) continue
  const after: any = {}, before: any = {}; for (const k of n.clear.flatMap(c => (c === 'birth' ? ['birth_date', 'birth_year'] : ['death_date', 'death_year', 'death_place']))) { after[k] = null; before[k] = p[k] }
  const fixed = { ...p, ...after }, back = bad.filter(x => { if (impossible(fixed, x)) { still++; return false } if (p.sex !== 'U' && taken.get(x.b)?.includes(p.sex)) { second++; return false } taken.set(x.b, [...(taken.get(x.b) ?? []), p.sex]); return true }).map(x => ({ id: x.id, type: x.type, a: x.a, b: x.b }))
  if (!back.length) continue
  jobs.push({ p, before: { ...before, links: back }, after, back, summary: `Removed ${n.clear.length > 1 ? 'birth and death dates that belong' : 'a death date that belongs'} to a relative with the same name, and restored ${back.length} ${back.length === 1 ? 'child' : 'children'}` })
}
console.log({ looked: people.length, repairs: jobs.length, deathOnly: jobs.filter(j => !('birth_year' in j.after)).length, restored: jobs.reduce((s, j) => s + j.back.length, 0), leftBecauseOfAnotherParent: second, stillImpossible: still })
if (WRITE) for (let i = 0; i < jobs.length; i += SIZE) {
  const part = jobs.slice(i, i + SIZE), birth = part.filter(j => 'birth_year' in j.after).map(j => j.p.id), ids = part.map(j => j.p.id), db = await pool.connect()
  try {
    await db.query('begin')
    await db.query('update person set death_date=null, death_year=null, death_place=null where id=any($1)', [ids]); await db.query('update person set birth_date=null, birth_year=null where id=any($1)', [birth]); await db.query(`update person set ${LIVES} where id=any($1)`, [ids])
    await db.query(`update link set status='probable' where id=any($1) and status='disputed'`, [part.flatMap(j => j.back.map(l => l.id))])
    await db.query(`insert into revision(person_id,contributor_id,action,summary,before,after) select x.p,$1,'repair',x.s,x.b,x.a from jsonb_to_recordset($2::jsonb) x(p int,s text,b jsonb,a jsonb) order by x.p`, [me, JSON.stringify(part.map(j => ({ p: j.p.id, s: j.summary, b: j.before, a: j.after })))]); await db.query('commit')
  } catch (e) { await db.query('rollback'); throw e } finally { db.release() }
  console.log(`${Math.min(i + SIZE, jobs.length)} of ${jobs.length}`)
}
await pool.end()
