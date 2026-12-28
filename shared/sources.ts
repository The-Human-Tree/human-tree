/** Every source the tree draws on, in one place: used by the pages, the open API and the credits. Each person and each family link names one of these. */
export type Source = { name: string; license: string; licenseUrl: string; url: string; about: string; /** The original record, from the number the source gave it. */ record?: (id: string) => string }
const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/', BYSA = 'https://creativecommons.org/licenses/by-sa/4.0/'
export const SOURCES: Record<string, Source> = {
  wikidata: { name: 'Wikidata', license: 'CC0', licenseUrl: CC0, url: 'https://www.wikidata.org', about: 'Notable people and their relatives, from a free knowledge base operated by the Wikimedia Foundation', record: id => `https://www.wikidata.org/wiki/${id}` },
  openarchives: { name: 'Open Archives', license: 'CC BY-SA 4.0', licenseUrl: BYSA, url: 'https://www.openarchieven.nl', about: 'Dutch civil records of births, marriages and deaths, matched by a program into families', record: id => `https://www.openarchieven.nl/id/reconstruction_${id}` },
  suriname: { name: 'Historical Database of Suriname and the Caribbean', license: 'CC BY-SA 4.0', licenseUrl: BYSA, url: 'https://www.ru.nl/en/research/research-projects/historical-database-of-suriname-and-the-caribbean', about: 'People in the slave and emancipation registers of Suriname (1830–1863) and in its birth and death certificates (1828–1915), joined into families for Human Tree', record: id => `https://doi.org/10.34894/${id.startsWith('sr-slave') ? 'GCBFGN' : id.startsWith('sr-birth') ? 'C1JFVN' : 'YXUN2V'}` },
  community: { name: 'Human Tree contributors', license: 'CC BY-SA 4.0', licenseUrl: BYSA, url: 'https://thehumantree.org/changes', about: 'Families and corrections added by people who use the site' },
}
export const recordOf = (source: string, id?: string | null) => (id && !id.startsWith('removed-') ? SOURCES[source]?.record?.(id) ?? null : null)
