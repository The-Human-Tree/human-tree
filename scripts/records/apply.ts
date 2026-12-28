/** Loads the rows made by plan.py, all or nothing. Refuses if the numbers they were given have been taken since.
 *  Run: node --env-file=.env.online --import tsx scripts/records/apply.ts <folder> */
import { createReadStream, readFileSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import copy from 'pg-copy-streams'
import { pool } from '../../server/db.ts'
const dir = process.argv[2], first = (f: string) => Number(readFileSync(`${dir}/${f}.tsv`, 'utf8').split('\t', 1)[0])
const COLS = { person: 'id,source,ext_id,name,sex,birth_year,birth_date,death_year,death_date,birth_place,death_place,occupation,description,fame,records,est_year,living,hidden,component,cite', link: 'id,type,a,b,source,status,cite' }
const db = await pool.connect()
try {
  await db.query('begin'); await db.query('alter table link add column if not exists cite text')
  for (const t of ['person', 'link'] as const) {
    await db.query(`lock table ${t} in exclusive mode`)
    const top = (await db.query(`select greatest((select coalesce(max(id),0) from ${t}), 0)::int n`)).rows[0].n; if (top >= first(t)) throw new Error(`Numbers in ${t} are taken up to ${top}. Plan again.`)
    await pipeline(createReadStream(`${dir}/${t}.tsv`), db.query(copy.from(`copy ${t}(${COLS[t]}) from stdin`)))
    const r = (await db.query(`select setval(pg_get_serial_sequence('${t}','id'), (select max(id) from ${t}))::int n`)).rows[0].n; console.log(t, 'numbers now go up to', r)
  }
  const fam = (await db.query(`select count(distinct component)::int n from person where id>=$1`, [first('person')])).rows[0].n
  await db.query(`update meta set value=to_jsonb((value#>>'{}')::int+$1::int) where key='family_count'`, [fam])
  await db.query('commit'); console.log('families added', fam)
} catch (e) { await db.query('rollback'); throw e } finally { db.release(); await pool.end() }
