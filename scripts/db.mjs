// Starts the database to work with: the one named in DATABASE_URL, one kept in .pg, or a new one in Docker.
import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const stop = process.argv[2] === 'stop', run = (cmd, args) => spawnSync(cmd, args, { stdio: 'inherit', env: { ...process.env, LC_ALL: 'en_US.UTF-8' } }).status
if (process.argv[2] === 'psql') process.exit(run('psql', [process.env.DATABASE_URL || 'postgres://humantree@localhost:5544/humantree']) ?? 1)
if (process.env.DATABASE_URL) process.exit(0)
if (existsSync('.pg/data')) {
  const own = '/opt/homebrew/opt/postgresql@17/bin/pg_ctl', ctl = existsSync(own) ? own : 'pg_ctl'
  if (stop) run(ctl, ['-D', '.pg/data', '-w', 'stop']); else if (spawnSync(ctl, ['-D', '.pg/data', 'status']).status !== 0) run(ctl, ['-D', '.pg/data', '-l', '.pg/log', '-w', 'start'])
  process.exit(0)
}
if (run('docker', stop ? ['compose', 'stop'] : ['compose', 'up', '--detach', '--wait']) !== 0) { console.error('\nThe database could not be started. Install and open Docker, or set DATABASE_URL in .env to an empty Postgres 17 database.'); process.exit(1) }
