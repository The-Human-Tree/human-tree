# Where the records come from

Every person has a `source`, and every link has its own. `shared/sources.ts` lists them, with their licenses and the address of the original record. `cite` names the records behind a person or a link: a certificate, a page of a register, or what a contributor wrote.

## In the tree

| Source | Set | License | Loaded | People | How it was made |
| --- | --- | --- | --- | --- | --- |
| `wikidata` | [Wikidata](https://www.wikidata.org), refreshed daily | CC0 | December 2026 | 2,159,771 | `scripts/01-fetch-wikidata.sh` |
| `openarchives` | [Open Archives](https://www.openarchieven.nl) person reconstructions | CC BY-SA 4.0 | December 2026 | 8,837,648 | [scripts/dutch](../scripts/dutch/README.md) |
| `records` | [Records at Open Archives](https://www.openarchieven.nl/exports/csv/) from 211 Dutch and Belgian archives. `shared/archives.json` lists them | CC BY 4.0 | 28 December 2026 | 6,881,269 | [scripts/archives](../scripts/archives/README.md) |
| `suriname` | Historical Database of Suriname and the Caribbean: [registers](https://doi.org/10.34894/GCBFGN), [births](https://doi.org/10.34894/C1JFVN), [deaths](https://doi.org/10.34894/YXUN2V) | CC BY-SA 4.0 | 28 December 2026 | 171,336 | [scripts/suriname](../scripts/suriname/README.md) |
| `sweden` | [Swedish National Archives](https://sok.riksarkivet.se/data-api/nedladdningsbara-datamangder/fodelse-vigsel-och-dodbocker), registers of births to 1914, marriages to 1929 and deaths to 1951, mostly from the Demographic Database for Southern Sweden | CC0 | 28 December 2026 | 2,497,660 | [scripts/sweden](../scripts/sweden/README.md) |
| `gnd` | [German National Library](https://data.dnb.de/opendata/), Integrated Authority File (GND) of 13 October 2026 | CC0 | 28 December 2026 | 55,821 | [scripts/gnd](../scripts/gnd/README.md) |

Some people are in more than one source. On 28 December 2026, 28,629 records of the same people were [merged](../scripts/duplicates/README.md). A merged entry shows all of its sources.

The records behind a person with the source `openarchives` are listed on their page at Open Archives, which each entry links to. A date of birth or death that was added later from a record has that record in `cite`. An entry with the source `records` names and links each of its records, with the archive that holds it.

## Looked at and not used

| Set | Why |
| --- | --- |
| Link-Lives (Denmark) | The guide to the data says: "You may not use data in any commercial activity". It also doesn't allow the parish registers to be downloaded as a whole |
| United States census of 1900, Black Americans born before emancipation ([Harvard Dataverse](https://doi.org/10.7910/DVN/JSHPJT)) | The article that presents it gives the license as CC BY-NC-SA 4.0, which excludes commercial use |
| Census of 1910 (Norway) | It was published under CC BY 3.0 NO, but the open download has been withdrawn, and the archive's site doesn't admit automated programs. A copy from the archive itself could be used |
| China Biographical Database | CC BY-NC-SA 4.0, which excludes commercial use |
| [Enslaved.org](https://enslaved.org), 731,500 people | No license for the whole set was found on the site. Its journal has published datasets under licenses that exclude commercial use |
| Icelandic censuses | No license or download was found |
| Irish censuses of 1901 and 1911 | No open license was found |
| Free UK Genealogy | Not released as a whole under an open license |
| United States census of 1950 | Many of the people in it may be living |
| WikiTree, Geni, FamilySearch | Their terms don't allow it |

These were checked on 28 December 2026. If the terms have changed, or you know somebody at one of them, [suggest it again](sources.md).
