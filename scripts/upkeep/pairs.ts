/** Finds people who are in both Wikidata and the Dutch registers under one name and one exact birth date, adds them to the possible duplicates, and lets the rules settle all of those.
 *  Says how many there are; with --write it does it. Safe to repeat.
 *  The search is heavy, so online give it the pairs found in the clean copy: --save=pairs.json there, then --from=pairs.json here. */
import { readFileSync, writeFileSync } from 'node:fs'
import { pool, q } from '../../server/db.ts'
import { settleMatch } from '../../server/upkeep.ts'
const WRITE = process.argv.includes('--write'), arg = (k: string) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3), exact = `~ '^\\d{4}-\\d\\d-\\d\\d$'`
const from = arg('from'), found: { a: number; b: number }[] = from ? JSON.parse(readFileSync(from, 'utf8')) : await q(`select a.id a, b.id b from person a join person b on b.birth_date=a.birth_date and norm(b.name)=norm(a.name) where a.source='wikidata' and b.source='openarchives' and a.birth_year between 1780 and 1925 and a.birth_date ${exact} and a.birth_date not like '%-01-01' and not a.hidden and not b.hidden and a.merged_into is null and b.merged_into is null
  and not exists (select 1 from match m where (m.a=a.id and m.b=b.id) or (m.a=b.id and m.b=a.id)) order by a.id, b.id`)
console.log(`${found.length} new pairs`); if (arg('save')) writeFileSync(arg('save')!, JSON.stringify(found))
if (WRITE) {
  await q(`insert into match(a,b,score,evidence) select x.a,x.b,0.9,'{}' from jsonb_to_recordset($1::jsonb) x(a int,b int) order by x.a,x.b on conflict(a,b) do nothing`, [JSON.stringify(found)])
  const open = await q(`select id from match where status='open' order by a,b`); let n = 0, i = 0
  // merges wait for each other in the database, so only the looking is done at once
  await Promise.all(Array.from({ length: 8 }, async () => { while (i < open.length) { const m = open[i++]; try { if (await settleMatch(m.id, false)) n++ } catch (e) { console.error('not settled, run this again:', m.id, (e as Error).message) } if (i % 50 === 0) console.log(`${i} of ${open.length}`) } }))
  console.log(await q(`select r.action, count(*)::int n from revision r where r.action in ('merge','reject') group by 1`), `${n} settled, ${(await q(`select count(*)::int n from match where status='open'`))[0].n} left for people`)
}
await pool.end()
