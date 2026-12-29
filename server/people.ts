import { createHash } from 'node:crypto'
import { q, one, NONE } from './db.ts'
import type { Graph } from './graph.ts'
import type { Card } from '../shared/types.ts'
export const COLS = 'id,source,ext_id,name,sex,birth_year,birth_date,death_year,death_date,birth_place,death_place,occupation,description,image,wiki_title,fame,records,est_year,living,hidden,created_by,merged_into,cite'
export type Row = any
/** Commons keeps files under folders named after the MD5 of the file name, so we can link straight to a thumbnail. */
function commons(url: string | null) { if (!url) return null; const f = decodeURIComponent(url.split('Special:FilePath/').pop()!).replace(/ /g, '_'), h = createHash('md5').update(f).digest('hex'); return `${h[0]}/${h.slice(0, 2)}/${f}` }
/** Everything that leaves the server goes through here: people who may be living are masked unless the viewer added them. */
export function card(r: Row, me?: number | null): Card {
  const mine = !!me && r.created_by === me, priv = r.hidden && !mine
  if (priv) return { id: r.id, name: 'Private person', sex: 'U', born: null, died: null, est: null, fame: 0, image: null, description: 'Details are hidden', private: true, source: r.source, living: true }
  return {
    id: r.id, name: r.name, sex: r.sex, born: r.living && !mine ? (r.birth_year?.toString() ?? null) : r.birth_date, died: r.death_date, est: r.est_year,
    fame: r.fame, image: commons(r.image), description: (r.description ?? r.occupation)?.replace(/ \((born |died |c\. ?)?[\d?]{3,4}[^)]*\)$/, '') || null, private: false, mine, masked: mine && r.hidden, source: r.source, living: r.living,
  }
}
export async function rows(ids: number[]): Promise<Map<number, Row>> {
  if (!ids.length) return new Map()
  const r = await q(`select ${COLS} from person where id = any($1)`, [[...new Set(ids)]])
  return new Map(r.map(x => [x.id, x]))
}
export async function cards(ids: number[], me?: number | null) {
  const m = await rows(ids); return ids.map(i => m.get(i)).filter(Boolean).map(r => card(r, me))
}
const words = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
export async function search(text: string, me: number | null, opt: { year?: number; limit?: number; famous?: boolean } = {}) {
  let year = opt.year; const y = text.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/); if (y) { year = +y[1]; text = text.replace(y[0], ' ') }
  const w = words(text); if (!w.length) return []
  const tsq = w.map((x, i) => (i === w.length - 1 ? `${x}:*` : x)).join(' & '), limit = opt.limit ?? 10
  const known = q(`select ${COLS} from person where fame>0 and merged_into is null and to_tsvector('simple', known_as(name, wiki_title)) @@ to_tsquery('simple', $1) and (not hidden or created_by=$2)
     ${year ? `and abs(coalesce(birth_year,est_year,-9999)-${year})<=5` : ''} order by fame desc limit $3`, [tsq, me, limit])
  const rest = opt.famous ? Promise.resolve([]) : q(`select * from (select ${COLS} from person where fame=0 and merged_into is null and to_tsvector('simple', norm(name)) @@ to_tsquery('simple', $1) and (not hidden or created_by=$2)
     ${year ? `and birth_year between ${year - 5} and ${year + 5}` : ''} limit 400) x order by (created_by is not distinct from $2 and $2 is not null) desc, ${year ? `abs(birth_year-${year}),` : ''} length(name), (birth_year is null), birth_year limit $3`, [tsq, me, limit])
  let [a, b] = await Promise.all([known, rest])
  // nothing at all: try well-known people with a similar spelling
  if (!a.length && !b.length) a = await q(`select * from (select ${COLS}, similarity(norm(name), $1) near from person where fame>0 and merged_into is null and norm(name) % $1 and (not hidden or created_by=$2)
     ${year ? `and abs(coalesce(birth_year,est_year,-9999)-${year})<=5` : ''}) x where near>.4 order by near + least(fame,200)/1000.0 desc limit $3`, [w.join(' '), me, limit])
  const mine = b.filter(r => me && r.created_by === me), others = b.filter(r => !(me && r.created_by === me))
  return [...mine, ...a, ...others].slice(0, limit).map(r => ({ ...card(r, me), place: r.hidden && r.created_by !== me ? null : r.birth_place }))
}
export const estOf = (g: Graph, id: number) => (g.est[id] === NONE ? null : g.est[id])
/** Only this form of a contributor's secret is stored, so nobody who reads the database can act as them. The colon keeps it from being accepted as a secret itself. */
export const hashed = (token: string) => 'sha256:' + createHash('sha256').update('human-tree contributor:' + token).digest('hex')
export async function contributor(token: unknown) {
  if (typeof token !== 'string' || !/^[\w-]{16,60}$/.test(token) || token.startsWith('disabled-')) return null
  const find = (t: string) => one('select id, name, me_person, role, blocked_at from contributor where token=$1', [t]), c = await find(hashed(token)); if (c) return c
  // secrets from before 29 December 2026 were stored as they are. Each is scrambled the first time it is used again.
  const old = await find(token); if (old) await q('update contributor set token=$2 where id=$1 and token=$3', [old.id, hashed(token), token]); return old ?? null
}
