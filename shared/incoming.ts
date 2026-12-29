/** Families prepared by a reader: Human Tree's own, or the AI that a person already uses. Shared by the server and the page, so both accept the same things. */
import { readDate, yearOf } from './dates.ts'
import { concealed, kin, loops, NAMELESS, type Draft, type Field, type TreeLink, type TreePerson } from './tree.ts'
export type Reading = {
  title: string; people: { id: string; name: string; sex: 'M' | 'F' | 'U'; birthDate: string | null; birthPlace: string | null; deathDate: string | null; deathPlace: string | null; occupation: string | null; deceased: boolean; document: number; page: number | null; quote: string; unsure: { field: Field; why: string }[] }[]
  relations: { type: 'parent' | 'spouse'; a: string; b: string }[]; writer: string | null; unread: string | null
}
const fail = (msg: string) => Object.assign(new Error(msg), { statusCode: 400 })
/** The most people accepted at once. Larger families fit in a GEDCOM file. */
export const MOST = 2000
export const FIELDS: Field[] = ['name', 'sex', 'birthDate', 'deathDate', 'birthPlace', 'deathPlace', 'occupation', 'relatives']
export type Incoming = { tree: Draft; /** What was left out or changed, for whoever prepared the family. */ notes: string[] }
const text = (x: unknown, most = 200) => (typeof x === 'string' || typeof x === 'number' ? String(x).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, most) : '') || null
/** Finds the JSON in an answer that may have words or a code fence around it. */
export function findJson(s: string): unknown {
  const t = s.trim(), fence = t.match(/```(?:json)?\s*\n([\s\S]*?)```/i)?.[1], from = t.indexOf('{'), to = t.lastIndexOf('}')
  for (const x of [t, fence, from >= 0 && to > from ? t.slice(from, to + 1) : null]) if (x) for (const y of [x, x.replace(/[\u201c\u201d]/g, '"').replace(/,\s*([}\]])/g, '$1')]) try { const v = JSON.parse(y); if (v && typeof v === 'object') return v } catch { /* try the next */ }
  throw fail(from < 0 ? 'No family data was found in this text. Paste the whole block that the AI wrote, beginning with {.' : 'The data is incomplete or damaged. Ask the AI to write the whole block again.')
}
const SEX: Record<string, 'M' | 'F'> = { m: 'M', male: 'M', man: 'M', f: 'F', female: 'F', woman: 'F' }
/** Reads a family in the format described at /developers. Small slips are put right, and everything that is left out is said. */
export function readFamily(input: unknown): Incoming {
  const b = (typeof input === 'string' ? findJson(input) : input) as any, notes: string[] = []
  if (!b || typeof b !== 'object' || !Array.isArray(b.people) || !b.people.length) throw fail('A list named "people" is required, with at least one person who has an "id" and a "name"')
  if (b.people.length > MOST) throw fail(`Up to ${MOST.toLocaleString('en')} people can be sent at once. A larger family can be added as a GEDCOM file at https://thehumantree.org/add`)
  const all = text(b.source, 300), people: Reading['people'] = [], more = new Map<string, Partial<TreePerson>>()
  b.people.forEach((p: any, i: number) => {
    const id = text(p?.id ?? p?.key, 60), name = text(p?.name, 160) ?? (p?.living === true ? NAMELESS : null)
    if (!id || !name) { notes.push(`Person ${i + 1} was left out: ${id ? 'a name is required, unless "living" is true' : 'an "id" is required'}.`); return }
    if (more.has(id)) { notes.push(`The id "${id}" is used more than once. Only the first person with it was kept.`); return }
    const place = Number(p.humanTreeId ?? p.existing), years = (k: string) => text(p[k], 60)
    more.set(id, { description: text(p.description ?? p.notes, 600), cite: text(p.source, 300) ?? all, existing: Number.isInteger(place) && place > 0 ? place : undefined })
    const unsure = (Array.isArray(p.unsure) ? p.unsure : []).map((u: any) => (typeof u === 'string' ? { field: u, why: 'Marked as uncertain' } : { field: u?.field, why: text(u?.why, 140) ?? 'Marked as uncertain' })).filter((u: any) => FIELDS.includes(u.field))
    people.push({ id, name, sex: SEX[String(p.sex ?? '').toLowerCase()] ?? 'U', birthDate: years('birthDate'), deathDate: years('deathDate'), birthPlace: text(p.birthPlace), deathPlace: text(p.deathPlace), occupation: text(p.occupation), deceased: p.deceased === true, document: 0, page: null, quote: '', unsure })
  })
  if (!people.length) throw fail('Nobody could be read. Each person needs an "id" and a "name".')
  const relations: Reading['relations'] = [], siblings: [string, string][] = [], list = Array.isArray(b.relations) ? b.relations : []
  if (list.length > MOST * 4) throw fail('Too many relationships were sent')
  for (const l of list) {
    const type = String(l?.type ?? '').toLowerCase(), a = text(l?.a, 60), z = text(l?.b, 60), gone = [a, z].find(x => !x || !more.has(x))
    if (gone !== undefined) { notes.push(`A relationship was left out, because nobody has the id "${gone ?? ''}".`); continue }
    if (type === 'parent') relations.push({ type, a: a!, b: z! }); else if (type === 'child') relations.push({ type: 'parent', a: z!, b: a! }); else if (['spouse', 'partner', 'married'].includes(type)) relations.push({ type: 'spouse', a: a!, b: z! })
    else if (type === 'sibling') siblings.push([a!, z!]); else notes.push(`A relationship of the type "${type.slice(0, 30)}" was left out. Use "parent" or "spouse".`)
  }
  // brothers and sisters are recorded through the parents they share
  for (const [a, z] of siblings) {
    const up = (k: string) => relations.filter(l => l.type === 'parent' && l.b === k).map(l => l.a), x = up(a), y = up(z)
    if (x.length && !y.length) for (const p of x) relations.push({ type: 'parent', a: p, b: z }); else if (y.length && !x.length) for (const p of y) relations.push({ type: 'parent', a: p, b: a })
    else if (!x.length) notes.push(`The siblings "${a}" and "${z}" are not joined. Add at least one of their parents.`)
  }
  const me = text(b.me ?? b.writer, 60); if (me && !more.has(me)) notes.push(`Nobody has the id "${me}" given for "me".`)
  const tree = toDraft({ title: text(b.title, 120) ?? '', people, relations, writer: me, unread: null }, 0)
  for (const p of tree.people) { const x = more.get(p.key)!; if (x.description) p.description = x.description; if (x.cite) p.cite = x.cite; if (x.existing) p.existing = x.existing; if (!p.unsure?.length) delete p.unsure }
  return { tree, notes: [...new Set(notes)].slice(0, 40) }
}
/** What to check, in words, for the person's AI to pass on. */
export const doubts = (d: Draft) => d.people.flatMap(p => (p.unsure ?? []).map(u => `${p.name}, ${({ birthDate: 'birth date', deathDate: 'death date', birthPlace: 'birthplace', deathPlace: 'place of death' } as Record<string, string>)[u.field] ?? u.field}: ${u.why}`))
export const alone = (d: Draft) => (d.people.length < 2 ? [] : d.people.filter(p => { const k = kin(d, p.key); return !k.parents.length && !k.children.length && !k.spouses.length }).map(p => p.name))
export const unseen = (d: Draft) => d.people.filter(p => !p.existing && concealed(p)).length
/** Turns a reading into a draft and marks everything that does not add up, so nothing doubtful passes silently. */
export function toDraft(r: Reading, documents: number): Draft {
  const people = new Map<string, TreePerson>()
  for (const p of r.people) {
    const name = p.name.trim().slice(0, 160); if (!name || people.has(p.id)) continue
    const unsure = p.unsure.map(u => ({ field: u.field, why: u.why.slice(0, 140) })), doubt = (field: 'birthDate' | 'deathDate', why: string) => { if (!unsure.some(u => u.field === field)) unsure.push({ field, why }) }
    for (const k of ['birthDate', 'deathDate'] as const) { const d = readDate(p[k]); if (d.choices) doubt(k, 'Day and month could be swapped'); else if (d.error) doubt(k, 'The date is incomplete or unclear') }
    const b = yearOf(readDate(p.birthDate).value), d = yearOf(readDate(p.deathDate).value); if (b != null && d != null && (d < b || d - b > 110)) doubt('deathDate', d < b ? 'The death date is before the birth date' : `The dates give an age of ${d - b}`)
    people.set(p.id, { key: p.id, name, sex: p.sex, birthDate: p.birthDate ?? '', deathDate: p.deathDate ?? '', birthPlace: p.birthPlace ?? '', deathPlace: p.deathPlace ?? '', occupation: p.occupation ?? '', deceased: p.deceased || undefined, unsure, source: p.document >= 1 && p.document <= documents ? { file: Math.floor(p.document) - 1, page: p.page, quote: p.quote.slice(0, 240) } : undefined })
  }
  const links: TreeLink[] = [], born = (k: string) => yearOf(readDate(people.get(k)!.birthDate).value)
  for (const l of r.relations) {
    const type = l.type === 'parent' ? 'P' : 'S'; if (l.a === l.b || !people.has(l.a) || !people.has(l.b) || links.some(x => x.type === type && ((x.a === l.a && x.b === l.b) || (type === 'S' && x.a === l.b && x.b === l.a)))) continue
    const child = people.get(l.b)!; if (type === 'P') {
      if (loops(links, l.a, l.b) || links.filter(x => x.type === 'P' && x.b === l.b).length >= 2) { child.unsure!.push({ field: 'relatives', why: `${people.get(l.a)!.name} was also read as a parent` }); continue }
      const a = born(l.a), b = born(l.b); if (a != null && b != null && (b - a < 11 || b - a > 90)) child.unsure!.push({ field: 'relatives', why: `The dates conflict with those of ${people.get(l.a)!.name}` })
    }
    links.push({ type, a: l.a, b: l.b })
  }
  return { title: r.title.trim().slice(0, 120) || 'Family tree', people: [...people.values()], links, me: r.writer && people.has(r.writer) ? r.writer : undefined, unread: r.unread }
}
