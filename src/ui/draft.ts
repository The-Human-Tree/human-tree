import { date } from '../lib.ts'
import { dateText, problems, type Form, type Problems } from './form.tsx'
import { readDate, yearOf } from '../../shared/dates.ts'
import { concealed, kin, living, lookup, type Draft, type TreePerson } from '../../shared/tree.ts'
/** Trees that are still being worked on stay in this browser, one per saved tree and one for a new tree. */
const KEY = (id?: number) => `human-tree-upload${id ? `-${id}` : ''}`
export const loadDraft = (id?: number): Draft | null => { try { const d = JSON.parse(localStorage.getItem(KEY(id)) ?? 'null'); return d?.people?.length ? d : null } catch { return null } }
export const keepDraft = (d: Draft | null, id?: number) => { if (!d) return localStorage.removeItem(KEY(id)); try { localStorage.setItem(KEY(id), JSON.stringify(d)) } catch { /* too large for the browser's storage: it stays open in this tab */ } }
/** Stored dates back to text a person would type. */
export const asTyped = (d: Draft): Draft => ({ ...d, people: d.people.map(p => ({ ...p, birthDate: dateText(p.birthDate), deathDate: dateText(p.deathDate) })) })
/** A tree sent by an AI, whose dates may be in either form. */
export const arrived = (d: Draft, sent?: string): Draft => { const t = (v?: string | null) => { const x = readDate(v).value; return x ? dateText(x) : v ?? '' }; return { ...d, sent, people: d.people.map(p => ({ ...p, birthDate: t(p.birthDate), deathDate: t(p.deathDate) })) } }
/** The code in a link that an AI gave someone. It comes after the # so that it is never sent with the address of the page. */
export const codeOf = (hash: string) => hash.match(/^#draft=([\w-]+)/)?.[1] ?? null
export async function received(code: string, method: 'GET' | 'DELETE' = 'GET') { const r = await fetch('/api/drafts', { method, headers: { 'x-draft': code } }), j = await r.json().catch(() => null); if (!r.ok) throw new Error(j?.error ?? 'The server is not responding. Try again in a few seconds.'); return j }
export const form = (p: TreePerson): Form => ({ name: p.name, sex: p.sex, birthDate: p.birthDate ?? '', deathDate: p.deathDate ?? '', birthPlace: p.birthPlace ?? '', deathPlace: p.deathPlace ?? '', occupation: p.occupation ?? '', description: p.description ?? '', cite: p.cite ?? '', deceased: p.deceased })
const born = (p: TreePerson) => yearOf(readDate(p.birthDate).value)
export function wrongs(d: Draft, p: TreePerson): Problems {
  if (p.existing) return {}
  const k = kin(d, p.key), by = lookup(d), near = (x: string) => ({ name: by.get(x)?.name ?? '', year: by.get(x) ? born(by.get(x)!) : null })
  const kids = k.children.map(near).filter(x => x.year != null).sort((a, b) => a.year! - b.year!)
  return problems(form(p), { child: kids[0], parents: k.parents.map(near) })
}
export const SHORT: Record<string, string> = { name: 'Name required', birthDate: 'Check birth', deathDate: 'Check death', birthPlace: 'Check birthplace', deathPlace: 'Check death', occupation: 'Check occupation', sex: 'Check sex', relatives: 'Check relatives' }
export const FIELD: Record<string, string> = { name: 'Name', sex: 'Sex', birthDate: 'Birth date', deathDate: 'Death date', birthPlace: 'Birthplace', deathPlace: 'Place of death', occupation: 'Occupation', relatives: 'Relatives' }
/** What someone's box says under the name. */
export function when(p: TreePerson) {
  const b = readDate(p.birthDate).value, d = readDate(p.deathDate).value, y = (v: string) => (v.startsWith('about') ? 'c. ' : '') + Math.abs(yearOf(v)!) + (yearOf(v)! < 0 ? ' BC' : '')
  return b && d ? `${y(b)} – ${y(d)}` : b ? `Born ${y(b)}` : d ? `Died ${y(d)}` : p.birthDate ? `Born ${p.birthDate}` : 'Dates unknown'
}
/** One line with everything other people would read about someone. */
export function shown(p: TreePerson) {
  if (concealed(p)) return living(p) ? 'Hidden because this person may be living' : 'Hidden by you'
  const b = readDate(p.birthDate).value, d = readDate(p.deathDate).value, at = (t: string, v: string | null | undefined, place?: string | null) => (v || place ? `${t} ${[v && date(v), place].filter(Boolean).join(', ')}` : '')
  return [at('Born', b, p.birthPlace), at('Died', d, p.deathPlace), p.occupation, p.description, p.cite && `Source: ${p.cite}`].filter(Boolean).join('. ') || 'Name only'
}
