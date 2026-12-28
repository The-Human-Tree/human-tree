# Adding people from the archives' own records

Dutch and Belgian archives publish their births, baptisms, marriages and deaths together through [Open Archives](https://www.openarchieven.nl/exports/csv/), as files under the CC BY 4.0 license. Open Archives has already built families from part of them, which are the 8.8 million people with the source `openarchives` (see [scripts/dutch](../dutch/README.md)). These programs take the records that were left out, find the family they belong to, and add the people who were missing.

Loaded on 28 December 2026, from files downloaded that day and the day before: 6,881,269 people, 14,905,562 links, and 1,598,029 dates of death and 119,642 dates of birth for people already in the tree. 301,771 separate families turned out to be part of a larger one.

## Steps

Run them from one folder with about 60 GB free. They need Python with `duckdb`, `pyarrow`, `pandas`, `numpy` and `scipy`, and about 40 GB of memory.

| Program | What it does |
| --- | --- |
| `fetch.sh` | Downloads the files of the 211 archives. `oa/files.txt` lists the address and size of each |
| `parse.py` | Turns them into one table: 52 million people in records, each with the parents and partner named there |
| `fetch-people.sh`, `people.sh` | Finds which records Open Archives itself used for each person it built |
| `export.sh` | Copies the people and links of the tree. Needs `DATABASE_URL` |
| `load.py` | Brings these together, and works out who in the tree is the child, the father and the mother in each record |
| `rounds.py start 1 5` | Matches the records to families, in rounds. It uses `family.py` |
| `agree.py` | Tests the matching against the records where Open Archives already knows the parents |
| `final.py <first person> <first link> <folder>` | Numbers the new people, works out which families they join, and writes the files to load |
| [`../records/join.ts`](../records/join.ts) | Loads the files, all or nothing, and keeps a copy of every value it changes |

## How a record finds its family

1. **The source knows.** In 12 million records, Open Archives had placed both parents but not made an entry for the child, or had not used a date. These are used first.
2. **By the names of the parents.** The names of both must fit exactly one couple in the tree, allowing for spelling, and both must have been of a possible age. If the names are common, the record must also come from an archive that holds other records of the same family. Two couples that fit means no match.
3. **By marriage.** Someone who marries is found by the names and ages of both partners. If a partner isn't in the tree, they are added. New couples are then used to find their children in the next round, until nothing more is found.

Within a family, records are put together when the first name, the dates and the sex agree. Different spellings of a similar name in the same year are left out, because it isn't clear whether they are one child or two. Many records are published by two archives, and are recognised by their date.

**Left out:** births after a parent's death or less than seven months after a brother or sister, parents of an impossible age, records without a first name, and anyone born after 1915 whose death isn't recorded.

Each new entry takes its number from its main record, such as `bsg:zar:0c0b…`: the kind of record, the archive and the number there. Other records are in `cite`. A link to a parent rests on the child's own record unless it has a `cite` of its own.

## How often it is wrong

- **Against what the source knows.** With the parents hidden, matching by name finds the same couple in 99.9% of birth and marriage records and 99.3% of death records. Many of the rest are the same couple entered twice in the tree.
- **By chance.** With every year moved by 70, about 1 record in 1,000 still fits a couple.
- **Impossible births.** Of the births matched by name, 0.2% fell too soon after a brother or sister, against 0.04% where the source knows the parents. They were left out. A wrong match falls there about a quarter of the time, so slightly under 1% of the matches by name are probably wrong.

All links are therefore `probable`.

## What to know about the data

- The dates are those of the event, not of the certificate. A baptism gives only the year of birth.
- Occupations are as written, mostly in Dutch.
- About 14,000 children were added twice, because their parents are in the tree twice under slightly different names.
- Not used yet: about 20 million records whose parents aren't in the tree, church marriages before 1811 (`dtb_t`) and burials.
