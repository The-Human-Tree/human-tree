export type GedPerson = { key: string; name: string; sex: 'M' | 'F' | 'U'; birthDate: string | null; birthYear: number | null; birthPlace: string | null; deathDate: string | null; deathYear: number | null; deathPlace: string | null; deceased: boolean; occupation: string | null }
export type Gedcom = { people: GedPerson[]; links: { type: 'P' | 'S'; a: string; b: string }[] }
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
export function gedDate(s: string): { date: string | null; year: number | null } {
  const bc = /B\.?C/i.test(s), approx = /\b(ABT|EST|CAL|BEF|AFT|BET|FROM|TO)\b/i.test(s)
  const m = s.toUpperCase().match(/(?:(\d{1,2})\s+)?(?:(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s+)?(\d{3,4})(?!\d)/)
  if (!m) return { date: null, year: null }
  const year = +m[3] * (bc ? -1 : 1), mo = m[2] ? String(MON.indexOf(m[2]) + 1).padStart(2, '0') : null
  if (approx) return { date: `about ${year}`, year }
  return { date: mo ? (m[1] ? `${m[3].padStart(4, '0')}-${mo}-${m[1].padStart(2, '0')}` : `${m[3].padStart(4, '0')}-${mo}`) : String(year), year }
}
export function parseGedcom(text: string): Gedcom {
  type Node = { tag: string; val: string; kids: Node[] }
  const recs: { id: string; node: Node }[] = []; let stack: Node[] = []
  for (const line of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const m = line.match(/^\s*(\d+)\s+(?:(@[^@]+@)\s+)?([A-Za-z0-9_]+)(?: (.*))?$/); if (!m) continue
    const lv = +m[1], node: Node = { tag: m[3].toUpperCase(), val: (m[4] ?? '').trim(), kids: [] }
    if (lv === 0) { recs.push({ id: m[2] ?? '', node }); stack = [node] } else { stack.length = Math.min(stack.length, lv); stack.at(-1)?.kids.push(node); stack.push(node) }
  }
  if (!recs.some(r => r.node.tag === 'INDI')) throw new Error('The file contains no people or is not in GEDCOM format.')
  const get = (n: Node | undefined, t: string) => n?.kids.find(k => k.tag === t)
  const people = recs.filter(r => r.node.tag === 'INDI').map(({ id, node }): GedPerson => {
    const b = get(node, 'BIRT') ?? get(node, 'CHR') ?? get(node, 'BAPM'), d = get(node, 'DEAT') ?? get(node, 'BURI'), nm = get(node, 'NAME')
    const bd = gedDate(get(b, 'DATE')?.val ?? ''), dd = gedDate(get(d, 'DATE')?.val ?? ''), sx = get(node, 'SEX')?.val.toUpperCase()
    return {
      key: id, name: (nm?.val ?? '').replace(/\//g, ' ').replace(/\s+/g, ' ').trim() || 'Unknown', sex: sx === 'M' || sx === 'F' ? sx : 'U',
      birthDate: bd.date, birthYear: bd.year, birthPlace: get(b, 'PLAC')?.val || null, deathDate: dd.date, deathYear: dd.year, deathPlace: get(d, 'PLAC')?.val || null,
      deceased: !!d, occupation: get(node, 'OCCU')?.val || null,
    }
  })
  const known = new Set(people.map(p => p.key)), links: Gedcom['links'] = []
  for (const { node } of recs) if (node.tag === 'FAM') {
    const sp = node.kids.filter(k => k.tag === 'HUSB' || k.tag === 'WIFE').map(k => k.val).filter(k => known.has(k))
    if (sp.length === 2) links.push({ type: 'S', a: sp[0], b: sp[1] })
    for (const c of node.kids) if (c.tag === 'CHIL' && known.has(c.val)) for (const p of sp) links.push({ type: 'P', a: p, b: c.val })
  }
  return { people, links }
}
