"""Works out which people and family links of the German National Library's authority file are missing from the tree.
A person is recognized by the Wikidata number that the library gives; otherwise by the same dates of birth and death and a matching name, or by the same name in the same place in the family.
New people need a link to someone else and a year, their own or a relative's. Nobody who may be living is added.
  python plan.py persons.jsonl.gz places.tsv postgres://… folder angle.bin"""
import csv, gzip, json, re, subprocess, sys, unicodedata
from collections import Counter, defaultdict
import duckdb
import numpy as np
SRC, GEO, DB, OUT, ANGLE = sys.argv[1:6]; LAST = 2026 - 110 - 1
psql = lambda sql: subprocess.run(['psql', '-q', '-v', 'ON_ERROR_STOP=1', DB], input=sql, text=True, check=True)
one = lambda sql: int(subprocess.run(['psql', '-At', DB, '-c', sql], capture_output=True, text=True, check=True).stdout)
fold = lambda s: re.sub(' +', ' ', re.sub(r'[^\w ]', ' ', ''.join(x for x in unicodedata.normalize('NFD', (s or '').replace('ß', 'ss')) if not unicodedata.combining(x)).lower())).strip()
def date(v):
    """Whole dates and plain years only. (as written, year, whole date?)"""
    for x in sorted(v or [], key=len, reverse=True):
        m = re.fullmatch(r'(\d{4})(-\d\d-\d\d|-\d\d)?', x)
        if m and 1 <= int(m[1]) <= 2026: return (x if len(x) != 7 else m[1]), int(m[1]), len(x) == 10
    return None, None, False
def short(s):
    s = re.sub(r'\s+', ' ', s).strip(); return (s if len(s) <= 200 else s[:200].rsplit(' ', 1)[0].rstrip(',;:. ') + '…') or None
place = dict(l.rstrip('\n').split('\t', 1) for l in open(GEO, encoding='utf8'))
TYPES = {'DifferentiatedPerson', 'RoyalOrMemberOfARoyalHouse'}

# ---------- the library's people and links ----------
raw, par, sp, said = {}, set(), set(), {}  # said: whose record names the link
for l in gzip.open(SRC, 'rt'):
    p = json.loads(l)
    for r, ts in p.get('r', {}).items():
        for t in ts:
            if t == p['id']: continue
            l = (t, p['id']) if r == 'hasParent' else (p['id'], t) if r == 'hasChild' else tuple(sorted((p['id'], t))) if r == 'hasSpouse' else None
            if l: (sp if r == 'hasSpouse' else par).add(l); said.setdefault(l, p['id'])
both = {x for x in par if x[::-1] in par}; par -= both
need = {x for l in par | sp for x in l}
for l in gzip.open(SRC, 'rt'):
    p = json.loads(l)
    if p['id'] in need and p.get('n') and set(p['y']) & TYPES: raw[p['id']] = p
G = {}
for i, p in raw.items():
    if re.search(r', (Frau|Witwe|Familie|Mutter|Vater)\b', p['n'][0]): continue
    n = re.sub(r'\s+', ' ', re.sub(r'[\x80-\x9f<>]', '', p['n'][0])).strip()
    if 'RoyalOrMemberOfARoyalHouse' not in p['y'] and n.count(', ') == 1: s, f = n.split(', '); n = f'{f} {s}' if f else s
    elif ', ' in n: n = re.sub(r', ([IVXL]+\.)', r' \1', n)
    b, by, bx = date(p.get('b')); d, dy, dx = date(p.get('d'))
    if by and dy and not 0 <= dy - by <= 110: b = by = d = dy = None; bx = dx = False
    g = (p.get('g') or [''])[0].split('#')[-1]
    town = lambda k: (p.get(k + 'l') or [place.get((p.get(k) or [''])[0])])[0]
    G[i] = dict(id=i, name=n, sex={'male': 'M', 'female': 'F'}.get(g, 'U'), b=b, by=by, bx=bx, d=d, dy=dy, dx=dx, bp=town('bp'), dp=town('dp'), occ=', '.join(p.get('ol', [])[:3])[:150] or None, info=short('; '.join(p.get('i', []))), q=p.get('q', []))
par = {l for l in par if l[0] in G and l[1] in G}; sp = {l for l in sp if l[0] in G and l[1] in G}
print(len(G), 'people,', len(par), 'parents,', len(sp), 'marriages')

# ---------- who is in the tree already ----------
open(f'{OUT}/q.csv', 'w').write('\n'.join(f'{i},{q}' for i, g in G.items() for q in g['q']))
open(f'{OUT}/days.csv', 'w').write('\n'.join(sorted({g['b'] for g in G.values() if g['bx']})))
COLS = 'p.id,p.source,p.ext_id,p.name,p.sex,p.birth_year,p.birth_date,p.death_year,p.death_date,p.component,p.hidden,p.est_year'
csv.writer(open(f'{OUT}/names.csv', 'w')).writerows((i, g['name'], g['by'], g['dy']) for i, g in G.items() if g['by'] and g['dy'])
psql(f"""set work_mem='1GB'; create temp table y(g text,name text,b int,d int); \\copy y from '{OUT}/names.csv' csv
analyze y; create temp table h as select y.g,p.id from y join person p on lower(p.name)=lower(y.name) and p.birth_year=y.b and p.death_year=y.d where p.merged_into is null and not p.hidden;
\\copy h to '{OUT}/same.csv' csv""")
psql(f"""set work_mem='1GB'; create temp table q(g text,q text); \\copy q from '{OUT}/q.csv' csv
create temp table t as select q.g,coalesce(p.merged_into,p.id) id from q join person p on p.ext_id=q.q;
\\copy t to '{OUT}/t.csv' csv
create temp table days(d text primary key); \\copy days from '{OUT}/days.csv'
create temp table c as select id from person p join days on days.d=p.birth_date where p.merged_into is null;
create temp table near as select id from t union select l.b from link l join t on t.id=l.a union select l.a from link l join t on t.id=l.b; create index on near(id); analyze near;
create temp table h(g text,id int); \\copy h from '{OUT}/same.csv' csv
create temp table w as select id from near union select id from c union select id from h;
\\copy (select {COLS} from person p join w using(id)) to '{OUT}/tree.csv' csv
\\copy (select l.type,l.a,l.b,l.status from link l join near n on n.id=l.a union select l.type,l.a,l.b,l.status from link l join near n on n.id=l.b) to '{OUT}/links.csv' csv""")
num = lambda x: int(x) if x else None
T = {}
for r in csv.reader(open(f'{OUT}/tree.csv')): T[int(r[0])] = dict(id=int(r[0]), src=r[1], ext=r[2], name=r[3], sex=r[4], by=num(r[5]), b=r[6], dy=num(r[7]), d=r[8], comp=num(r[9]), hidden=r[10] == 't', est=num(r[11]))
up, down, wed, had = defaultdict(set), defaultdict(set), defaultdict(set), set()
for t, a, b, s in csv.reader(open(f'{OUT}/links.csv')):
    a, b = int(a), int(b); had.add((t, a, b) if t == 'P' else (t, *sorted((a, b))))
    if s != 'disputed':
        if t == 'P': up[b].add(a); down[a].add(b)
        elif t == 'S': wed[a].add(b); wed[b].add(a)
M, count = {}, Counter()
for g, t in csv.reader(open(f'{OUT}/t.csv')):
    if g in M and M[g] != int(t): count['two Wikidata numbers'] += 1
    elif int(t) in T: M[g] = int(t)
def agree(g, t, strict=True):
    """No date of the two speaks against the other."""
    lim = 1 if strict else 3
    return not any(x and y and abs(x - y) > lim for x, y in ((g['by'], t['by']), (g['dy'], t['dy']))) and not (g['sex'] != t['sex'] and 'U' not in (g['sex'], t['sex']))
words = lambda s: {w for w in fold(s).split() if len(w) > 2 and w not in ('von', 'van', 'der', 'den', 'zum', 'zur', 'und', 'des')}
wrong = [g for g, t in M.items() if not agree(G[g], T[t], False)]; count['number leads to someone with other dates'] = len(wrong); bad = set(wrong)
for g in wrong: del M[g]
day = defaultdict(list)
for t in T.values():
    if len(t['b'] or '') == 10: day[t['b']].append(t)
taken = Counter(M.values())
def alike(g, t):
    a, b = words(g['name']), words(t['name']); return len(a & b) >= 2 or (len(a & b) >= 1 and (a <= b or b <= a))
for i, g in G.items():
    if i in M or i in bad or not g['bx']: continue
    c = [t for t in day[g['b']] if alike(g, t) and agree(g, t) and ((g['dx'] and t['d'] == g['d']) or fold(g['name']) == fold(t['name']) or (g['dy'] and g['dy'] == t['dy']))]
    if len(c) == 1 and not c[0]['hidden']: M[i] = c[0]['id']; count['recognized by dates and name'] += 1
same = defaultdict(set)
for g, t in csv.reader(open(f'{OUT}/same.csv')): same[g].add(int(t))
for g, t in same.items():
    if g not in M and g not in bad and len(t) == 1 and agree(G[g], T[min(t)]): M[g] = min(t); count['recognized by name and both years'] += 1
kids, folks, mates = defaultdict(set), defaultdict(set), defaultdict(set)
for a, b in par: kids[a].add(b); folks[b].add(a)
for a, b in sp: mates[a].add(b); mates[b].add(a)
while True:
    new = {}
    for i, g in G.items():
        if i in M or i in bad: continue
        c = set()
        for rel, tree in ((folks, down), (kids, up), (mates, wed)):
            for r in rel[i]:
                if r in M:
                    for t in tree[M[r]]:
                        t = T.get(t)
                        if t and agree(g, t):
                            a, b = fold(g['name']), fold(t['name'])
                            if a == b or (alike(g, t) and a.split()[0] == b.split()[0]): c.add(t['id'])
        if len(c) == 1: new[i] = c.pop()
        elif len(c) > 1: count['could be several relatives'] += 1; bad.add(i)
    if not new: break
    M.update(new); count['recognized by name and place in the family'] += len(new)
print(len(M), 'are in the tree;', dict(count))

# ---------- years, own or from relatives, and nobody who may be living ----------
year = {}
for i, g in G.items():
    y = T[M[i]]['by'] or (T[M[i]]['dy'] and T[M[i]]['dy'] - 60) or T[M[i]]['est'] if i in M else g['by'] or (g['dy'] and g['dy'] - 60)
    if y: year[i] = y
hops = dict.fromkeys(year, 0); front = list(year); d = 1
while front:
    new = defaultdict(list)
    for f in front:
        for rel, k in ((kids, 30), (folks, -30), (mates, 0)):
            for x in rel[f]:
                if x not in year: new[x].append(year[f] + k)
    for x, v in new.items(): year[x], hops[x] = round(sum(v) / len(v)), d
    front = list(new); d += 1
drop = Counter(); ok = {}
for i, g in G.items():
    if i in M: ok[i] = not T[M[i]]['hidden']; continue
    if i in bad: ok[i] = False; drop['unclear who it is'] += 1
    elif i not in year: ok[i] = False; drop['no year'] += 1
    elif g['dy'] is None and (g['by'] or year[i] + min(hops[i], 6) * 25) > LAST: ok[i] = False; drop['may be living'] += 1
    elif not re.search(r'\w\w', g['name']): ok[i] = False
    else: ok[i] = True

# ---------- links that the dates allow ----------
sex = lambda i: T[M[i]]['sex'] if i in M else G[i]['sex']
def yb(i): return T[M[i]]['by'] if i in M else G[i]['by']
def yd(i): return T[M[i]]['dy'] if i in M else G[i]['dy']
key = lambda i: M.get(i, i); left = Counter(); P, S = {}, {}; parents = defaultdict(set)
for a, b in sorted(par, key=lambda l: (l[0] not in M, l)):
    if not ok[a] or not ok[b]: left['someone is left out'] += 1; continue
    A, B = key(a), key(b)
    if A == B: left['one person'] += 1; continue
    if a in M and b in M and (('P', A, B) in had): left['in the tree'] += 1; continue
    if a in M and b in M and ('P', B, A) in had: left['the other way round in the tree'] += 1; continue
    ya, yy, da = yb(a), yb(b), yd(a)
    if ya and yy and not 13 <= yy - ya <= (75 if sex(a) != 'F' else 55): left['impossible age'] += 1; continue
    if not (ya and yy) and not 8 <= year[b] - year[a] <= 80: left['impossible age'] += 1; continue
    if da and yy and yy > da + 1: left['born after the parent died'] += 1; continue
    now = {sex_ for x in up.get(B, ()) if (sex_ := T[x]['sex'] if x in T else 'U')} if b in M else set()
    n = len(up.get(B, ())) if b in M else 0
    mine = parents[B]
    if n + len(mine) >= 2 or sex(a) in now - {'U'} or sex(a) in {s for _, s in mine} - {'U'}: left['has another parent already'] += 1; continue
    P[A, B] = said[a, b]; mine.add((A, sex(a)))
for a, b in sorted(sp):
    if not ok[a] or not ok[b]: left['someone is left out'] += 1; continue
    A, B = key(a), key(b)
    if A == B: continue
    k = ('S', *sorted((A, B))) if a in M and b in M else None
    if k and k in had: left['marriage in the tree'] += 1; continue
    if abs(year[a] - year[b]) > 60 or (yb(a) and yd(b) and yb(a) > yd(b)) or (yb(b) and yd(a) and yb(b) > yd(a)): left['impossible marriage'] += 1; continue
    if (A, B) in P or (B, A) in P: continue
    if (B, A) not in S: S[A, B] = said[a, b]
used = {x for l in list(P) + list(S) for x in l}; new = sorted((x for x in used if isinstance(x, str)), key=lambda x: (len(x), x))
print('left out:', dict(drop)); print('links left out:', dict(left.most_common())); print(len(new), 'new people,', len(P), 'parent links,', len(S), 'marriages;', sum(1 for l in list(P) + list(S) if all(isinstance(x, int) for x in l)), 'of the links are between people already here')

# ---------- numbers, families and files ----------
p0, l0, c0 = one('select max(id) from person') + 1, one('select max(id) from link') + 1, one('select max(component) from person') + 1
N = {x: p0 + k for k, x in enumerate(new)}; n = lambda x: N.get(x, x)
root = {}
def top(x):
    while root.setdefault(x, x) != x: root[x] = root[root[x]]; x = root[x]
    return x
node = lambda x: ('c', T[x]['comp']) if isinstance(x, int) else ('n', N[x])
for a, b in list(P) + list(S):
    x, y = top(node(a)), top(node(b))
    if x != y: x, y = sorted((x, y)); root[y] = x
fam = {}
def comp(x):
    r = top(node(x)); return r[1] if r[0] == 'c' else fam.setdefault(r, c0 + len(fam))
final = {x: comp(x) for x in new}; merged = {k[1]: top(k)[1] for k in list(root) if k[0] == 'c' and top(k) != k}
esc = lambda v: '\\N' if v in (None, '') else str(v).replace('\\', '\\\\').replace('\t', ' ').replace('\n', ' ').replace('\r', ' ')
with open(f'{OUT}/person.tsv', 'w', encoding='utf8') as f:
    for x in new: g = G[x]; f.write('\t'.join(map(esc, [N[x], 'gnd', 'gnd:' + x, g['name'], g['sex'], g['by'], g['b'], g['dy'], g['d'], g['bp'], g['dp'], g['occ'], g['info'], 0, 1, year[x], 'f', 'f', final[x], None])) + '\n')
with open(f'{OUT}/link.tsv', 'w', encoding='utf8') as f:
    for k, (t, a, b, w) in enumerate([('P', *l, w) for l, w in P.items()] + [('S', *sorted(l, key=n), w) for l, w in S.items()]): f.write('\t'.join(map(esc, [l0 + k, t, n(a), n(b), 'gnd', 'recorded', f'GND record {w}, https://d-nb.info/gnd/{w}'])) + '\n')
for t in ('person', 'link'): open(f'{OUT}/{t}.head', 'w').write(open(f'{OUT}/{t}.tsv', encoding='utf8').readline())
psql(f"create temp table m(k int,v int); \\copy m from pstdin csv\n" + ''.join(f'{k},{v}\n' for k, v in merged.items()) + f"\\.\n\\copy (select p.id,null,null,null,null,null,null,null,null,m.v from person p join m on m.k=p.component order by p.id) to '{OUT}/change.tsv'\n")
open(f'{OUT}/families_joined', 'w').write(str(len(merged) - len(fam))); print(len(merged), 'families joined to a larger one,', len(fam), 'new families,', sum(1 for v in final.values() if v == 1), 'new people in the largest')
# where they stand in the diagram: next to a relative
A = np.fromfile(ANGLE, np.float32); A = np.concatenate([A, np.full(p0 + len(new) - len(A), -1, np.float32)]); E = [(n(a), n(b)) for a, b in list(P) + list(S)]
joined = [int(l.split('\t', 1)[0]) for l in open(f'{OUT}/change.tsv')]; inside = {N[x] for x in new if final[x] == 1} | {int(l.split('\t', 1)[0]) for l in open(f'{OUT}/change.tsv') if l.rstrip().endswith('\t1')}
for i in inside: A[i] = -1
if joined:
    open(f'{OUT}/in.csv', 'w').write('\n'.join(str(i) for i in inside if i < p0)); psql(f"create temp table i(id int primary key); \\copy i from '{OUT}/in.csv'\n\\copy (select l.a,l.b from link l join i on i.id=l.a where l.status<>'disputed' union select l.a,l.b from link l join i on i.id=l.b where l.status<>'disputed') to '{OUT}/inl.csv' csv")
    E += [tuple(map(int, r)) for r in csv.reader(open(f'{OUT}/inl.csv'))]
while True:
    k = 0
    for a, b in E:
        if A[a] < 0 <= A[b] and a in inside: A[a] = A[b]; k += 1
        elif A[b] < 0 <= A[a] and b in inside: A[b] = A[a]; k += 1
    if not k: break
print('without a place in the diagram:', sum(1 for i in inside if A[i] < 0)); A.tofile(f'{OUT}/angle.bin')
