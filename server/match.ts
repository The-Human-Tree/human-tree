import { q } from './db.ts'
import { COLS, card, type Row } from './people.ts'
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim()
const grams = (s: string) => { const t = `  ${s} `, r = new Set<string>(); for (let i = 0; i < t.length - 2; i++) r.add(t.slice(i, i + 3)); return r }
export const likeness = (a: string, b: string) => { const x = grams(fold(a)), y = grams(fold(b)); let n = 0; for (const g of x) if (y.has(g)) n++; return n / (x.size + y.size - n || 1) }
export type Draft = { name: string; sex?: string; birthYear?: number | null; birthDate?: string | null; deathYear?: number | null; birthPlace?: string | null }
/** How likely two records are the same person, with the reasons, so a human can judge. */
export function score(d: Draft, r: Row) {
  const why: { ok: boolean; text: string }[] = []; const n = likeness(d.name, r.name); let s = n * 0.6
  why.push({ ok: n > 0.7, text: n === 1 ? 'Same full name' : n > 0.7 ? 'Very similar name' : 'Partly similar name' })
  if (d.birthDate && r.birth_date && /^\d{4}-\d\d-\d\d$/.test(d.birthDate) && d.birthDate === r.birth_date) { s += 0.35; why.push({ ok: true, text: 'Born on the same day' }) }
  else if (d.birthYear != null && r.birth_year != null) {
    const g = Math.abs(d.birthYear - r.birth_year); s += g === 0 ? 0.22 : g <= 2 ? 0.12 : g <= 5 ? 0.02 : -0.4
    why.push({ ok: g <= 2, text: g === 0 ? 'Born in the same year' : `Born ${g} year${g > 1 ? 's' : ''} apart` })
  }
  if (d.deathYear != null && r.death_year != null) { const g = Math.abs(d.deathYear - r.death_year); s += g === 0 ? 0.12 : g <= 1 ? 0.05 : -0.25; why.push({ ok: g <= 1, text: g === 0 ? 'Died in the same year' : `Died ${g} years apart` }) }
  if (d.birthPlace && r.birth_place) { const p = likeness(d.birthPlace.split(',')[0], r.birth_place.split(',')[0]); if (p > 0.6) { s += 0.1; why.push({ ok: true, text: `Both born in ${r.birth_place}` }) } else why.push({ ok: false, text: 'Different birthplace' }) }
  if (d.sex && d.sex !== 'U' && r.sex !== 'U' && d.sex !== r.sex) { s -= 0.5; why.push({ ok: false, text: 'Recorded with a different sex' }) }
  return { score: Math.max(0, Math.min(1, s)), why }
}
export async function candidates(d: Draft, me: number | null, limit = 4) {
  const w = fold(d.name).split(' ').filter(x => x.length > 1); if (w.length < 2) return []
  const last = w.at(-1)!, first = w[0]
  const got = await q(`select ${COLS} from person where merged_into is null and to_tsvector('simple', norm(name)) @@ to_tsquery('simple',$1) and (not hidden or created_by=$2)
    ${d.birthYear != null ? `and birth_year between ${d.birthYear - 5} and ${d.birthYear + 5}` : ''} limit 400`, [`${first} & ${last}`, me])
  return got.map((r: Row) => ({ person: card(r, me), place: r.birth_place as string | null, ...score(d, r) })).filter(x => x.score >= (d.birthYear != null ? 0.5 : 0.55)).sort((a, b) => b.score - a.score).slice(0, limit)
}
