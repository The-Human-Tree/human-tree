import { kin, living, lookup, NAMELESS, years, type Draft, type TreePerson } from './tree.ts'
export type Step = { key: string; /** What to find out. */ ask: string; /** What would answer it. */ how: string }
/** What to find out next, so that a family of any size has a way forward: first the parents of the nearest ancestors that have none, and years for those who have died. */
export function next(d: Draft, most = 4): Step[] {
  const at = lookup(d), up = new Map<string, number>(); let f = d.me && at.has(d.me) ? [d.me] : []
  for (let n = 0; f.length && n < 40; n++) { const nx: string[] = []; for (const k of f) if (!up.has(k)) { up.set(k, n); nx.push(...kin(d, k).parents) } f = nx }
  const line: [TreePerson, number][] = up.size > 1 || (up.size && d.people.length < 2) ? [...up].map(([k, n]) => [at.get(k)!, n]) : d.people.map(p => [p, 0]), out: Step[] = []
  const kids = (p: TreePerson) => kin(d, p.key).children.map(k => at.get(k)!).filter(x => x.name !== NAMELESS), call = (p: TreePerson) => (p.key === d.me ? 'you' : p.name !== NAMELESS ? p.name : kids(p)[0] ? `the ${p.sex === 'F' ? 'mother' : p.sex === 'M' ? 'father' : 'parent'} of ${kids(p)[0].name}` : p.sex === 'F' ? 'your mother' : p.sex === 'M' ? 'your father' : 'your parent')
  for (const [p] of line.sort((a, b) => a[1] - b[1])) {
    if (p.existing) continue; const y = years(p), town = p.birthPlace?.split(',')[0].trim(), parents = kin(d, p.key).parents.length, who = call(p)
    if (!living(p) && y.birthYear == null) out.push({ key: p.key, ask: `Roughly when was ${who} born?`, how: 'A rough year is enough to compare someone with public records.' })
    if (parents < 2) out.push({ key: p.key, ask: parents ? `Who was the other parent of ${who}?` : `Who were the parents of ${who}?`, how: town ? `A birth or marriage record from ${town} usually names them.` : `Where ${who} ${who === 'you' ? 'were' : 'was'} born shows which records to look in.` })
  }
  // questions about the same person count once, so the list reaches both sides of the family
  const seen = new Set<string>(); return [...out.filter(s => !seen.has(s.key) && seen.add(s.key)), ...out.filter((s, i) => out.findIndex(x => x.key === s.key) !== i)].slice(0, most)
}
