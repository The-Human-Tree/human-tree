"""Reads the persons file of the German National Library's authority file (GND, CC0) and writes one line per person: persons.jsonl.gz.
  python parse.py authorities-gnd-person_lds_….jsonld.gz folder"""
import gzip, json, re, subprocess, sys
from multiprocessing import Pool
G, A = 'https://d-nb.info/standards/elementset/gnd#', 'https://d-nb.info/standards/elementset/agrelon#'
KEEP = {'dateOfBirth': 'b', 'dateOfDeath': 'd', 'preferredNameForThePerson': 'n', 'biographicalOrHistoricalInformation': 'i', 'professionOrOccupationAsLiteral': 'ol', 'placeOfBirthAsLiteral': 'bpl', 'placeOfDeathAsLiteral': 'dpl', 'placeOfBirth': 'bp', 'placeOfDeath': 'dp', 'professionOrOccupation': 'o', 'gender': 'g', 'titleOfNobility': 't', 'academicDegree': 'deg'}
HEAD = re.compile(r'\s*(?:\[ )*(?:\{)?\s*"@id" : "https://d-nb\.info/gnd/([0-9X-]+)"')
def read(chunks):
    out = []
    for x in chunks:
        if x is None: continue
        m = HEAD.match(x)
        if not m: continue
        x = x.strip()
        x = re.sub(r'^[\[\s]*\{?', '{', x, count=1); x = re.sub(r'\}?[\]\s,]*$', '', x, count=1) if x.endswith(('] ]', '}, [')) else x
        try: o = json.loads(x + '}')
        except ValueError:
            try: o = json.loads(x)
            except ValueError: out.append(json.dumps({'id': m[1], 'bad': 1})); continue
        p = {'id': m[1], 'y': [t.split('#')[-1] for t in o.get('@type', [])]}
        for k, v in o.items():
            if k.startswith(G) and k[len(G):] in KEEP: p[KEEP[k[len(G):]]] = [w.get('@value') or w.get('@id', '').split('/')[-1] for w in v]
            elif k.startswith(A): p.setdefault('r', {})[k[len(A):]] = [w.get('@id', '').split('/')[-1] for w in v]
        q = [w['@id'].split('/')[-1] for w in o.get('http://www.w3.org/2002/07/owl#sameAs', []) if 'wikidata.org' in w['@id']]
        if q: p['q'] = q
        out.append(json.dumps(p, ensure_ascii=False))
    return out
def batches(f):
    rest = ''
    while True:
        s = f.read(1 << 24)
        if not s: break
        parts = re.split(r'\n\}(?: \])?, (?:\[ )?\{\n', rest + s); rest = parts.pop()
        yield [x for x in parts if '"@id" : "https://d-nb.info/gnd/' in x[:80] or x.startswith('[')]
    yield [rest]
if __name__ == '__main__':
    src, out = sys.argv[1:3]; n = bad = 0
    f = subprocess.Popen(['gzip', '-dc', src], stdout=subprocess.PIPE, text=True, encoding='utf8', bufsize=1 << 24).stdout
    with Pool(7) as pool, gzip.open(f'{out}/persons.jsonl.gz', 'wt', compresslevel=3) as w:
        for lines in pool.imap(read, batches(f), chunksize=1):
            for l in lines: n += 1; bad += '"bad"' in l; w.write(l + '\n')
    print(n, 'persons,', bad, 'unreadable')
