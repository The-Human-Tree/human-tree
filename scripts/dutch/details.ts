/** Loads what details.py found. The rows are sent to a waiting area, then taken over a part at a time, so that visitors never wait long and the space of the old rows is used again.
 *  Fills empty fields only, except for sex, whose old values are kept in <folder>/sex-before-<name>.tsv. Safe to stop and run again.
 *  Run: node --env-file=.env.online --import tsx scripts/dutch/details.ts <folder> <name for the copy of old values> */
import { createReadStream, createWriteStream, existsSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import copy from 'pg-copy-streams'
import { pool } from '../../server/db.ts'
const [dir, name] = process.argv.slice(2), PART = 200_000, LINES = Number(process.env.LINES ?? 8), t0 = Date.now(), say = (...x: unknown[]) => console.log(Math.round((Date.now() - t0) / 1000), 's', ...x)
if (!name) throw new Error('Give a name for the copy of old values')
await pool.query('create schema if not exists loading; create unlogged table if not exists loading.detail(part int, id int, occupation text, death_place text, sex char(1)); create unlogged table if not exists loading.detail_part(part int primary key, first int, last int, done boolean default false)')
const have = new Set((await pool.query('select part from loading.detail_part')).rows.map(r => r.part)), busy = new Set<Promise<void>>()
async function send(part: number, rows: string[]) {
  for (let t = 1; ; t++) {
    const db = await pool.connect().catch(() => null)
    try {
      if (!db) throw new Error('no connection')
      await db.query('begin'); await pipeline(Readable.from([rows.map(r => `${part}\t${r}`).join('\n') + '\n']), db.query(copy.from(`copy loading.detail from stdin (null '')`)))
      await db.query('insert into loading.detail_part values($1,$2,$3)', [part, Number(rows[0].split('\t')[0]), Number(rows.at(-1)!.split('\t')[0])]); await db.query('commit'); db.release(); return say('sent', part)
    } catch (e) { await db?.query('rollback').catch(() => {}); db?.release(true); if (t > 20) throw e; await new Promise(r => setTimeout(r, 3000 * t)) }
  }
}
let rows: string[] = [], k = 0
const next = async () => { const r = rows, part = k++; rows = []; if (have.has(part)) return; while (busy.size >= LINES) await Promise.race(busy); const p = send(part, r).then(() => { busy.delete(p) }); busy.add(p) }
for await (const line of createInterface({ input: createReadStream(`${dir}/details.tsv`), crlfDelay: Infinity })) { rows.push(line); if (rows.length === PART) await next() }
if (rows.length) await next(); await Promise.all(busy); await pool.query('create index if not exists detail_part_id on loading.detail(part, id)'); await pool.query('analyze loading.detail'); say('everything has arrived', k)
const db = await pool.connect(); await db.query('set statement_timeout=0')
const old = `${dir}/sex-before-${name}.tsv`; if (!existsSync(old)) await pipeline(db.query(copy.to('copy (select p.id,p.sex from person p join loading.detail d using(id) where d.sex is not null) to stdout')), createWriteStream(old))
let n = 0
for (const { part } of (await db.query('select part from loading.detail_part where not done order by part')).rows) {
  await db.query('begin')
  n += (await db.query(`update person p set occupation=coalesce(p.occupation,d.occupation), death_place=coalesce(p.death_place,d.death_place), sex=coalesce(d.sex,p.sex) from loading.detail d where d.part=$1 and d.id=p.id and p.source='openarchives'
    and (p.occupation is null and d.occupation is not null or p.death_place is null and d.death_place is not null or d.sex<>p.sex)`, [part])).rowCount!
  await db.query('update loading.detail_part set done=true where part=$1', [part]); await db.query('commit'); await db.query('vacuum person'); say('part', part, n)
}
db.release(); await pool.query('drop table loading.detail, loading.detail_part'); await pool.query('drop schema loading'); await pool.query('analyze person'); say('done', n); await pool.end()
