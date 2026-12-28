/** Loads new people who are related to people already in the tree: the people, the links, and what changes for people who were here before. Fills empty fields only.
 *  1. The rows are sent to a waiting area, in parts and over several connections. This can be stopped and started again, and visitors see none of it.
 *  2. Everything is moved into the tree at once, or not at all. It refuses if the numbers have been taken since. What each changed person had before is kept in <folder>/before-<name>.tsv, so that it can be put back.
 *  Run: node --env-file=.env.online --import tsx scripts/records/join.ts <folder> <name for the copy of old values> */
import { createReadStream, createWriteStream, existsSync, readFileSync, renameSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import copy from 'pg-copy-streams'
import { pool } from '../../server/db.ts'
const [dir, name] = process.argv.slice(2), first = (f: string) => Number(readFileSync(`${dir}/${f}.head`, 'utf8').split('\t', 1)[0]), t0 = Date.now(), say = (...x: unknown[]) => console.log(Math.round((Date.now() - t0) / 1000), 's', ...x)
if (!name) throw new Error('Give a name for the copy of old values')
/** The same for every row: the source of all, and whether the source recorded the links or a program found them. */
const source = readFileSync(`${dir}/person.head`, 'utf8').split('\t')[1], status = readFileSync(`${dir}/link.head`, 'utf8').split('\t')[5]; if (!/^\w+$/.test(source + status)) throw new Error('Unknown source')
// which columns of each file are sent: the rest are the same on every row, or can be counted
const FILES = { person: [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 18, 19], link: [0, 1, 2, 3, 6], change: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] }, PART = 200_000, LINES = Number(process.env.LINES ?? 8)
await pool.query(`create schema if not exists loading;
  create unlogged table if not exists loading.person(id int, ext_id text, name text, sex char(1), birth_year smallint, birth_date text, death_year smallint, death_date text, birth_place text, death_place text, occupation text, description text, records smallint, est_year smallint, component int, cite text);
  create unlogged table if not exists loading.link(id int, type char(1), a int, b int, cite text);
  create unlogged table if not exists loading.change(id int, birth_date text, birth_year smallint, birth_place text, death_date text, death_year smallint, death_place text, occupation text, cite text, component int);
  create unlogged table if not exists loading.part(name text primary key, n int)`)
const have = new Set((await pool.query('select name from loading.part')).rows.map(r => r.name)), total: Record<string, number> = {}
async function send(table: string, part: string, rows: string[]) {
  for (let t = 1; ; t++) {
    const db = await pool.connect().catch(() => null)
    try { if (!db) throw new Error('no connection'); await db.query('begin'); await pipeline(Readable.from([rows.join('\n') + '\n']), db.query(copy.from(`copy loading.${table} from stdin`))); await db.query('insert into loading.part values($1,$2)', [part, rows.length]); await db.query('commit'); db.release(); return }
    catch (e) { await db?.query('rollback').catch(() => {}); db?.release(true); if (t > 20) throw e; await new Promise(r => setTimeout(r, 3000 * t)) }
  }
}
const busy = new Set<Promise<void>>()
for (const table of Object.keys(FILES) as (keyof typeof FILES)[]) {
  const cols = FILES[table]; let rows: string[] = [], k = 0; total[table] = 0
  const next = async () => { const part = `${table}-${k++}`, r = rows; rows = []; if (have.has(part)) return; while (busy.size >= LINES) await Promise.race(busy); const p = send(table, part, r).then(() => { busy.delete(p); say(part) }); busy.add(p) }
  for await (const line of createInterface({ input: createReadStream(`${dir}/${table}.tsv`), crlfDelay: Infinity })) { total[table]++; if (!have.has(`${table}-${k}`)) { const c = line.split('\t'); rows.push(cols.map(i => c[i]).join('\t')) } else rows.length++; if (rows.length >= PART) await next() }
  if (rows.length) await next()
}
await Promise.all(busy)
for (const t of Object.keys(FILES)) { const n = Number((await pool.query(`select count(*) n from loading.${t}`)).rows[0].n); if (n !== total[t]) throw new Error(`${t}: ${n} rows arrived of ${total[t]}`) }
say('everything has arrived', total); if (process.env.ONLY_SEND) { await pool.end(); process.exit() }
const db = await pool.connect()
try {
  await db.query('begin'); await db.query(`set local statement_timeout=0; set local idle_in_transaction_session_timeout=0; set local work_mem='256MB'`)
  await db.query('create unique index if not exists change_id on loading.change(id); analyze loading.change')
  await db.query('lock table person, link in exclusive mode')
  const old = `${dir}/before-${name}.tsv`; if (existsSync(old)) renameSync(old, `${old}.${Date.now()}`)
  await pipeline(db.query(copy.to('copy (select p.id,p.birth_date,p.birth_year,p.birth_place,p.death_date,p.death_year,p.death_place,p.occupation,p.cite,p.component,p.living,p.hidden,p.est_year from person p join loading.change using(id)) to stdout')), createWriteStream(old)); say('old values saved')
  for (const [t, sql] of [['person', `insert into person(id,source,ext_id,name,sex,birth_year,birth_date,death_year,death_date,birth_place,death_place,occupation,description,fame,records,est_year,living,hidden,component,cite) select id,'${source}',ext_id,name,sex,birth_year,birth_date,death_year,death_date,birth_place,death_place,occupation,description,0,records,est_year,false,false,component,cite from loading.person order by id`],
    ['link', `insert into link(id,type,a,b,source,status,cite) select id,type,a,b,'${source}','${status}',cite from loading.link order by id`]] as const) {
    const top = (await db.query(`select coalesce(max(id),0)::int n from ${t}`)).rows[0].n; if (top >= first(t)) throw new Error(`Numbers in ${t} are taken up to ${top}. Plan again.`)
    const added = (await db.query(sql)).rowCount; if (added !== total[t]) throw new Error(`${t}: ${added} rows added of ${total[t]}`)
    const r = (await db.query(`select setval(pg_get_serial_sequence('${t}','id'), (select max(id) from ${t}))::int n`)).rows[0].n; say(t, 'numbers now go up to', r)
  }
  // someone with a recorded death is no longer hidden as possibly living, unless they are hidden for another reason
  const r = await db.query(`update person p set birth_date=coalesce(p.birth_date,c.birth_date), birth_year=coalesce(p.birth_year,c.birth_year), birth_place=coalesce(p.birth_place,c.birth_place), death_date=coalesce(p.death_date,c.death_date), death_year=coalesce(p.death_year,c.death_year), death_place=coalesce(p.death_place,c.death_place), occupation=coalesce(p.occupation,c.occupation), cite=coalesce(p.cite,c.cite), component=coalesce(c.component,p.component), est_year=case when p.birth_year is null then coalesce(c.birth_year,p.est_year) else p.est_year end,
    living=p.living and c.death_year is null, hidden=p.hidden and (c.death_year is null or p.withheld or not p.living) from loading.change c where c.id=p.id`); say('people changed', r.rowCount)
  await db.query(`update meta set value=to_jsonb((value#>>'{}')::int-$1::int) where key='family_count'`, [Number(readFileSync(`${dir}/families_joined`, 'utf8'))])
  await db.query('commit'); say('done')
} catch (e) { await db.query('rollback'); throw e } finally { db.release() }
await pool.query('drop schema loading cascade'); await pool.query('analyze person'); await pool.query('analyze link'); await pool.end()
