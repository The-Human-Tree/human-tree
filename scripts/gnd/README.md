# People from the German National Library

Libraries in German-speaking countries keep a common file of authors and other people, the Integrated Authority File (GND). The [German National Library](https://data.dnb.de/opendata/) publishes it under CC0. In the copy of 13 October 2026, 223,000 of the 6.7 million people have a recorded parent, child or spouse.

1. `parse.py` reads the file of people (1.4 GB) and writes one line for each.
2. `plan.py` works out what is missing from the tree, and writes the files that `scripts/records/join.ts` loads.

```bash
python scripts/gnd/parse.py authorities-gnd-person_lds_20261013.jsonld.gz gnd
python scripts/gnd/plan.py gnd/persons.jsonl.gz gnd/places.tsv postgres://… round/gnd .cache/web/angle.bin
node --env-file=.env.online --import tsx scripts/records/join.ts round/gnd live
```

`places.tsv` holds the number and preferred name of each place, from the library's file of places.

## How people are recognized

Most records give a Wikidata number, which leads to the person in the tree. Otherwise it is the same person when the name and the dates of birth and death agree, or when someone of that name has the same place in the family. 1,888 numbers led to a person with other dates. Those records were left out.

Where both people of a link were in the tree already, the tree had the same link in 99% of cases (63,834 of 64,352 parents and 22,843 of 22,906 marriages, counting people recognized by their Wikidata number).

## What is left out

- People who may be living: 23,000 who have no date of death and were born in 1916 or later, or have no dates and relatives from that time
- People without a year, their own or a relative's: 9,200
- Links that the dates rule out: 1,600
- A third parent: 800
