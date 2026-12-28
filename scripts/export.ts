/** Writes the whole public tree to files that anyone can download. Every person goes through the same rule as a visitor's request, so the files hold exactly what the site shows. Private family trees live in another table and are never read.
 *  Run: node --env-file=.env.online --import tsx scripts/export.ts <folder> */
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { createGzip } from 'node:zlib'
import { citation, SOURCES } from '../shared/sources.ts'
import { show } from '../server/api.ts'
import { one, pool, q } from '../server/db.ts'
import { card, COLS, type Row } from '../server/people.ts'
const out = process.argv[2]; if (!out) throw new Error('Name a folder for the files'); mkdirSync(out, { recursive: true })
const EACH = 40_000, last = async () => Number((await one('select coalesce(max(id),0) n from revision'))!.n), before = await last()
const file = (name: string) => { const z = createGzip({ level: 7 }), f = createWriteStream(`${out}/${name}`); z.pipe(f); return { write: async (s: string) => { if (!z.write(s)) await once(z, 'drain') }, end: async () => { z.end(); await once(f, 'finish') } } }
/** Goes through a table in order of its numbers, asking for the next part while this one is written. */
async function* each(sql: (from: number) => string): AsyncGenerator<Row[]> { let next = q(sql(0)); for (;;) { const r = await next; if (!r.length) return; next = q(sql(r.at(-1).id)); next.catch(() => {}); yield r } }
// a record that was merged is listed under the one it became
const merged = new Map<number, number>(), also = new Map<number, { source: string; sourceId: string }[]>(), old = await q('select id, merged_into, source, ext_id, withheld from person where merged_into is not null')
for (const r of old) merged.set(r.id, r.merged_into)
const now = (id: number) => { for (let k = 0; merged.has(id) && k < 50; k++) id = merged.get(id)!; return id }
for (const r of old) if (r.ext_id && !r.withheld) { const k = now(r.id); also.set(k, [...(also.get(k) ?? []), { source: r.source, sourceId: r.ext_id }]) }
const count = { people: 0, private: 0, familyLinks: 0, disputedLinks: 0, bySource: {} as Record<string, number> }
const people = file('people.jsonl.gz'), hidden = new Set<number>()
for await (const part of each(from => `select ${COLS} from person where id>${from} and merged_into is null order by id limit ${EACH}`)) {
  let s = ''
  for (const r of part) {
    const c = card(r); count.people++; count.bySource[r.source] = (count.bySource[r.source] ?? 0) + 1
    if (c.private) { count.private++; hidden.add(r.id); s += `{"id":${r.id},"private":true}\n`; continue }
    const { url, details, source, ...p } = show(c, r) as Record<string, unknown>
    s += JSON.stringify({ ...p, image: c.image ? `https://upload.wikimedia.org/wikipedia/commons/${c.image}` : undefined, source: r.source, sourceId: r.ext_id ?? undefined, citation: citation(r.cite) ?? undefined, otherSources: also.get(r.id) }) + '\n'
  }
  await people.write(s)
}
await people.end()
// the record behind a link can name both people, so it is left out when either is hidden
const links = file('links.csv.gz'); await links.write('type,a,b,status,source,citation\n')
for await (const part of each(from => `select l.id, l.type, l.a, l.b, l.status, l.source, case when l.cite is null and l.type='P' and l.source='records' then c.ext_id else l.cite end cite from link l left join person c on c.id=l.b and l.source='records' where l.id>${from} order by l.id limit ${EACH * 2}`)) {
  let s = ''; for (const l of part) { const a = now(l.a), b = now(l.b); if (a === b) continue; if (l.status === 'disputed') count.disputedLinks++; else count.familyLinks++; s += `${l.type === 'P' ? 'parent' : 'spouse'},${a},${b},${l.status},${l.source},${l.cite && !hidden.has(a) && !hidden.has(b) ? `"${citation(l.cite)!.replaceAll('"', '""').replace(/\s+/g, ' ')}"` : ''}\n` }
  await links.write(s)
}
await links.end()
// someone may have asked to be hidden while the files were written
if ((await last()) !== before) { console.error('The tree changed while it was being read. Run this again before publishing.'); process.exitCode = 1 }
const made = new Date().toISOString().slice(0, 10), sources = Object.entries(SOURCES).filter(([k]) => count.bySource[k]).map(([k, s]) => ({ id: k, name: s.name, about: s.about, license: s.license, licenseUrl: s.licenseUrl, url: s.url, records: s.record?.('{sourceId}').includes('{sourceId}') ? s.record('{sourceId}') : undefined, people: count.bySource[k] }))
writeFileSync(`${out}/about.json`, JSON.stringify({ made, ...count, sources }, null, 2) + '\n')
writeFileSync(`${out}/README.md`, readFileSync(new URL('./export.md', import.meta.url), 'utf8').replace('{made}', made).replace('{sources}', sources.map(s => `- **${s.name}** (\`${s.id}\`), ${s.people.toLocaleString('en')} people, [${s.license}](${s.licenseUrl}). ${s.about}. ${s.records ? `Original records: \`${s.records}\`` : `See ${s.url}`}`).join('\n')))
console.log(count); await pool.end()
