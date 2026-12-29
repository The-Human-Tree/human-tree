import { readDate, yearOf } from './dates.ts'
import { kin, lookup, NAMELESS, type Draft, type TreePerson } from './tree.ts'
export type Fact = { value: string; text: string }
const year = (d?: string | null) => yearOf(readDate(d).value)
/** What a family's own details say about it. Worked out in the browser, so nothing is sent anywhere. */
export function facts(d: Draft): Fact[] {
  const out: Fact[] = [], at = lookup(d)
  const deep = new Map<string, number>(), depth = (k: string, seen: string[] = []): number => { if (deep.has(k)) return deep.get(k)!; if (seen.includes(k) || seen.length > 60) return 0; const v = 1 + Math.max(0, ...kin(d, k).parents.map(p => depth(p, [...seen, k]))); deep.set(k, v); return v }
  const generations = Math.max(0, ...d.people.map(p => depth(p.key))), born = d.people.map(p => year(p.birthDate)).filter((x): x is number => x != null)
  if (generations > 1) out.push({ value: `${generations} generations`, text: born.length > 1 ? `Born ${Math.min(...born)} to ${Math.max(...born)}` : 'In one line' })
  const age = (p: TreePerson) => { const b = readDate(p.birthDate).value, e = readDate(p.deathDate).value, x = yearOf(b), y = yearOf(e); if (x == null || y == null || /about/.test(`${b}${e}`)) return 0; const full = b!.length === 10 && e!.length === 10; return full ? y - x - (e!.slice(5) < b!.slice(5) ? 1 : 0) : y - x }
  const old = d.people.map(p => ({ p, a: age(p) })).filter(x => x.p.name !== NAMELESS && x.a >= 70 && x.a <= 115).sort((a, b) => b.a - a.a)[0]; if (old) out.push({ value: `${old.a} years`, text: `${old.p.name}, the longest life` })
  const most = d.people.filter(p => p.name !== NAMELESS).map(p => ({ p, c: kin(d, p.key).children.length })).sort((a, b) => b.c - a.c)[0]; if (most?.c >= 3) { const other = kin(d, most.p.key).spouses.map(k => at.get(k)).find(s => s && kin(d, s.key).children.length === most.c); out.push({ value: `${most.c} children`, text: [most.p.name, other?.name !== NAMELESS && other?.name].filter(Boolean).join(' and ') }) }
  const names = new Map<string, number>(); for (const p of d.people) if (p.name !== NAMELESS) { const w = p.name.trim().split(/\s+/); if (w.length > 1 && w[0].length > 2) names.set(w[0], (names.get(w[0]) ?? 0) + 1) }
  const common = [...names].sort((a, b) => b[1] - a[1])[0]; if (common?.[1] >= 3) out.push({ value: common[0], text: `The most common first name, ${common[1]} people` })
  const places = [...new Set(d.people.map(p => p.birthPlace?.split(',')[0].trim()).filter(Boolean))]; if (places.length >= 3) out.push({ value: `${places.length} birthplaces`, text: places.slice(0, 3).join(', ') + (places.length > 3 ? ' and more' : '') })
  return out
}
