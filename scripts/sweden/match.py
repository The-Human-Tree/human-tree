import csv,collections,pickle,sys,re
sys.path.insert(0,'.');from clean import *
csv.field_size_limit(10**9)
P={int(r['n']):r for r in csv.DictReader(open('people.csv',encoding='utf8'))}
kids=collections.defaultdict(list);par=collections.defaultdict(list);sp=collections.defaultdict(set)
for l in csv.DictReader(open('links.csv',encoding='utf8')):
    a,b=int(l['a']),int(l['b'])
    if l['type']=='P': kids[a].append(b);par[b].append(a)
    else: sp[a].add(b);sp[b].add(a)
H={}
for r in csv.reader(open('here.tsv',encoding='utf8'),delimiter='\t',quoting=csv.QUOTE_NONE):
    r=[None if x=='\\N' else x for x in r]; H[int(r[0])]=dict(zip('id name sex bd by dd dy bp dp src comp hid'.split(),r))
hp=collections.defaultdict(list);hc=collections.defaultdict(list);hs=collections.defaultdict(set)
for l in csv.reader(open('herelinks.tsv'),delimiter='\t'):
    a,b=int(l[1]),int(l[2])
    if l[0]=='P': hp[b].append(a);hc[a].append(b)
    else: hs[a].add(b);hs[b].add(a)
GIVEN=collections.Counter(fold(p['name'].split()[0]) for p in P.values() if p['ext'][0]=='b'); GIVEN={g for g,n in GIVEN.items() if n>=60}
sn=lambda n:{t for t in set().union(*(snkey(None,t) for t in n.split()[1:])) if t[1:] not in GIVEN and t not in('=von','=af','=de','=den','=van')} if len(n.split())>1 else set()
def stems(g): return {SPELL.get(t[:-1] if t.endswith('s') else t,t[:-1] if t.endswith('s') else t) for t in (gnkey(None,g.split()[0]) or '').split()}
gt=lambda n:{SPELL.get(t,t) for t in fold(n).split()}
by=collections.defaultdict(list)
for n,p in P.items():
    if p['bd']: by[p['bd']].append(n)
st=collections.Counter(); ok={}
first=lambda n:SPELL.get(fold(n.split()[0]).strip(),fold(n.split()[0]).strip()) if n.split() else ''
def same(x,y):
    """parents: a name the tree has against a name in the register"""
    a,b=x['name'],y['name']; return ('U' in(x['sex'],y['sex']) or x['sex']==y['sex']) and (bool({t for t in gt(a)&gt(b) if len(t)>2} and sn(a)&sn(b)) or (first(a)==first(b) and bool(sn(a)&sn(b))))
AREA=re.compile(r'(?i)malmö|lund|skåne|blekinge|karlskrona|kristianstad|helsingborg|landskrona|ystad|jämtland|östersund|härnösand|sollefteå|kramfors|sweden|parish|socken|församling|halland|ångermanland')
for i,h in H.items():
    if not h['bd'] or h['bd'] not in by or h['hid']=='t': continue
    c=[]; hg={t for t in gt(h['name'].rsplit(' ',1)[0]) if len(t)>2}; hsn=sn(h['name'])
    for n in by[h['bd']]:
        p=P[n]
        if 'U' not in(p['sex'],h['sex']) and p['sex']!=h['sex']: continue
        f=[P[x] for x in par[n]]; own=sn(p['name']); fam=set().union(own,*[sn(x['name']) for x in f]); pat=set().union(*[stems(x['name']) for x in f if x['sex']=='M']) if f else set()
        given={t for t in gt(p['name']) if len(t)>2}-{t[1:] for t in fam}
        if not hg&given: continue
        house={t for t in hsn&fam if t[0]=='='}; patro=bool(hsn&(pat|own)) or bool(hsn&fam)
        dd=bool(h['dd'] and p['dd'] and len(h['dd'])==10 and h['dd']==p['dd'])
        if h['dd'] and p['dd'] and len(h['dd'])==10 and not dd: continue
        kp=[H[x] for x in hp[i] if x in H]; pm=sum(any(same(x,y) for y in f) for x in kp)
        clash=any(x['sex']==y['sex'] and not same(x,y) for x in kp for y in f)
        where=bool(h['bp'] and (AREA.search(h['bp']) or (p['bp'] and p['bp'].split(',')[0].split()[0].lower() in h['bp'].lower())))
        if clash and not pm: continue
        score=3*bool(house)+3*dd+4*pm+(2 if where else 0)+(1 if first(h['name'])==first(p['name']) else 0)+(1 if patro else 0)
        if (house and (pm or dd or where or first(h['name'])==first(p['name']) and len(hg&given)>1 or not h['bp'])) or (patro and first(h['name'])==first(p['name']) and (dd or where and len(hg&given)==len(hg) or pm==2)): c.append((score,n))
    c.sort(reverse=True)
    if not c: continue
    if len(c)>1 and c[0][0]-c[1][0]<3: st['unclear']+=1; continue
    ok.setdefault(c[0][1],[]).append((c[0][0],i))
M={n:v[0][1] for n,v in ok.items() if len(v)==1}; st['one entry fits two']+=sum(len(v)>1 for v in ok.values()); st['same person']=len(M)
def tie(a,i):
    """a is the person i of the tree"""
    if a in M: return False
    if i in used: return False
    M[a]=i; used.add(i); return True
used=set(M.values()); grew=True
while grew:
    grew=False
    for n,i in list(M.items()):
        for y in par[n]:
            for x in hp[i]:
                if x in H and y not in M and same(H[x],P[y]) and tie(y,x): grew=True; st['parents']+=1
        for y in sp[n]:
            for x in hs[i]:
                if x in H and y not in M and same(H[x],P[y]) and tie(y,x): grew=True; st['partners']+=1
        for y in kids[n]:
            c=[x for x in hc[i] if x in H and x not in used and H[x]['bd'] and H[x]['bd']==P[y]['bd'] and gt(H[x]['name'])&gt(P[y]['name'])]
            if len(c)==1 and y not in M and tie(y,c[0]): grew=True; st['children']+=1
print(st,len(M)); import random; random.seed(2)
for n in random.sample(sorted(M),50):
    h=H[M[n]]; p=P[n]; print(M[n],h['name'],h['bd'],h['bp'],h['dd'],[H[x]['name'] for x in hp[M[n]] if x in H],'||',p['name'],p['bd'],p['bp'].split(',')[0],p['dd'],[P[x]['name'] for x in par[n]])
pickle.dump(M,open('match.pkl','wb'))
