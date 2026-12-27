/** Saves what the main page shows first, taken from the live site, so that the page is complete before any request is made. It is refreshed in the background when someone visits. */
import { writeFileSync } from 'node:fs'
import { HOME } from '../src/start/paths.ts'
const from = process.env.API_URL ?? 'https://thehumantree.org', get = async (p: string) => { const r = await fetch(`${from}/api${p}`); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json() }
const out: Record<string, any> = {}
for (const p of [HOME.stats, HOME.known, HOME.lonely, '/read']) out[p] = await get(p)
const id = (x: string) => out[HOME.known].find((c: any) => c.ext === x).id, [a, b] = HOME.pairs[0]
for (const p of [`/path?a=${id(a)}&b=${id(b)}`, `/tree/${id(HOME.start[0])}?up=3&down=1`]) out[p] = { ...(await get(p)), ms: 0 }
const s = JSON.stringify(out); writeFileSync('src/start/home.json', s); console.log('main page data', Math.round(s.length / 1000), 'KB')
