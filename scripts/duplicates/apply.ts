/** Makes the merges that plan.py found, all at once or not at all. Each is an entry in the history like any other merge, so each can be reverted on its own.
 *  Stops without changing anything if a person or link has changed since the plan was made.
 *  Run: node --env-file=.env.online --import tsx scripts/duplicates/apply.ts <folder> */
import { readFileSync } from 'node:fs'
import { pool } from '../../server/db.ts'
import { actor, JOINING, LIVES } from '../../server/upkeep.ts'
import { inWords } from '../../server/judge.ts'
const dir = process.argv[2], t0 = Date.now(), say = (...x: unknown[]) => console.log(Math.round((Date.now() - t0) / 1000), 's', ...x)
const merges = readFileSync(`${dir}/merges.jsonl`, 'utf8').trim().split('\n').map((l, n) => { const m = JSON.parse(l); return { n, ...m, summary: `Merged two records of ${m.name}: ${inWords(m.because)}` } }), families = Object.entries(JSON.parse(readFileSync(`${dir}/families.json`, 'utf8'))).map(([k, v]) => ({ k: Number(k), v }))
const start = new Map<number, any>(), end = new Map<number, any>(), gains = new Map<number, any>()
for (const m of merges) { for (const l of m.moved) { if (!start.has(l.id)) start.set(l.id, l); end.set(l.id, { id: l.id, a: l.na, b: l.nb, cite: l.cite ?? end.get(l.id)?.cite ?? null }) } if (m.keep && Object.keys(m.now).length) gains.set(m.keep, { ...gains.get(m.keep), ...m.now }) }
const me = await actor('Automatic checks'), db = await pool.connect(), json = (x: unknown) => [JSON.stringify(x)]
const need = (what: string, got: number | null, want: number) => { if (got !== want) throw new Error(`${what}: ${got} instead of ${want}. Plan again.`); say(what, got) }
try {
  await db.query('begin'); await db.query(`set local statement_timeout=0; set local idle_in_transaction_session_timeout=0; set local work_mem='128MB'`); await db.query('select pg_advisory_xact_lock($1)', [JOINING])
  await db.query('create temp table m(n int primary key, keep int, drop_id int, summary text, moved jsonb, was jsonb, now jsonb, match int) on commit drop')
  for (let i = 0; i < merges.length; i += 2000) await db.query(`insert into m select x.n,x.keep,x."drop",x.summary,x.moved,x.was,x.now from jsonb_to_recordset($1::jsonb) x(n int,keep int,"drop" int,summary text,moved jsonb,was jsonb,now jsonb)`, json(merges.slice(i, i + 2000)))
  await db.query('create temp table l(id int primary key, a int, b int, na int, nb int, cite text) on commit drop')
  const ls = [...end.values()].map(e => ({ id: e.id, a: start.get(e.id).a, b: start.get(e.id).b, na: e.a, nb: e.b, cite: e.cite }))
  for (let i = 0; i < ls.length; i += 10000) await db.query('insert into l select * from jsonb_to_recordset($1::jsonb) x(id int,a int,b int,na int,nb int,cite text)', json(ls.slice(i, i + 10000)))
  await db.query('analyze m; analyze l'); say('sent')
  const everyone = new Set(merges.flatMap(m => [m.keep, m.drop]))
  need('people as planned', (await db.query('select p.id from person p join (select keep id from m union select drop_id from m) x using(id) where p.merged_into is null and not p.hidden order by p.id for update of p')).rowCount, everyone.size)
  need('links as planned', (await db.query(`select 1 from link join l using(id) where link.a=l.a and link.b=l.b and link.status<>'disputed' for update of link`)).rowCount, ls.length)
  await db.query(`with x as (insert into match(a,b,score,status,decided_by,decided_at) select keep,drop_id,1,'accepted',$1,now() from m on conflict(a,b) do update set status='accepted', decided_by=$1, decided_at=now() returning id,a,b) update m set match=x.id from x where x.a=m.keep and x.b=m.drop_id`, [me])
  need('links moved', (await db.query('update link set a=l.na, b=l.nb, cite=coalesce(l.cite,link.cite) from l where l.id=link.id')).rowCount, ls.length)
  need('records merged', (await db.query('update person p set merged_into=m.keep from m where p.id=m.drop_id')).rowCount, merges.length)
  const g = [...gains].map(([id, v]) => ({ id, v })), cols = ['birth_date', 'birth_year', 'birth_place', 'death_date', 'death_year', 'death_place', 'occupation', 'sex']
  await db.query(`update person p set ${cols.map(c => `${c}=case when x.v ? '${c}' then (x.v->>'${c}')${c.endsWith('year') ? '::smallint' : ''} else p.${c} end`).join(', ')}, est_year=coalesce((x.v->>'birth_year')::smallint,p.est_year) from jsonb_to_recordset($1::jsonb) x(id int,v jsonb) where p.id=x.id`, json(g))
  await db.query(`update person set ${LIVES} where id=any($1)`, [g.map(x => x.id)]); say('details gained', g.length)
  need('entries in the history', (await db.query(`insert into revision(person_id,contributor_id,action,summary,before,after) select keep,$1,'merge',summary,jsonb_build_object('moved',moved,'drop',drop_id,'match',match)||case when now='{}' then '{}' else jsonb_build_object('was',was) end, case when now='{}' then null else now end from m where match is not null order by n`, [me])).rowCount, merges.length)
  say('people in families that were joined', (await db.query('update person p set component=x.v from jsonb_to_recordset($1::jsonb) x(k int,v int) where p.component=x.k', json(families))).rowCount)
  await db.query(`update meta set value=to_jsonb((value#>>'{}')::int-$1::int) where key='family_count'`, [families.length])
  if (process.argv.includes('--try')) { await db.query('rollback'); say('tried, and put back') } else { await db.query('commit'); say('done', (await pool.query('select max(id) from revision')).rows[0].max) }
} catch (e) { await db.query('rollback'); throw e } finally { db.release() }
await pool.end()
