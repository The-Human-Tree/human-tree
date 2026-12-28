/** Brings a database up to date. Safe to repeat. Name a file in db/ to run only that one. Run: node --env-file=.env.online --import tsx scripts/migrate.ts */
import { readFileSync } from 'node:fs'
import { pool, q } from '../server/db.ts'
for (const f of process.argv.length > 2 ? process.argv.slice(2) : ['trees', 'safety', 'upkeep', 'drafts']) { await q(readFileSync(new URL(`../db/${f}.sql`, import.meta.url), 'utf8')); console.log(`${f}.sql applied`) }
await pool.end()
