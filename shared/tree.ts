import { readDate, yearOf } from './dates.ts'
export type Field = 'name' | 'sex' | 'birthDate' | 'deathDate' | 'birthPlace' | 'deathPlace' | 'occupation' | 'relatives'
/** One person in a tree that has not been published. Dates are text as typed until they are saved. */
export type TreePerson = {
  key: string; name: string; sex: string; birthDate?: string | null; deathDate?: string | null; birthPlace?: string | null; deathPlace?: string | null; occupation?: string | null; description?: string | null; /** Where the details come from. Published with them. */ cite?: string | null; deceased?: boolean
  /** Keep the details of someone who has died out of the public tree. */ hide?: boolean
  /** The public entry for the same person. */ existing?: number
  /** Every suggested public entry was turned down. */ no?: boolean
  /** Where a document says so. Never saved. */ source?: { file: number; page: number | null; quote: string }
  /** Readings that need checking. */ unsure?: { field: Field; why: string }[]
}
export type TreeLink = { type: 'P' | 'S'; a: string; b: string }
export type Draft = { title: string; people: TreePerson[]; links: TreeLink[]; me?: string; sample?: boolean; unread?: string | null; /** The code of the link it came by, when a person's own AI prepared it. */ sent?: string }
const PARTICLES = new Set('van von de der den het ter ten te zu zur zum da das do dos du di del della des la le los las el al ap ab ibn bin bint af av mac mc st san santa op aan in t'.split(' '))
/** The family name, with whatever belongs before it: "van der Most". Compared without accents and capitals. */
export function surname(name: string): string | null {
  const w = name.replace(/\([^)]*\)/g, ' ').split(',')[0].trim().split(/\s+/).filter(x => !/^(jr|sr|[ivx]+)\.?$/i.test(x)); if (w.length < 2 || name === NAMELESS) return null
  let i = w.length - 1; while (i > 1 && PARTICLES.has(w[i - 1].toLowerCase().replace(/['’.]/g, ''))) i--; const s = w.slice(i).join(' '); return s.replace(/[^\p{L}]/gu, '').length > 1 ? s : null
}
export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** Shown for a living relative who was sent without a name. */
export const NAMELESS = 'Name withheld'
/** The one rule for who is hidden, used by the server and by the preview, so the preview is exact. */
export const mayBeLiving = (p: { birthYear?: number | null; deathYear?: number | null; deceased?: boolean }, now = new Date().getFullYear()) => p.deathYear == null && !p.deceased && (p.birthYear == null || p.birthYear > now - 110)
export const years = (p: TreePerson) => ({ birthYear: yearOf(readDate(p.birthDate).value), deathYear: yearOf(readDate(p.deathDate).value), deceased: p.deceased })
export const living = (p: TreePerson) => mayBeLiving(years(p))
/** What other people see of someone: everything, or only a place in the tree. */
export const concealed = (p: TreePerson) => (p.existing ? !!p.hide : living(p) || !!p.hide)
/** The draft with its dates in stored form. */
export const stored = (d: Draft): Draft => ({ ...d, people: d.people.map(p => ({ ...p, name: p.name.trim(), birthDate: readDate(p.birthDate).value ?? null, deathDate: readDate(p.deathDate).value ?? null, source: undefined })) })
type Kin = { parents: string[]; children: string[]; spouses: string[] }
const kinOf = new WeakMap<TreeLink[], Map<string, Kin>>(), NONE: Kin = { parents: [], children: [], spouses: [] }
/** Someone's closest relatives. Worked out once for each version of a tree, so large files stay quick. */
export function kin(d: Pick<Draft, 'links'>, k: string): Kin {
  let m = kinOf.get(d.links)
  if (!m) { m = new Map(); const at = (x: string) => m!.get(x) ?? (m!.set(x, { parents: [], children: [], spouses: [] }), m!.get(x)!); for (const l of d.links) if (l.type === 'P') { at(l.b).parents.push(l.a); at(l.a).children.push(l.b) } else { at(l.a).spouses.push(l.b); at(l.b).spouses.push(l.a) } kinOf.set(d.links, m) }
  return m.get(k) ?? NONE
}
const byKey = new WeakMap<TreePerson[], Map<string, TreePerson>>()
export const lookup = (d: Pick<Draft, 'people'>) => byKey.get(d.people) ?? (byKey.set(d.people, new Map(d.people.map(p => [p.key, p]))), byKey.get(d.people)!)
/** Would linking parent to child make someone their own ancestor? */
export function loops(links: TreeLink[], parent: string, child: string) {
  const down = new Map<string, string[]>(); for (const l of links) if (l.type === 'P') down.set(l.a, [...(down.get(l.a) ?? []), l.b])
  const seen = new Set([child]), q = [child]; while (q.length) { const x = q.pop()!; if (x === parent) return true; for (const y of down.get(x) ?? []) if (!seen.has(y)) { seen.add(y); q.push(y) } } return false
}
const GED = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
/** The tree as a GEDCOM 5.5.1 file, which other genealogy software can open. */
export function gedcom(d: Draft): string {
  const id = new Map(d.people.map((p, i) => [p.key, `@I${i + 1}@`])), out = ['0 HEAD', '1 SOUR HUMANTREE', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8']
  const one = (s: string) => s.replace(/[\r\n]+/g, ' ').replace(/@/g, '@@')
  const when = (t?: string | null) => { const v = readDate(t).value; if (!v) return null; const m = v.match(/^(about )?(-?)(\d{1,4})(?:-(\d\d))?(?:-(\d\d))?$/); if (!m) return null; return `${m[1] ? 'ABT ' : ''}${m[5] ? +m[5] + ' ' : ''}${m[4] ? GED[+m[4] - 1] + ' ' : ''}${+m[3]}${m[2] ? ' B.C.' : ''}` }
  for (const p of d.people) {
    const w = p.name.trim().split(/\s+/), last = w.length > 1 ? w.pop()! : ''; out.push(`0 ${id.get(p.key)} INDI`, `1 NAME ${one(w.join(' '))}${last ? ` /${one(last)}/` : ''}`); if (p.sex === 'M' || p.sex === 'F') out.push(`1 SEX ${p.sex}`)
    const ev = (t: string, date: string | null, place?: string | null, yes?: boolean) => { if (date || place || yes) { out.push(`1 ${t}${!date && !place ? ' Y' : ''}`); if (date) out.push(`2 DATE ${date}`); if (place) out.push(`2 PLAC ${one(place)}`) } }
    ev('BIRT', when(p.birthDate), p.birthPlace); ev('DEAT', when(p.deathDate), p.deathPlace, p.deceased); if (p.occupation) out.push(`1 OCCU ${one(p.occupation)}`); if (p.cite) out.push(`1 SOUR ${one(p.cite)}`)
  }
  const fam = new Map<string, { a: string[]; c: string[] }>(), get = (a: string[]) => { const s = [...a].sort(), k = s.join(' '); if (!fam.has(k)) fam.set(k, { a: s, c: [] }); return fam.get(k)! }
  for (const l of d.links) if (l.type === 'S') get([l.a, l.b]); for (const p of d.people) { const up = kin(d, p.key).parents.slice(0, 2); if (up.length) get(up).c.push(p.key) }
  const sex = new Map(d.people.map(p => [p.key, p.sex])); let n = 0
  for (const f of fam.values()) { out.push(`0 @F${++n}@ FAM`); const [x, y] = f.a, wife = y ? (sex.get(x) === 'F' || sex.get(y) === 'M' ? x : y) : sex.get(x) === 'F' ? x : ''; for (const k of f.a) out.push(`1 ${k === wife ? 'WIFE' : 'HUSB'} ${id.get(k)}`); for (const c of f.c) out.push(`1 CHIL ${id.get(c)}`) }
  return [...out, '0 TRLR', ''].join('\n')
}
