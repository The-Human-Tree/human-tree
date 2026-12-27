/** Reads a date the way people write them. Stored form: 1884, 1884-03, 1884-03-09, "about 1884", years BC negative. */
export type DateRead = { value: string | null; choices?: undefined; error?: undefined } | { choices: [string, string]; value?: undefined; error?: undefined } | { error: string; value?: undefined; choices?: undefined }
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const month = (s: string) => (s.length < 3 ? 0 : MONTHS.findIndex(m => m.startsWith(s === 'sept' ? 'sep' : s)) + 1)
const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, '0')
const bad = (error: string): DateRead => ({ error })
const UNKNOWN = 'Date not recognized. Examples: 1884, March 1884, 9 March 1884.'
export const yearOf = (d?: string | null) => { const m = d?.match(/^(?:about )?(-?\d{1,4})/); return m ? +m[1] : null }
export function readDate(text: unknown, now = new Date()): DateRead {
  let s = String(text ?? '').trim().toLowerCase().replace(/,/g, ' ').replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/\s+/g, ' ').trim()
  if (!s) return { value: null }
  let about = false, bc = false, ad = false
  s = s.replace(/^(about|abt\.?|around|circa|approx\.?|ca?\.?|~)\s*(?=\S)/, () => { about = true; return '' })
  s = s.replace(/\s*(bce?|b\.c\.(e\.)?)$/, () => { bc = true; return '' }).replace(/^(ad|a\.d\.)\s*|\s*(ad|a\.d\.|ce)$/, () => { ad = true; return '' })
  s = s.replace(/^(\d{3}0)s$/, (_, y) => { about = true; return y })
  let y: number, m = 0, d = 0, x: RegExpMatchArray | null
  const make = (y: number, m: number, d: number): DateRead => {
    if (bc) y = -Math.abs(y); if (!y) return bad(UNKNOWN)
    if (m < 0 || m > 12 || (d && !m)) return bad(UNKNOWN)
    if (d) { const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0, last = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; if (d > last) return bad(`${MONTHS[m - 1][0].toUpperCase()}${MONTHS[m - 1].slice(1)}${m === 2 ? ` ${y}` : ''} has ${last} days.`) }
    if (y > now.getFullYear() || (y === now.getFullYear() && (m > now.getMonth() + 1 || (m === now.getMonth() + 1 && d > now.getDate())))) return bad('This date is in the future.')
    if (about) return { value: `about ${y}` }
    return { value: m ? `${y < 0 ? '-' : ''}${pad(y, 4)}-${pad(m)}${d ? `-${pad(d)}` : ''}` : String(y) }
  }
  if ((x = s.match(/^(-?)(\d{1,4})$/))) return x[2].length < 3 && !bc && !ad && !x[1] ? bad('Enter all four digits of the year.') : make(+(x[1] + +x[2]), 0, 0)
  if ((x = s.match(/^(-?\d{4})[-/. ](\d{1,2})(?:[-/. ](\d{1,2}))?$/)) || (x = s.match(/^(\d{4})(\d\d)(\d\d)$/))) return +x[2] ? make(+x[1], +x[2], +(x[3] ?? 0)) : bad(UNKNOWN)
  if ((x = s.match(/^(\d{1,2})[-/. ](\d{3,4})$/))) return +x[1] ? make(+x[2], +x[1], 0) : bad(UNKNOWN)
  if ((x = s.match(/^(\d{1,2})[-/. ]+(\d{1,2})[-/. ]+(\d{1,4})$/))) {
    if (x[3].length < 3) return bad('Enter all four digits of the year.')
    const a = +x[1], b = +x[2]; y = +x[3]; if (!a || !b) return bad(UNKNOWN)
    if (a > 12 || a === b) return make(y, b, a); if (b > 12) return make(y, a, b)
    const p = make(y, b, a), q = make(y, a, b) // day first, then month first
    return p.value && q.value && p.value !== q.value ? { choices: [p.value, q.value] } : p.value ? p : q
  }
  const w = s.split(/[-/. ]+/).filter(Boolean), at = w.findIndex(t => month(t)); if (at < 0 || w.length > 3 || w.length < 2) return bad(UNKNOWN)
  m = month(w[at]); const rest = w.filter((_, i) => i !== at); if (rest.some(t => !/^\d{1,4}$/.test(t))) return bad(UNKNOWN)
  if (rest.length === 1) return rest[0].length < 3 && !bc && !ad ? bad(at === 0 || +rest[0] <= 31 ? 'Add the year.' : 'Enter all four digits of the year.') : make(+rest[0], m, 0)
  const first = rest[0].length > 2; y = +(first ? rest[0] : rest[1]); d = +(first ? rest[1] : rest[0])
  if (!first && rest[1].length < 3 && !bc && !ad) return bad('Enter all four digits of the year.')
  return d ? make(y, m, d) : bad(UNKNOWN)
}
