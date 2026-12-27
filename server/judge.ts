/** Plain rules for telling whether two records are one person, and which side of an impossible link is wrong. No AI, no database. */
export type Rec = { id: number; name: string; sex: string; birth_year: number | null; birth_date: string | null; death_year: number | null; death_date: string | null; birth_place: string | null; death_place?: string | null }
export type Kin = { parents: Rec[]; spouses: Rec[]; children: Rec[] }
export type Verdict = { verdict: string; certain: boolean; because: Because[] }
/** Every reason that can be given, by a rule or by the AI. Only these words are ever published, so text sent in by a visitor cannot reach the public history through the AI. */
export const BECAUSE = {
  same_name: 'same full name', like_name: 'similar name', same_birth: 'same birth date', same_death: 'same death date', same_place: 'same birthplace', same_family: 'relatives with the same names', same_work: 'same occupation', merged_child: 'recorded with the same relative',
  other_sex: 'recorded with a different sex', other_birth: 'different birth dates', other_death: 'different death dates', other_family: 'different relatives', other_place: 'different places', common_name: 'a common name', namesake: 'a relative with the same name', thin: 'too little is recorded',
  parent_death: "the parent's death date belongs to someone else", parent_birth: "the parent's birth date is wrong", child_birth: "the child's birth date is wrong", wrong_parent: 'the parent is a different person',
  impossible: 'the dates are impossible', correction: 'it corrects a detail', detail: 'it adds a detail', nonsense: 'it is not about this person', contradicts: 'it contradicts the other records',
} as const
export type Because = keyof typeof BECAUSE
export const inWords = (b: Because[]) => b.map(x => BECAUSE[x]).filter(Boolean).join(', ')

export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim()
const grams = (s: string) => { const t = `  ${s} `, r = new Set<string>(); for (let i = 0; i < t.length - 2; i++) r.add(t.slice(i, i + 3)); return r }
const alike = (a: string, b: string) => { const x = grams(fold(a)), y = grams(fold(b)); let n = 0; for (const g of x) if (y.has(g)) n++; return n / (x.size + y.size - n || 1) }
const sameName = (a: string, b: string) => fold(a) === fold(b) && fold(a).includes(' ')
/** To the day. The first of January often stands for "some time that year", so it proves nothing. */
const exact = (d: string | null) => !!d && /^\d{4}-\d\d-\d\d$/.test(d) && !d.endsWith('-01-01')
const place = (s: string | null) => s && fold(s.split(/[,(]/)[0])
const samePlace = (a: string | null, b: string | null) => { const x = place(a), y = place(b); return !!x && !!y && alike(x, y) > 0.5 }
const apart = (a: number | null, b: number | null) => (a == null || b == null ? 0 : Math.abs(a - b))

/** Two records of one person? Certain only when a full name and an exact birth date agree, something else does too, and nothing speaks against it. */
export function judgeMatch(a: Rec, b: Rec, ka?: Kin, kb?: Kin): Verdict {
  const no: Because[] = []
  if (a.sex !== 'U' && b.sex !== 'U' && a.sex !== b.sex) no.push('other_sex')
  if (apart(a.birth_year, b.birth_year) > 1 || (exact(a.birth_date) && exact(b.birth_date) && a.birth_date !== b.birth_date)) no.push('other_birth')
  if (apart(a.death_year, b.death_year) > 1) no.push('other_death')
  const kin = (['parents', 'spouses', 'children'] as const).some(k => ka?.[k].some(x => kb?.[k].some(y => sameName(x.name, y.name) && apart(x.birth_year, y.birth_year) <= 1)))
  if (!kin && ka && kb) for (const s of ['M', 'F']) { const x = ka.parents.filter(p => p.sex === s), y = kb.parents.filter(p => p.sex === s); if (x.length && y.length && !x.some(p => y.some(r => alike(p.name, r.name) > 0.3))) { no.push('other_family'); break } }
  // one exact date in common, and a contradiction: more likely an error in one record than two people, so that is for people to say
  if (no.length && ((exact(a.birth_date) && a.birth_date === b.birth_date) || (exact(a.death_date) && a.death_date === b.death_date))) return { verdict: 'unsure', certain: false, because: no }
  if (no.length) return { verdict: apart(a.birth_year, b.birth_year) > 5 || apart(a.death_year, b.death_year) > 5 ? 'different' : 'unsure', certain: apart(a.birth_year, b.birth_year) > 5 || (exact(a.death_date) && exact(b.death_date) && apart(a.death_year, b.death_year) > 5), because: no }
  const yes: Because[] = [], full = sameName(a.name, b.name), born = exact(a.birth_date) && a.birth_date === b.birth_date, died = exact(a.death_date) && a.death_date === b.death_date
  yes.push(full ? 'same_name' : 'like_name'); if (born) yes.push('same_birth'); if (died) yes.push('same_death'); if (samePlace(a.birth_place, b.birth_place)) yes.push('same_place'); if (kin) yes.push('same_family')
  const last = (s: string) => fold(s).split(' ').at(-1), near = full || (alike(a.name, b.name) > 0.4 && last(a.name) === last(b.name))
  return { verdict: born && near ? 'same' : 'unsure', certain: born && ((full && yes.length > 2) || (near && died)), because: yes }
}
/** Independent reasons beyond the name and birth date. Joining two large families takes two. */
export const strength = (v: Verdict) => v.because.filter(x => ['same_death', 'same_place', 'same_family'].includes(x)).length

/** Relatives of a person whose records were just merged: two fathers with one name are one father. Children need a birth date too, because a baby was often given the name of one who had died. */
export function sameRelative(kind: keyof Kin, a: Rec, b: Rec) {
  if (a.sex !== b.sex && a.sex !== 'U' && b.sex !== 'U') return false
  if (apart(a.birth_year, b.birth_year) > 1 || apart(a.death_year, b.death_year) > 1 || (exact(a.birth_date) && exact(b.birth_date) && a.birth_date !== b.birth_date)) return false
  return sameName(a.name, b.name) && (kind !== 'children' || (exact(a.birth_date) && a.birth_date === b.birth_date))
}

/** What is impossible about a parent and child, or null. The same limits as when records are loaded. */
export function impossible(p: Pick<Rec, 'birth_year' | 'birth_date' | 'death_year' | 'death_date'>, c: Pick<Rec, 'birth_year' | 'birth_date'>): string | null {
  const loose = (...d: (string | null)[]) => (d.some(x => x?.startsWith('about')) ? 100 : 0); if (c.birth_year == null) return null
  if (p.birth_year != null) { const age = c.birth_year - p.birth_year, by = loose(p.birth_date, c.birth_date); if (age < 11 - by) return `The parent would have been ${Math.max(age, 0)} when this child was born`; if (age > 90 + by) return `The parent would have been ${age} when this child was born` }
  if (p.death_year != null && c.birth_year > p.death_year + 2 + loose(p.death_date, c.birth_date)) return `The child was born ${c.birth_year - p.death_year} years after the parent died`
  return null
}
/** A Dutch record of a parent who "died" as a child, or before being born. The software that joined the archive records gave the parent the death of a child of the same name.
 *  Checked against 62 marriage records in 2026: the couple married after the recorded death every time. When the death came after the birth, both dates belong to the child. */
export function namesake(p: Rec, childYears: number[]): { clear: ('birth' | 'death')[] } | null {
  const { birth_year: b, death_year: d } = p; if (b == null || d == null || d - b >= 14 || !childYears.length) return null
  if (d < b) return childYears.every(y => y - b >= 14 && y - b <= 60) ? { clear: ['death'] } : null
  return childYears.every(y => y - d >= 14 && y - b <= 60) ? { clear: ['birth', 'death'] } : null
}
