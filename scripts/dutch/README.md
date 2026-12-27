# How the Dutch records were extracted

These are the scripts that made the four files in `data/raw/nl`. They're the ones that were actually used, kept so anyone can check the method. They aren't ready to run from start to finish: they expect their files in `~/ht/data`, and the first step below was done by hand.

1. Download the raw file from Open Archives: `scripts/02-fetch-openarchives.sh`.
2. Filter it to the lines about family, dates and sources, remove the start of each address (`https://www.openarchieven.nl/id/`), and save it as `oa_small.gz`. **There's no script for this yet.**
3. `oa.sh` and `nb.sh` pull out the family links, names, births and deaths.
4. `export_nl.py` gives each person a number and writes the people, parent and couple files.
5. `merge.py` matches people to Wikidata and reports how good the matches are. It needs `wd_nl.tsv`, a list of Dutch people born 1780 to 1924 from Wikidata. It prints the matches but doesn't save them, so **the script that wrote `bridges.csv` is missing too.**

They need Python with numpy, scipy and pandas.

Turning these into one command is a [first task](../../docs/first-tasks.md#code-that-needs-no-database).

## What to know about the data

- Only 60% of Dutch people have a birthDate, and 12% a deathDate. Many birthDates are a year only.
- Nearly every Dutch child has exactly two parents or none. 8,844 have three or more, which means a wrong merge.
- Dutch gender (schema.org/gender) is in the source file but not in these extracts.
- Dutch people are matched across records by software, with no published error rate. Label these links "probable".
- Wikidata dates of 1 January usually mean "year only". Dates before year 1 start with a minus sign.
- Mark as living, and hide, anyone who could have been born in the last 110 years with no death date, and anyone with no birth or death date. Some of the second group are long dead, so a dated parent or child can clear them.
- Matching rule: identical full birth date (excluding 1 January) and identical name, lower case with accents removed. A one-year date shift gave 8 false matches, against 1,479 people matched.
- 53 matches join the two largest families, so treat them as key links and review them first.
