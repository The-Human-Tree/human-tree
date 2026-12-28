# Where the records come from

Every person has a `source`, and every link has its own. `shared/sources.ts` lists them, with their licenses and the address of the original record. `cite` names the records behind a person or a link: a certificate, a page of a register, or what a contributor wrote.

## In the tree

| Source | Set | License | Loaded | People | How it was made |
| --- | --- | --- | --- | --- | --- |
| `wikidata` | [Wikidata](https://www.wikidata.org), refreshed daily | CC0 | December 2026 | 2,159,771 | `scripts/01-fetch-wikidata.sh` |
| `openarchives` | [Open Archives](https://www.openarchieven.nl) person reconstructions | CC BY-SA 4.0 | December 2026 | 8,837,648 | [scripts/dutch](../scripts/dutch/README.md) |
| `suriname` | Historical Database of Suriname and the Caribbean: [registers](https://doi.org/10.34894/GCBFGN), [births](https://doi.org/10.34894/C1JFVN), [deaths](https://doi.org/10.34894/YXUN2V) | CC BY-SA 4.0 | 28 December 2026 | 171,336 | [scripts/suriname](../scripts/suriname/README.md) |

The records behind a person from Open Archives are listed on their page there, which each entry links to.

## Looked at and not used

| Set | Why |
| --- | --- |
| Link-Lives (Denmark) | The terms don't allow the whole set to be downloaded |
| Digitalarkivet (Norway) | The site doesn't admit automated programs. The 1910 census is CC BY, so a copy from the archive itself could be used |
| China Biographical Database | Reported to be licensed for non-commercial use only |
| Irish censuses of 1901 and 1911 | No open license was found |
| Free UK Genealogy | Not released as a whole under an open license |
| United States census of 1950 | Many of the people in it may be living |
| WikiTree, Geni, FamilySearch | Their terms don't allow it |

These were checked on 28 December 2026. If the terms have changed, or you know somebody at one of them, [suggest it again](sources.md).
