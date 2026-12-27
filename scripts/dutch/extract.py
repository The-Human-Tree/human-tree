"""Turns the Open Archives person file into the people, parent and couple files in data/raw/nl.

  python3 scripts/dutch/extract.py [source.nt.gz] [output folder]

Needs nothing but Python 3.9 or later and about 8 GB of memory. People are numbered in the order they
first appear as a parent, then as a child, then in a couple, so the same source always gives the same numbers.
"""
import csv, gzip, os, re, sys
from array import array

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'raw')
SOURCE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'oa_recon.nt.gz')
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, 'nl')
PERSON = '<https://www.openarchieven.nl/id/reconstruction_'
FACTS = {'name': 0, 'birthDate': 1, 'birthPlace': 2, 'deathDate': 3}
DATE = re.compile(r'\d{4}(?:-\d\d-\d\d)?')
ESCAPE = re.compile(r'\\(?:u([0-9A-Fa-f]{4})|U([0-9A-Fa-f]{8})|(.))')


def text(value):
    """The words between the quotes of an N-Triples value."""
    value = value[1:value.rindex('"')]
    return value if '\\' not in value else ESCAPE.sub(lambda m: chr(int(m[1] or m[2], 16)) if m[1] or m[2] else {'n': ' ', 'r': ' ', 't': ' '}.get(m[3], m[3]), value)


def main():
    # everyone named in the file, numbered as met; the final numbers come later
    met, uuids, facts = {}, [], {}
    parents, children, left, right = array('i'), array('i'), array('i'), array('i')

    def number(uuid):
        n = met.get(uuid)
        if n is None:
            n = met[uuid] = len(uuids); uuids.append(uuid)
        return n

    with gzip.open(SOURCE, 'rt', encoding='utf-8', errors='replace', newline='\n') as lines:
        for i, line in enumerate(lines):
            if i % 20_000_000 == 0 and i: print(f'{i:,} lines read', flush=True)
            if not line.startswith(PERSON): continue
            who, what, value = line.split(' ', 2)
            if not what.startswith('<https://schema.org/'): continue
            what = what[20:-1]
            if what == 'children' or what == 'spouse':
                if not value.startswith(PERSON): continue
                a, b = number(who[len(PERSON):-1]), number(value[len(PERSON):value.index('>')])
                if what == 'children': parents.append(a); children.append(b)
                else: left.append(a); right.append(b)
            elif what in FACTS:
                if what.endswith('Date'):
                    m = DATE.search(value); value = m and m[0]
                elif value.startswith('"'): value = text(value)
                else: value = None
                if value: facts.setdefault(who[len(PERSON):-1], [None] * 4)[FACTS[what]] = value

    # final numbers, for people with at least one relative
    order, new = array('i'), array('i', [-1]) * len(uuids)
    for column in (parents, children, left, right):
        for n in column:
            if new[n] < 0: new[n] = len(order); order.append(n)

    # families: everyone who can be reached from everyone else
    root = array('i', range(len(order)))
    def top(n):
        while root[n] != n: root[n] = root[root[n]]; n = root[n]
        return n
    for one, two in ((parents, children), (left, right)):
        for a, b in zip(one, two):
            a, b = top(new[a]), top(new[b])
            if a != b: root[max(a, b)] = min(a, b)
    size = array('i', [0]) * len(order)
    for n in range(len(order)): size[top(n)] += 1
    largest = size.index(max(size)) if order else -1

    os.makedirs(OUT, exist_ok=True)
    def write(name, head, rows):
        path, count = os.path.join(OUT, name), 0
        with open(path + '.part', 'w', encoding='utf-8', newline='') as f:
            w = csv.writer(f, lineterminator='\n'); w.writerow(head)
            for row in rows: w.writerow(row); count += 1
        os.replace(path + '.part', path); print(f'{name}: {count:,} rows')
    nobody = (None,) * 4
    write('people.csv', ['id', 'uuid', 'in_main', 'name', 'birthDate', 'birthPlace', 'deathDate'], ([i, uuids[n], int(top(i) == largest), *facts.get(uuids[n], nobody)] for i, n in enumerate(order)))
    write('parent_child.csv', ['parent_id', 'child_id'], dict.fromkeys(zip((new[n] for n in parents), (new[n] for n in children))))
    write('couples.csv', ['a_id', 'b_id'], sorted({(min(new[a], new[b]), max(new[a], new[b])) for a, b in zip(left, right)}))


main()
