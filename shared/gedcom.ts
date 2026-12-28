export type GedPerson = { key: string; name: string; sex: 'M' | 'F' | 'U'; birthDate: string | null; birthYear: number | null; birthPlace: string | null; deathDate: string | null; deathYear: number | null; deathPlace: string | null; deceased: boolean; occupation: string | null; cite: string | null }
export type Gedcom = { people: GedPerson[]; links: { type: 'P' | 'S'; a: string; b: string }[] }
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const FRENCH = ['VEND', 'BRUM', 'FRIM', 'NIVO', 'PLUV', 'VENT', 'GERM', 'FLOR', 'PRAI', 'MESS', 'THER', 'FRUC', 'COMP'], HEBREW = ['TSH', 'CSH', 'KSL', 'TVT', 'SHV', 'ADR', 'ADS', 'NSN', 'IYR', 'SVN', 'TMZ', 'AAV', 'ELL']
const DAY = 86_400_000, iso = (days: number) => { const d = new Date(days * DAY); return `${String(d.getUTCFullYear()).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}` }
/** Days from 1970 to a day of the French Republican calendar, as it was used in the years 1 to 14. */
const french = (y: number, m: number, d: number) => Date.UTC(1792, 8, 22) / DAY + (y - 1) * 365 + Math.floor(y / 4) + m * 30 + d - 1
/** Days from 1970 to the first day of a Jewish year, by the usual arithmetic rules. */
function newYear(y: number) { const months = Math.floor((235 * y - 234) / 19), parts = 12_084 + 13_753 * months; let day = months * 29 + Math.floor(parts / 25_920); if ((3 * (day + 1)) % 7 < 3) day++; return day }
const jewishStart = (y: number) => { const a = newYear(y - 1), b = newYear(y), c = newYear(y + 1); return b + (c - b === 356 ? 2 : b - a === 382 ? 1 : 0) }
function jewish(y: number, m: number, d: number) {
  const start = jewishStart(y), length = jewishStart(y + 1) - start, leap = length > 360, long = [30, length % 10 === 5 ? 30 : 29, length % 10 === 3 ? 29 : 30, 29, 30, leap ? 30 : 29, leap ? 29 : 0, 30, 29, 30, 29, 30, 29]
  // Adar in an ordinary year may be written either way
  let days = 0; for (let i = 0; i < m; i++) if (leap || i !== 5 || m !== 6) days += long[i]
  return -2_092_591 + start + days + d
}
/** Reads one GEDCOM date. Ranges become "about" their middle, and French Republican and Jewish dates are converted. Julian dates stay as they were written. */
export function gedDate(s: string): { date: string | null; year: number | null } {
  s = s.toUpperCase().replace(/\(.*$/, '').trim(); const none = { date: null, year: null }, approx = /\b(ABT|EST|CAL|BEF|AFT|BET|FROM|TO)\b/.test(s)
  const span = s.match(/^(?:BET|FROM)\s+(.+?)\s+(?:AND|TO)\s+(.+)$/)
  if (span) { const a = gedDate(span[1]).year, b = gedDate(span[2]).year, y = a != null && b != null ? Math.round((a + b) / 2) : a ?? b; return y == null ? none : { date: `about ${y || 1}`, year: y || 1 } }
  const other = s.match(/@#D(FRENCH R|HEBREW)@\s*(?:[A-Z]+\s+)??(?:(?:(\d{1,2})\s+)?([A-Z]{3,4})\s+)?(\d{1,4})\s*$/)
  if (other) {
    const fr = other[1] === 'FRENCH R', y = +other[4], m = (fr ? FRENCH : HEBREW).indexOf(other[3] ?? ''), d = +(other[2] ?? 0)
    if (!y || (other[3] && m < 0) || (fr ? y > 14 : y < 3000) || d > 30) return none
    const at = fr ? french(y, Math.max(m, 0), d || 1) : jewish(y, Math.max(m, 0), d || 1), full = iso(at), year = +full.slice(0, 4)
    return approx || (m < 0 && !d) ? { date: `about ${year}`, year } : { date: d ? full : full.slice(0, 7), year }
  }
  if (/@#D(?!GREGORIAN|JULIAN)/.test(s)) return none
  s = s.replace(/@#D[^@]*@/g, ' ')
  const bc = /B\.?\s?C/.test(s), m = s.match(bc ? /(?:(\d{1,2})\s+)?(?:(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\.?\s+)?(\d{1,4})(\/\d{2,4})?\s*B/ : /(?:(\d{1,2})\s+)?(?:(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\.?\s+)?(\d{3,4})(?!\d)(\/\d{2,4})?/)
  if (!m || !+m[3]) return none
  // 11 FEB 1731/32: the year began in March then, and is 1732 as counted now
  const y = +m[3] + (m[4] && !bc ? 1 : 0), year = bc ? -y : y, mo = m[2] ? String(MON.indexOf(m[2]) + 1).padStart(2, '0') : null
  if (approx) return { date: `about ${year}`, year }
  return { date: mo ? `${bc ? '-' : ''}${String(y).padStart(4, '0')}-${mo}${m[1] ? `-${m[1].padStart(2, '0')}` : ''}` : String(year), year }
}
/** The text of a GEDCOM file, whichever of the usual encodings it was saved in. */
export function gedText(bytes: ArrayBuffer | Uint8Array): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), as = (e: string) => new TextDecoder(e).decode(b)
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0x30 && b[1] === 0)) return as('utf-16le'); if ((b[0] === 0xfe && b[1] === 0xff) || (b[0] === 0 && b[1] === 0x30)) return as('utf-16be')
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b) } catch { return as('windows-1252') }
}
export function parseGedcom(text: string): Gedcom {
  type Node = { tag: string; val: string; kids: Node[] }
  const recs: { id: string; node: Node }[] = []; let stack: Node[] = []
  for (const line of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const m = line.match(/^\s*(\d+)\s+(?:(@[^@]+@)\s+)?([A-Za-z0-9_]+)(?: (.*))?$/); if (!m) continue
    const lv = +m[1], node: Node = { tag: m[3].toUpperCase(), val: (m[4] ?? '').trim(), kids: [] }
    if (lv === 0) { recs.push({ id: m[2] ?? '', node }); stack = [node] } else { stack.length = Math.min(stack.length, lv); const up = stack.at(-1); if (up && (node.tag === 'CONC' || node.tag === 'CONT')) up.val += (node.tag === 'CONT' ? '\n' : '') + (m[4] ?? ''); else { up?.kids.push(node); stack.push(node) } }
  }
  if (!recs.some(r => r.node.tag === 'INDI')) throw new Error('The file contains no people or is not in GEDCOM format.')
  const get = (n: Node | undefined, t: string) => n?.kids.find(k => k.tag === t)
  // the sources named for a person or for one of their events
  const titles = new Map(recs.filter(r => r.node.tag === 'SOUR').map(r => [r.id, (get(r.node, 'TITL') ?? get(r.node, 'ABBR'))?.val ?? '']))
  const cited = (n: Node) => { const all = n.kids.flatMap(k => (k.tag === 'SOUR' ? [k] : k.kids.filter(x => x.tag === 'SOUR'))).map(k => { const t = k.val.startsWith('@') ? titles.get(k.val) : k.val, pg = get(k, 'PAGE')?.val; return t ? [t, pg].filter(Boolean).join(', ') : pg ?? '' }).map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean); return [...new Set(all)].slice(0, 3).join('; ').slice(0, 300) || null }
  const people = recs.filter(r => r.node.tag === 'INDI').map(({ id, node }): GedPerson => {
    const b = get(node, 'BIRT') ?? get(node, 'CHR') ?? get(node, 'BAPM'), dead = get(node, 'DEAT'), d = dead?.val.toUpperCase() === 'N' ? undefined : dead ?? get(node, 'BURI'), nm = get(node, 'NAME')
    const bd = gedDate(get(b, 'DATE')?.val ?? ''), dd = gedDate(get(d, 'DATE')?.val ?? ''), sx = get(node, 'SEX')?.val.toUpperCase()
    return {
      key: id, name: (nm?.val || [get(nm, 'GIVN')?.val, get(nm, 'SURN')?.val].filter(Boolean).join(' ')).replace(/\//g, ' ').replace(/\s+/g, ' ').trim() || 'Unknown', sex: sx === 'M' || sx === 'F' ? sx : 'U',
      birthDate: bd.date, birthYear: bd.year, birthPlace: get(b, 'PLAC')?.val || null, deathDate: dd.date, deathYear: dd.year, deathPlace: get(d, 'PLAC')?.val || null,
      deceased: !!d, occupation: get(node, 'OCCU')?.val || null, cite: cited(node),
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
