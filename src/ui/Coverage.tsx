import rows from '../start/coverage.json'
import { n } from '../lib.ts'
const NAMES: Record<number, string> = { 500: 'Before 501', 1000: '501–1000', 1300: '1001–1300', 1500: '1301–1500', 1600: '1501–1600', 1700: '1601–1700', 1800: '1701–1800', 1900: '1801–1900', 2100: 'After 1900' }
const SOURCES = [['wikidata', 'Wikidata'], ['openarchives', 'Open Archives families'], ['records', 'Open Archives records'], ['suriname', 'Suriname'], ['sweden', 'Sweden'], ['gnd', 'German National Library']] as const
/** How many people each source has from each period. Bars show the share of that source, so that a small source can be read as easily as a large one. */
export function Coverage() {
  const all = Object.fromEntries(SOURCES.map(([k]) => [k, rows.reduce((t, r) => t + r[k], 0)]))
  return <table className="coverage"><caption>People in each source, by the period in which they lived. The bars show each period’s share of the source.</caption>
    <thead><tr><th scope="col">Period</th>{SOURCES.map(([k, name]) => <th key={k} scope="col">{name}</th>)}</tr></thead>
    <tbody>{rows.map(r => <tr key={r.upto}><th scope="row">{NAMES[r.upto]}</th>{SOURCES.map(([k]) => { const share = (100 * r[k]) / all[k]; return <td key={k} title={`${share < 1 ? 'Less than 1' : Math.round(share)}% of this source`}>{r[k] > 0 && <i aria-hidden="true" style={{ width: `${share * 0.9}%` }} />}<span>{n(r[k])}</span></td> })}</tr>)}</tbody></table>
}
