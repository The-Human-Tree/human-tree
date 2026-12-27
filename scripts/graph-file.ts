/** Saves the graph and the totals as files for the online version. Make it again whenever the online database is loaded afresh. */
import { writeFileSync } from 'node:fs'
import { DATA, pool, one, q } from '../server/db.ts'
import { Graph } from '../server/graph.ts'
// The copy may hold changes made by upkeep, as long as the online database has the same ones: give the number of the last of them there as LAST_REVISION.
const lastRevision = Number(process.env.LAST_REVISION ?? 0); if ((await one('select count(*)::int n from revision'))!.n && !lastRevision) throw new Error('This database already has changes. Make the file from a fresh copy, or give LAST_REVISION.')
const g = await Graph.load(); g.joinEdited(); for (let i = 1; i <= g.n; i++) g.comp[i] = g.component(i); g.save(DATA + '/graph.bin')
export type Start = { /** Changes up to this one are in the file already. */ lastRevision?: number; people: number; merged: number; lastPerson: number; families: number; sources: { source: string; n: number }[]; /** Disputed links and unconnected people, best known first. */ disputed: number[]; islands: number[] }
const p = (await one('select count(*) filter (where merged_into is null)::int people, count(*) filter (where merged_into is not null)::int merged, max(id)::int "lastPerson" from person'))!
const start: Start = { ...(lastRevision ? { lastRevision } : {}), ...p, families: (await one(`select value from meta where key='family_count'`))?.value ?? 0, sources: await q('select source, count(*)::int n from person group by 1 order by 2 desc'),
  disputed: (await q(`select l.id from link l join person p on p.id=l.a join person c on c.id=l.b where l.status='disputed' order by p.fame+c.fame desc, l.id limit 3000`)).map(x => x.id),
  islands: (await q('select id from person where fame>=90 and component<>1 and not hidden and merged_into is null order by fame desc, id limit 200')).map(x => x.id) }
writeFileSync(DATA + '/start.json', JSON.stringify(start)); await pool.end()
