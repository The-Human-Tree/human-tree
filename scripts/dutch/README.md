# Extracting the Dutch records

The Dutch part of the tree comes from the person reconstructions that [Open Archives](https://www.openarchieven.nl) publishes under CC BY-SA 4.0. Three commands rebuild it, on a Mac or Linux:

```bash
scripts/02-fetch-openarchives.sh      # downloads the source, about 3 GB
python3 scripts/dutch/extract.py      # writes people, parent_child and couples
python3 scripts/dutch/bridges.py      # writes bridges: people who are also in Wikidata
```

The files go to `data/raw/nl`. The scripts need Python 3.9 or later and no other packages. `extract.py` needs about 8 GB of memory. `bridges.py` also reads the Wikidata files that `scripts/01-fetch-wikidata.sh` downloads.

## What to know about the data

- Only 60% of people have a birth date, and 12% a death date. Many birth dates are a year only.
- Nearly every child has exactly two parents or none. 8,844 have three or more, which means a wrong merge.
- Occupations, places of death and sex are in the source's file of facts, and were added on 28 December 2026 with `details.py` and `details.ts`: 2.0 million occupations, 1.0 million places of death and the sex of 1.3 million people. Up to three occupations are kept for a person, the most frequent first. Words that mean "no occupation" are left out. Until then sex was inferred from the first name; where the source disagreed (14,467 people, such as men named Anne), it was followed.
- People are matched across records by software, with no published error rate. Label these links "probable".
- Accented letters are written as codes (`\u00EB`). `extract.py` turns them into letters. The first load didn't, and `db/fix_escapes.sql` corrects a database made from it.
- Mark as living, and hide, anyone who could have been born in the last 110 years with no death date, and anyone with no birth or death date. Some of the second group are long dead, so a dated parent or child can clear them.

## How people are matched with Wikidata

Two records match when they have the same full birth date and the same name, in lower case without accents. Dates of 1 January are left out, because in Wikidata they usually mean that only the year is known. The script repeats the test with every date moved by one year, which shows how many matches happen by chance: about 3, against more than 500.
