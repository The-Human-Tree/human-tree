/** Counts the people from each source by the century they lived in, for the table on the About page. Run it after loading a source: npx tsx scripts/coverage.ts */
import { writeFileSync } from 'node:fs'
import { pool, q } from '../server/db.ts'
const r = await q<{ upto: number; wikidata: number; openarchives: number; records: number; suriname: number }>(`select upto, count(*) filter (where source='wikidata')::int wikidata, count(*) filter (where source='openarchives')::int openarchives, count(*) filter (where source='records')::int records, count(*) filter (where source='suriname')::int suriname
  from person join lateral (select min(u) upto from unnest(array[500,1000,1300,1500,1600,1700,1800,1900,2100]) u where est_year <= u) c on true
  where merged_into is null and not hidden and not withheld and est_year is not null and source in ('wikidata','openarchives','records','suriname') group by 1 order by 1`)
writeFileSync('src/start/coverage.json', JSON.stringify(r) + '\n'); console.log(r); await pool.end()
