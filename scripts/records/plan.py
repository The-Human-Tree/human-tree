"""Turns a set of new people and links into rows with final numbers, ready for any copy of the database.

    python -I plan.py SOURCE people.csv links.csv first_person first_link first_family out_dir

people.csv: ext,name,sex,bd,dd,bp,dp,occ,descr,cite,records   links.csv: type,a,b,status,cite
Only for sets whose people are all new. Families are numbered from first_family, the largest first."""
import csv, re, sys, collections, os
src, pf, lf, p0, l0, c0, out = sys.argv[1:8]; p0, l0, c0 = int(p0), int(l0), int(c0); os.makedirs(out, exist_ok=True)
THIS_YEAR, LIFESPAN = 2026, 110
def year(x):
    m = re.search(r'\d{4}', x or ''); return int(m[0]) if m else None
P = list(csv.DictReader(open(pf, encoding='utf8'))); L = list(csv.DictReader(open(lf, encoding='utf8')))
P.sort(key=lambda p: p['ext']); ix = {p['ext']: i for i, p in enumerate(P)}; assert len(ix) == len(P)
kin = collections.defaultdict(list)
for l in L:
    a, b = ix[l['a']], ix[l['b']]; assert a != b
    k = 30 if l['type'] == 'P' else 0; kin[a].append((b, -k)); kin[b].append((a, k))  # how many years after the relative this person was probably born
# estimated year of birth: recorded, or carried over from the nearest relatives. The same rule as scripts/compute.ts
est = {}; hops = {}
for i, p in enumerate(P):
    b, d = year(p['bd']), year(p['dd'])
    if b: est[i], hops[i] = b, 0
    elif d: est[i], hops[i] = d - 60, 1
front = list(est); d = 1
while front:
    new = {}
    for x in {y for f in front for y, _ in kin[f] if y not in est}:
        v = [est[y] + k for y, k in kin[x] if y in est]
        new[x] = round(sum(v) / len(v))
    for x, v in new.items(): est[x], hops[x] = v, d
    front = list(new); d += 1
# In a source with nothing from the last 110 years, nobody can be alive. Those without a year of their own or a dated relative count as 25 in their first record.
closed = src in ('suriname', 'sweden')
if closed:
    for i, p in enumerate(P):
        y = min((int(v) for v in re.findall(r'(?<![\d_])1[678]\d\d(?!\d)|(?<![\d_])190\d(?!\d)', p['cite'])), default=None)
        if i not in est and y: est[i], hops[i] = y - 25, 1
fam = {}; groups = []
for i in range(len(P)):
    if i in fam: continue
    g = [i]; fam[i] = 1
    for x in g:
        for y, _ in kin[x]:
            if y not in fam: fam[y] = 1; g.append(y)
    groups.append(g)
groups.sort(key=len, reverse=True); comp = {x: c0 + k for k, g in enumerate(groups) for x in g}
esc = lambda v: '\\N' if v in (None, '') else str(v).replace('\\', '\\\\').replace('\t', ' ').replace('\n', ' ').replace('\r', ' ')
hidden = 0; order = [x for g in groups for x in g]; num = {x: p0 + k for k, x in enumerate(order)}
with open(f'{out}/person.tsv', 'w', encoding='utf8') as f:
    for x in order:
        p = P[x]; b, d = year(p['bd']), year(p['dd']); e = est.get(x)
        living = not closed and d is None and (THIS_YEAR if e is None else e + min(hops[x], 6) * 25) > THIS_YEAR - LIFESPAN; hidden += living
        t = 't' if living else 'f'
        f.write('\t'.join(map(esc, [num[x], src, p['ext'], p['name'], p['sex'] or 'U', b, p['bd'], d, p['dd'], p['bp'], p.get('dp'), p['occ'], p['descr'], 0, p['records'] or 1, e, t, t, comp[x], p['cite']])) + '\n')
with open(f'{out}/link.tsv', 'w', encoding='utf8') as f:
    for k, l in enumerate(L): f.write('\t'.join(map(esc, [l0 + k, l['type'], num[ix[l['a']]], num[ix[l['b']]], src, l['status'], l['cite']])) + '\n')
print(f'people {len(P)}, links {len(L)}, families {len(groups)} (largest {len(groups[0])}), hidden because they may be living {hidden}, without a year {len(P)-len(est)}')
