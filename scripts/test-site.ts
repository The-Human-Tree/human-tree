/** Tries every kind of contribution on the sample, in a spare database: the one named in .env.test, whose name must end in _test. Run: npm run test:site */
import { spawn, spawnSync } from 'node:child_process'
const url = process.env.DATABASE_URL
if (!url || !new URL(url).pathname.endsWith('_test')) { console.error('Put DATABASE_URL in .env.test, with the address of an empty Postgres database whose name ends in _test.'); process.exit(1) }
const port = process.env.API_PORT ?? '5191', env = { ...process.env, API_PORT: port, API: `http://localhost:${port}/api`, DATA_DIR: process.env.DATA_DIR ?? '.cache/test', TRUST_FORWARDED: '1' }
const run = (f: string, ...args: string[]) => { console.log('\n' + f); return spawnSync('node', ['--import', 'tsx', f, ...args], { env, stdio: 'inherit' }).status === 0 }
if (!run('scripts/sample.ts')) process.exit(1)
if (await fetch(env.API + '/stats').catch(() => null)) { console.error(`Something is already running on port ${port}.`); process.exit(1) }
const server = spawn('node', ['--import', 'tsx', 'server/index.ts'], { env, stdio: ['ignore', 'ignore', 'inherit'] }); process.on('exit', () => server.kill())
for (let i = 0; i < 90 && !(await fetch(env.API + '/stats').catch(() => null))?.ok; i++) await new Promise(f => setTimeout(f, 1000))
const failed = ['flow', 'api', 'safety', 'upkeep'].filter(t => !run(`tests/${t}.ts`, ...(t === 'api' ? [`http://localhost:${port}`] : [])))
console.log(failed.length ? `\nFailed: ${failed.join(', ')}` : '\nEverything passed.'); process.exit(failed.length ? 1 : 0)
