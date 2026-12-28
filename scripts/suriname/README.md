# Building families from Suriname's records

Three sets of transcriptions from the [Historical Database of Suriname and the Caribbean](https://www.ru.nl/en/research/research-projects/historical-database-of-suriname-and-the-caribbean), published on DataverseNL under CC BY-SA 4.0:

| Records | Years | Cite as |
| --- | --- | --- |
| Slave and emancipation registers, version 1.1 | 1830–1863 | [doi:10.34894/GCBFGN](https://doi.org/10.34894/GCBFGN) |
| Birth certificates of Paramaribo, version 1.0 | 1828–1921 | [doi:10.34894/C1JFVN](https://doi.org/10.34894/C1JFVN) |
| Death certificates of Suriname, version 1.0 | 1845–1915 | [doi:10.34894/YXUN2V](https://doi.org/10.34894/YXUN2V) |

```bash
scripts/suriname/fetch.sh
python3 scripts/suriname/mothers.py     # needs duckdb and pandas
python3 scripts/suriname/families.py
python3 scripts/suriname/tidy.py
python3 scripts/records/plan.py suriname data/raw/suriname/new-people.csv data/raw/suriname/new-links.csv <first person> <first link> <first family> round
DATABASE_URL=... node --import tsx scripts/records/apply.ts round
```

The three numbers must be one more than the highest in use in the `person`, `link` and `person.component` columns. Loaded on 28 December 2026: 171,336 people and 143,658 links.

## How people are joined

- **Mothers in the slave registers.** The register gives the mother's first name. She is linked only if exactly one woman of that name was held at the same plantation, or by the same owner, at the same time and was 13 to 50 years older. The emancipation register of 1863 often names the mother in full. For the 10,555 people where both name her, they agree in 96.5% of cases. Where they disagree, no mother is linked. Where they agree, the link is `recorded`, otherwise `probable`.
- **Birth and death certificates.** They name the parents, so those links are `recorded`. Certificates are joined to each other, and to the registers, when the names and dates agree and nobody else fits.
- **How often chance would do the same.** With every year moved by 25, 1 to 7 births matched a death, against 10,905 with the true years, and 61 to 94 emancipated people matched a death, against 9,981. This does not test the joining of parents, whose ages are known less precisely.
- **Left out:** impossible ages (191), a second mother or father (1,708), people without a name (5,934), births after 1915 without a death, and anyone with no relative.

## What to know about the data

- The registers were kept by slaveholders and the colonial government, to control people held as property. They never name a father. About a third of the books are lost.
- Many people took a new name in 1863. The entry has the new name, and its description gives the earlier one.
- Occupations are as written, in Dutch. Words for race in them were replaced by the kind of work, such as field worker.
- A certificate's number, such as `SR-NA_2.10.61_1140_0248-r`, is the scan at the National Archives of Suriname: archive, inventory and page.
- Not used yet: the [orphan register](https://doi.org/10.34894/ALUT5I), the [orphan alimony lists](https://doi.org/10.34894/SPVCPA) and the [causes of death](https://doi.org/10.34894/DYKKKQ).
