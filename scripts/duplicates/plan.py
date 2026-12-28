"""Finds people who are in the tree twice, and works out how to join their records, with the records of their parents.

Two records are one person when the full name and the exact birth date agree, and the birthplace, the exact date of death or a parent does too.
Nothing may speak against it: not the sex, the date of death, or a parent with a different name. If the parents can't be joined as well, the pair is left alone,
because a child would end up with two fathers. When the birthplace is the only other reason, the name has to be rare there:
at most five people of that name born there within five years, which makes a coincidence unlikely (about 1 in 300, measured by looking for the same name and place on a date some weeks away). A program never joins two large families on a single reason.

  python plan.py postgres://… folder      writes merges.jsonl, filled in the order in which they are made. Needs duckdb and psql."""
import json, re, subprocess, sys
from collections import Counter, defaultdict
import duckdb
from names import spelled_alike
DB, OUT = sys.argv[1], sys.argv[2]; SPELLING = '--spelling' in sys.argv  # also joins parents whose names are spelled in two ways
psql = lambda sql: subprocess.run(['psql', '-q', '-v', 'ON_ERROR_STOP=1', DB], input=sql, text=True, check=True)
LARGE, ABOUT = 1000, 10
FIELDS = ['birth_date', 'birth_year', 'birth_place', 'death_date', 'death_year', 'death_place', 'occupation']
COLS = 'id,source,ext_id,name,sex,birth_year,birth_date,death_year,death_date,birth_place,death_place,occupation,description,fame,component'

# ---------- pairs with one name and one exact birth date ----------
psql(f"""\\copy (select id,source,name,birth_date,birth_place from person where merged_into is null and not hidden and not withheld and birth_date ~ '^\\d{{4}}-\\d\\d-\\d\\d$' and birth_date not like '%-01-01') to '{OUT}/exact.csv' csv header
\\copy (select a,b from match where status='rejected' union select person_id,(before->>'drop')::int from revision where action='merge' and reverted) to '{OUT}/no.csv' csv header""")
c = duckdb.connect(); fold = "trim(regexp_replace(regexp_replace(lower(strip_accents(name)),'[^a-z0-9 ]',' ','g'),' +',' ','g'))"; town = fold.replace('name', "split_part(split_part(coalesce(birth_place,''),',',1),'(',1)")
c.execute(f"create table d as select id,source,{fold} fn,birth_date bd,{town} pl from read_csv('{OUT}/exact.csv',types={{'birth_date':'VARCHAR'}})")
pairs = c.sql("select x.id,y.id from d x join d y on x.fn=y.fn and x.bd=y.bd and x.id<y.id where contains(x.fn,' ') and not (x.source='wikidata' and y.source='wikidata') order by 1,2").fetchall()
common = {frozenset(x) for x in c.sql("with g as (select fn,pl,bd[:4]::int y,count(*) n from d where pl<>'' group by 1,2,3), m as (select a.fn,a.pl,a.y from g a join g b on a.fn=b.fn and a.pl=b.pl and abs(a.y-b.y)<=5 group by 1,2,3 having sum(b.n)>5) select x.id,y.id from d x join d y on x.fn=y.fn and x.bd=y.bd and x.id<y.id and x.pl=y.pl join m on m.fn=x.fn and m.pl=x.pl and m.y=x.bd[:4]::int").fetchall()}
no = {frozenset(map(int, l.split(','))) for l in open(f'{OUT}/no.csv').read().split()[1:]}
c.sql('select distinct id from d where (fn,bd) in (select fn,bd from d group by 1,2 having count(*)>1)').write_csv(f'{OUT}/ids.csv', header=False)

# ---------- those people, four generations of their ancestors, and everyone next to them ----------
psql(f"""set work_mem='1GB'; create temp table i(id int primary key); \\copy i from '{OUT}/ids.csv'
analyze i; create temp table u as with recursive t(id,n) as (select id,0 from i union select l.a,n+1 from t join link l on l.b=t.id and l.type='P' and l.status<>'disputed' where n<4) select distinct id from t; create index on u(id); analyze u;
create temp table k as select l.id,l.type,l.a,l.b,l.source,l.cite from link l join u on u.id=l.a where l.status<>'disputed' union select l.id,l.type,l.a,l.b,l.source,l.cite from link l join u on u.id=l.b where l.status<>'disputed';
\\copy k to '{OUT}/links.csv' csv
\\copy (select {COLS} from person where merged_into is null and not hidden and not withheld and id in (select a from k union select b from k union select id from i)) to '{OUT}/people.csv' csv
\\copy (select component,count(*) from person where merged_into is null group by 1 having count(*)>{LARGE}) to '{OUT}/large.csv' csv""")
import csv; csv.field_size_limit(10**9)
num = lambda x: int(x) if x else None
def person(r):
    p = dict(zip(COLS.split(','), [x or None for x in r]))
    for k in ('id', 'birth_year', 'death_year', 'fame', 'component'): p[k] = num(p[k])
    return p
P = {p['id']: p for p in map(person, csv.reader(open(f'{OUT}/people.csv')))}
L = {}; at = defaultdict(set)
for i, t, a, b, s, ct in csv.reader(open(f'{OUT}/links.csv')): L[int(i)] = [t, int(a), int(b), s, ct or None]; at[int(a)].add(int(i)); at[int(b)].add(int(i))
large = {int(r[0]) for r in csv.reader(open(f'{OUT}/large.csv')) if r[0]}
import unicodedata
clean = lambda s: re.sub(' +', ' ', re.sub(r'[^\w ]', ' ', ''.join(x for x in unicodedata.normalize('NFD', s) if not unicodedata.combining(x)).lower())).strip()
place = lambda s: clean(re.split(r'[,(]', s)[0]) if s else ''
exact = lambda d: bool(d and re.fullmatch(r'\d{4}-\d\d-\d\d', d) and not d.endswith('-01-01'))

def clash(a, b, k):
    """Dates that cannot be of one person. An age in a record gives a year of birth that is a few years off."""
    x, y = a[f'{k}_year'], b[f'{k}_year']
    if x is None or y is None: return False
    if exact(a[f'{k}_date']) and exact(b[f'{k}_date']): return a[f'{k}_date'] != b[f'{k}_date']
    return abs(x - y) > (ABOUT if any((p[f'{k}_date'] or '').startswith('about') for p in (a, b)) else 1)
sexes = lambda a, b: a['sex'] != b['sex'] and 'U' not in (a['sex'], b['sex'])
into = {}
def top(x):
    while x in into: x = into[x]
    return x
def around(x, t, child):
    """The parents of x, or its children."""
    return {(L[i][1] if child else L[i][2]) for i in at[x] if L[i][0] == t and L[i][2 if child else 1] == x}
why = Counter()

named = lambda x, y: clean(x['name']) == clean(y['name']) or (SPELLING and spelled_alike(x['name'], y['name']))
def plan(a, b, first=True, seen=None):
    """The merges that joining a and b takes, or None if something speaks against it."""
    seen = seen if seen is not None else set()
    if a == b or frozenset((a, b)) in seen: return []
    if len(seen) > 40: why['chain'] += 1; return None
    seen.add(frozenset((a, b))); x, y = P.get(a), P.get(b)
    if not x or not y: why['hidden relative'] += 1; return None
    if frozenset((a, b)) in no: why['rejected before'] += 1; return None
    if x['source'] == y['source'] == 'wikidata': why['two in Wikidata'] += 1; return None
    if not (clean(x['name']) == clean(y['name']) or (not first and named(x, y))): why['other name of a parent'] += 1; return None
    if sexes(x, y): why['other sex'] += 1; return None
    if clash(x, y, 'birth'): why['other birth'] += 1; return None
    if clash(x, y, 'death'): why['other death'] += 1; return None
    if b in around(a, 'P', True) | around(a, 'P', False) or any(L[i][0] == 'S' and b in L[i][1:3] for i in at[a]): why['relatives of each other'] += 1; return None
    born, died = [p['birth_year'] for p in (x, y) if p['birth_year']], [p['death_year'] for p in (x, y) if p['death_year']]
    if born and died and not 0 <= min(died) - max(born) <= 110: why['impossible life'] += 1; return None
    for k in around(a, 'P', False) | around(b, 'P', False):
        k = P.get(k); ky = k and k['birth_year']
        if ky and ((born and not 12 <= ky - min(born) <= 75) or (died and ky > max(died) + 1)): why['impossible child'] += 1; return None
    r = [(a, b)]; pa, pb = around(a, 'P', True), around(b, 'P', True)
    if pa and pb and pa != pb:
        left = set(pb - pa)
        for f in sorted(pa - pb):
            m = [g for g in sorted(left) if g in P and f in P and not sexes(P[f], P[g]) and named(P[f], P[g])]
            if m:
                sub = plan(f, m[0], False, seen)
                if sub is None: return None
                r += sub; left.discard(m[0])
                pa = pa | {f}; pb = pb - {m[0]}
    kin = pa | pb; sx = Counter(P[k]['sex'] if k in P else 'U' for k in kin)
    if len(kin) > max(2, len(pa)) or sx['M'] > max(1, sum(1 for k in pa if k in P and P[k]['sex'] == 'M')) or sx['F'] > max(1, sum(1 for k in pa if k in P and P[k]['sex'] == 'F')): why['two sets of parents'] += 1; return None
    return r

def better(x, y):
    f = lambda p: (p['fame'], p['source'] == 'wikidata', sum(p[k] is not None for k in FIELDS), exact(p['birth_date']), len(at[p['id']]), -p['id'])
    return (x, y) if f(x) >= f(y) else (y, x)
out, joined, together = [], Counter(), defaultdict(int)
fam = {}
def family(x):
    while x in fam: x = fam[x]
    return x
def merge(a, b, because):
    a, b = top(a), top(b)
    if a == b: return
    k, d = better(P[a], P[b]); keep, drop = k['id'], d['id']; moved, was, now = [], {}, {}
    for i in sorted(at[drop]):
        l = L[i]; na, nb = keep if l[1] == drop else l[1], keep if l[2] == drop else l[2]
        if na == nb: continue
        m = dict(id=i, type=l[0], a=l[1], b=l[2], na=na, nb=nb)
        # a link that rests on the child's own record has to name that record once the child is another entry
        if l[0] == 'P' and l[2] == drop and l[3] == 'records' and not l[4] and d['source'] == 'records' and d['ext_id']: l[4] = m['cite'] = d['ext_id']
        moved.append(m); l[1], l[2] = na, nb; at[keep].add(i)
    at[drop] = set()
    for part in ('birth', 'death'):
        # an exact date is better than a year or an age; the place goes with it
        if d[f'{part}_date'] and (not k[f'{part}_date'] or (exact(d[f'{part}_date']) and not exact(k[f'{part}_date']))): fields = [f'{part}_date', f'{part}_year'] + ([f'{part}_place'] if d[f'{part}_place'] else [])
        else: fields = [f'{part}_place'] if d[f'{part}_place'] and not k[f'{part}_place'] else []
        for f in fields:
            if k[f] != d[f]: was[f], now[f] = k[f], d[f]; k[f] = d[f]
    if d['occupation'] and not k['occupation'] and not k['description']: was['occupation'], now['occupation'] = None, d['occupation']; k['occupation'] = d['occupation']
    if k['sex'] == 'U' and d['sex'] != 'U': was['sex'], now['sex'] = 'U', d['sex']; k['sex'] = d['sex']
    x, y = family(k['component']), family(d['component'])
    if x != y: fam[max(x, y)] = min(x, y)
    into[drop] = keep; P.pop(drop); out.append(dict(keep=keep, drop=drop, name=k['name'], because=because, moved=moved, was=was, now=now)); joined[because[-1]] += 1

done = 0
for a, b in pairs:
    usual = frozenset((a, b)) in common; a, b = top(a), top(b)
    if a == b: continue
    x, y = P.get(a), P.get(b)
    if not x or not y: continue
    m = plan(a, b)
    if m is None: continue
    because = ['same_name', 'same_birth']; pa, pb = around(a, 'P', True), around(b, 'P', True)
    if exact(x['death_date']) and x['death_date'] == y['death_date']: because.append('same_death')
    if place(x['birth_place']) and place(x['birth_place']) == place(y['birth_place']): because.append('same_place')
    if pa & pb or len(m) > 1: because.append('same_family')
    if len(because) < 3: why['only name and birth date'] += 1; continue
    if because[2:] == ['same_place'] and usual: why['a common name in that place'] += 1; continue
    if len(because) < 4 and x['component'] != y['component'] and family(x['component']) != family(y['component']) and x['component'] in large and y['component'] in large: why['two large families'] += 1; continue
    merge(a, b, because); done += 1
    for f, g in m[1:]: merge(f, g, ['same_name' if clean(P[top(f)]['name']) == clean(P[top(g)]['name']) else 'like_name', 'merged_child'])
with open(f'{OUT}/merges.jsonl', 'w') as f:
    for m in out: f.write(json.dumps(m, ensure_ascii=False) + '\n')
json.dump({x: family(x) for x in fam}, open(f'{OUT}/families.json', 'w'))
print(len(pairs), 'pairs;', done, 'of them joined;', len(out), 'merges with the parents;', sum(1 for m in out if m['now']), 'gain a detail;', len(fam), 'families joined to another'); print('left alone:', dict(why.most_common())); print(Counter(tuple(m['because']) for m in out).most_common())
