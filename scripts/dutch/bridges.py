"""Finds people who are in both Wikidata and the Dutch records, and writes data/raw/nl/bridges.csv.

  python3 scripts/dutch/bridges.py [output file]

Two records match when they have the same full birth date and the same name, in lower case and without accents.
Dates of 1 January are left out, because they usually mean that only the year is known. Reads people.csv from
extract.py and the birth dates and names from scripts/01-fetch-wikidata.sh.
"""
import csv, os, re, sys, unicodedata

RAW = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'raw')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAW, 'nl', 'bridges.csv')


def plain(name): return re.sub(r'[^a-z ]', '', unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode().lower()).strip()


def wikidata(name):
    """The rows of one downloaded Wikidata file, with the number of the person first."""
    path = os.path.join(RAW, 'wd', name + '.csv')
    if not os.path.exists(path): print(f'no {name}, skipped'); return
    with open(path, encoding='utf-8', newline='') as f:
        for row in csv.reader(f):
            if '/entity/Q' in row[0]: yield int(row[0].rsplit('/Q', 1)[1]), row[1:]


born = {}
for q, (time, precision) in wikidata('birth2'):
    if precision == '11' and re.match(r'(1[789]\d\d)-', time) and 1780 <= int(time[:4]) <= 1924 and time[5:10] != '01-01': born.setdefault(q, set()).add(time[:10])
wanted = {}
for source in ('label_en', 'label_mul', 'label_any', 'label_nl'):
    for q, (name,) in wikidata(source):
        for date in born.get(q, ()):
            if plain(name): wanted.setdefault((date, plain(name)), set()).add(q)

found, chance = {}, set()
with open(os.path.join(RAW, 'nl', 'people.csv'), encoding='utf-8', newline='') as f:
    for r in csv.DictReader(f):
        date = r['birthDate']
        if len(date) != 10: continue
        name = plain(r['name'])
        for q in wanted.get((date, name), ()): found[q, r['uuid']] = (r['name'], date)
        # the same test with every date moved by a year shows how many matches happen by chance
        chance |= wanted.get((f'{int(date[:4]) + 1}{date[4:]}', name), set())
with open(OUT, 'w', encoding='utf-8', newline='') as f:
    w = csv.writer(f, lineterminator='\n'); w.writerow(['wikidata_q', 'nl_uuid', 'name', 'birth_date'])
    for (q, uuid), (name, date) in sorted(found.items()): w.writerow([q, uuid, name, date])
print(f'{len(found):,} matches for {len({q for q, _ in found}):,} people in Wikidata. By chance, about {len(chance):,} would match.')
