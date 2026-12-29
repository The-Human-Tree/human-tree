/** Counts the people from each source by the century they lived in, for the table on the About page. Run it after loading a source: npx tsx scripts/coverage.ts */
import { writeFileSync } from 'node:fs'
import { pool, q } from '../server/db.ts'
const SOURCES = ['wikidata', 'openarchives', 'records', 'suriname', 'sweden', 'gnd']
const r = await q(`select upto, ${SOURCES.map(s => `count(*) filter (where source='${s}')::int ${s}`).join(', ')}
  from person join lateral (select min(u) upto from unnest(array[500,1000,1300,1500,1600,1700,1800,1900,2100]) u where est_year <= u) c on true
  where merged_into is null and not hidden and not withheld and est_year is not null and source in ('${SOURCES.join(`','`)}') group by 1 order by 1`)
writeFileSync('src/start/coverage.json', JSON.stringify(r) + '\n'); console.log(r); await pool.end()
