import ARCHIVES from './archives.json' with { type: 'json' }
/** Every source the tree draws on, in one place: used by the pages, the open API and the credits. Each person and each family link names one of these. */
export type Source = { name: string; license: string; licenseUrl: string; url: string; about: string; /** The original record, from the number the source gave it. */ record?: (id: string) => string }
const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/', BYSA = 'https://creativecommons.org/licenses/by-sa/4.0/', BY = 'https://creativecommons.org/licenses/by/4.0/'
/** Records at Open Archives are kept as type:archive:number, such as bso:zar:0c0b…, and shown with the name of the archive. */
const TYPES: Record<string, string> = { bsg: 'Birth record', dtb_d: 'Baptism record', bsh: 'Marriage record', bso: 'Death record' }
const parse = (x: string) => x.match(/^(bsg|dtb_d|bsh|bso):([a-z0-9]{2,5}):([^:]+)/)
const recordUrl = (x: string) => { const m = parse(x); return m && `https://www.openarchieven.nl/${m[2]}:${m[3]}` }
/** Entries in Swedish registers are kept as kind:number:scan:parish:volume:page, where any part after the number can be empty or left off. A scan is shown on the website of the Swedish National Archives. */
const SWEDEN = 'https://sok.riksarkivet.se/data-api/nedladdningsbara-datamangder/fodelse-vigsel-och-dodbocker', REGISTERS: Record<string, [string, string]> = { seb: ['Birth', 'fodelse-och-dopregister'], sew: ['Marriage', 'lysnings-och-vigselregister'], sed: ['Death', 'dod-och-begravningsregister'] }
const swedish = (x: string) => { const m = x.match(/^(seb|sew|sed):(\w+)(?::([^:]*))?(?::([^:]*))?(?::([^:]*))?(?::([^:]*))?$/); if (!m) return null; const [, kind, id, scan, parish, volume, page] = m, [name, set] = REGISTERS[kind]
  return [`${name} register`, parish && `${parish} parish`, 'Swedish National Archives', volume, page && `page ${page}`, `entry ${id}`, scan ? `https://sok.riksarkivet.se/bildvisning/${scan}` : `${SWEDEN}/${set}`].filter(Boolean).join(', ') }
/** A citation in words. Several are divided by " | ". */
export const citation = (raw?: string | null) => raw?.split(' | ').map(x => { const s = swedish(x); if (s) return s; const m = parse(x); return m ? `${TYPES[m[1]]}, ${(ARCHIVES as Record<string, string>)[m[2]] ?? m[2]}, ${recordUrl(x)}` : x }).join(' | ') ?? null
/** All the records behind a person: the one that gave the entry its number, and any others. */
export const citations = (source: string, id?: string | null, cite?: string | null) => citation(source === 'records' && id ? [id, cite].filter(Boolean).join(' | ') : cite)
/** The record behind a family link. A link made from a child's own record does not repeat it. */
export const linkCitation = (l: { type: string; source: string; cite?: string | null }, child?: { source: string; ext_id?: string | null; cite?: string | null }) => citation(l.cite ?? (l.type !== 'P' || l.source !== child?.source ? null : l.source === 'records' ? child.ext_id : l.source === 'sweden' ? child.cite?.split(' | ')[0] : null))
export const SOURCES: Record<string, Source> = {
  wikidata: { name: 'Wikidata', license: 'CC0', licenseUrl: CC0, url: 'https://www.wikidata.org', about: 'Notable people and their relatives, from a free knowledge base operated by the Wikimedia Foundation', record: id => `https://www.wikidata.org/wiki/${id}` },
  openarchives: { name: 'Open Archives', license: 'CC BY-SA 4.0', licenseUrl: BYSA, url: 'https://www.openarchieven.nl', about: 'Dutch civil records of births, marriages and deaths, matched by a program into families', record: id => `https://www.openarchieven.nl/id/reconstruction_${id}` },
  records: { name: 'Open Archives records', license: 'CC BY 4.0', licenseUrl: BY, url: 'https://www.openarchieven.nl/exports/csv/', about: 'Dutch and Belgian records of births, baptisms, marriages and deaths, 1600–1960, joined to families by Human Tree', record: id => recordUrl(id) ?? 'https://www.openarchieven.nl' },
  suriname: { name: 'Historical Database of Suriname and the Caribbean', license: 'CC BY-SA 4.0', licenseUrl: BYSA, url: 'https://www.ru.nl/en/research/research-projects/historical-database-of-suriname-and-the-caribbean', about: 'People in the slave and emancipation registers of Suriname (1830–1863) and in its birth and death certificates (1828–1915), joined into families for Human Tree', record: id => `https://doi.org/10.34894/${id.startsWith('sr-slave') ? 'GCBFGN' : id.startsWith('sr-birth') ? 'C1JFVN' : 'YXUN2V'}` },
  sweden: { name: 'Swedish National Archives', license: 'CC0', licenseUrl: CC0, url: SWEDEN, about: 'Entries in the birth, marriage and death registers of parishes in southern Sweden, Jämtland and Västernorrland, 1600s–1914, joined into families for Human Tree', record: id => `${SWEDEN}/${REGISTERS[/^[gw]/.test(id) ? 'sew' : 'seb'][1]}` },
  gnd: { name: 'German National Library', license: 'CC0', licenseUrl: CC0, url: 'https://www.dnb.de/EN/Professionell/Standardisierung/GND/gnd_node.html', about: 'Authors, artists, scholars, nobles and their relatives, from the Integrated Authority File (GND) that libraries in German-speaking countries keep together', record: id => `https://d-nb.info/${id.replace(':', '/')}` },
  community: { name: 'Human Tree contributors', license: 'CC BY-SA 4.0', licenseUrl: BYSA, url: 'https://thehumantree.org/changes', about: 'Families and corrections added by people who use the site' },
}
export const recordOf = (source: string, id?: string | null) => (id && !id.startsWith('removed-') ? SOURCES[source]?.record?.(id) ?? null : null)
