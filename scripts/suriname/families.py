"""Second step: builds families from the Suriname records: slave registers 1830-1863, birth certificates 1828-1921, death certificates 1845-1915."""
import csv,re,sys,collections,duckdb
import pandas as pd
import unicodedata
fold=lambda s:''.join(c for c in unicodedata.normalize('NFD',s) if not unicodedata.combining(c)).lower()
SRC='data/raw/suriname'
SHIFT=int(sys.argv[1]) if len(sys.argv)>1 else 0   # for the test of chance matches
def nk(x): return re.sub(r'(.)\1+',r'\1',re.sub(r'[^a-z]','',re.sub(r'\(.*?\)','',fold(x or '')).replace('ij','y').replace('ph','f').replace('th','t').replace('c','k').replace('z','s').replace('y','i')))
BAD=re.compile(r'onbekend|niet vermeld|vermeld|@|register|immigrant|nommer|nummer|contract|levenloos|\bno\b|\d|onleesbaar|geen naam|overleden',re.I)
def ok(x): return bool(x) and x==x and not BAD.search(x) and x.strip() not in('#','') 
def T(x): 
    x=re.sub(r'\s*\$\s*',' ',x or '').replace('ij','ij'); return re.sub(r'\s+',' ',x).strip()
def full(f,p,s): 
    if not ok(f): return '',''
    s_=s if ok(s) else ''; p_=p if isinstance(p,str) and ok(p) and s_ else ''
    return ' '.join(x for x in (T(f),T(p_),T(s_)) if x), (nk(f)+'|'+nk(s_) if s_ and nk(s_) and len(nk(f))>1 else '')
def iso(d):
    m=re.fullmatch(r'\s*(\d{1,2})-(\d{1,2})-(\d{4})\s*',d or ''); 
    return f'{m[3]}-{int(m[2]):02}-{int(m[1]):02}' if m and 1<=int(m[2])<=12 and 1<=int(m[1])<=31 else None
def years(a):
    a=(a or '').lower(); 
    if not a or a in('#','@'): return None
    m=re.match(r'\s*(?:circa|ca\.?|ongeveer)?\s*(\d{1,3})\s*(jaar|jaren|$|1/2)',a)
    if m: return int(m[1])
    if re.search(r'maand|dag|week|weken|uur|uren',a): return 0
P=[]   # name,key,sex,yb,bdate,ydate,ddate,bplace,occ,desc,cite,kind,ext
def add(**k): k.setdefault('kids',[]); P.append(k); return len(P)-1
L=[]   # type,a,b,status,cite
rd=lambda f:pd.read_csv(f,dtype=str,keep_default_na=False)
# --- people held in slavery
c=duckdb.connect(SRC+'/work.duckdb')
from itertools import groupby
cu=c.execute("select * from s order by Id_person::int,StartEntryYear nulls last"); hd=[x[0] for x in cu.description]; s=[dict(zip(hd,x)) for x in cu.fetchall()]
sid={}
for i,g in groupby(s,key=lambda r:int(r['Id_person'])):
    g=list(g); em=[r for r in g if r['Serieregister']=='1863' and r['Family_name']]; reg=[r for r in g if r['Serieregister']!='1863']
    nm=collections.Counter(T(re.sub(r'\(.*?\)|\bgedoopt\b.*|\bof\b.*','',r['Name_enslaved'] or '')) for r in g).most_common(1)[0][0]
    if BAD.search(nm) and not re.search(r'\d',nm) or not nm: nm=''
    nm=re.sub(r'\s*\d+e?$','',nm)
    ys=[int(r['Year_birth']) for r in g if r['Year_birth'] and r['Year_birth'].isdigit()]; bd=None
    for r in g:
        if r['Day_birth'] and r['Month_birth'] and r['Year_birth']: bd=iso(f"{r['Day_birth']}-{r['Month_birth']}-{r['Year_birth']}") or bd
    yb=collections.Counter(ys).most_common(1)[0][0] if ys else None
    if bd: yb=int(bd[:4])
    dd=None;dy=None
    for r in g:
        if r['Year_death'] and r['Year_death'].isdigit(): dy=int(r['Year_death']); dd=iso(f"{r['Day_death']}-{r['Month_death']}-{r['Year_death']}") or str(dy)
    pl=next((r['Plantation'] for r in reversed(g) if r['Plantation']),None); ow=next((r['Name_owner'] for r in reversed(g) if r['Name_owner']),None)
    fn,key=(full(em[0]['First_name'],None,em[0]['Family_name']) if em else ('',''))
    last=max((int(r['EndEntryYear'] or 0) if (r['EndEntryYear'] or '0').isdigit() else 0) for r in g)
    where=f"at the plantation {pl}" if pl else "by a private owner"
    desc=f"Held in slavery in Suriname {where}"+(f". Registered as {nm} until emancipation in 1863" if fn and nm and nk(nm) not in nk(fn) else ". Emancipated in 1863" if fn else '')
    inv=next(((r['Inventory_number'],r['Folio_number'],r['Serieregister']) for r in reversed(reg) if r['Inventory_number']),None)
    cite=f"Slave registers of Suriname, person {i}"+(f"; register {inv[2]}, inventory {inv[0]}, folio {inv[1]}" if inv else '')+("; emancipation register 1863" if em else '')
    sx={'male':'M','female':'F'}.get(next((r['Sex'] for r in g if r['Sex']),None),'U')
    occ=next((r['Occupation'] for r in em if r['Occupation'] and ok(r['Occupation'])),None)
    sid[i]=add(name=fn or nm,key=key,sex=sx,yb=yb,bd=bd or (str(yb) if yb else None),dy=dy,dd=dd,bp=None,occ=occ,desc=desc,cite=cite,k='S',ext=f'slave-{i}',reg=nm)
mum=dict(c.execute("select kid,min(mum) from mc group by 1 having count(*)=1").fetchall()); em=dict(c.execute("select kid,mum from em_mum where n=1").fetchall())
stat=collections.Counter()
for k in set(mum)|set(em):
    a,b=mum.get(k),em.get(k)
    if a and b and a!=b: stat['mother conflict']+=1; continue
    stat['mother both' if a and b else 'mother one']+=1
    L.append(['P',sid[a or b],sid[k],'recorded' if a and b else 'probable','Slave registers of Suriname, mother named in the register'+(' and in the emancipation register' if a and b else '') if a else 'Emancipation register of Suriname, 1863'])
# --- certificates
for r in rd(SRC+'/paramaribo_births.csv').to_dict('records'):
    bd=iso(r['birth_date']) or iso(r['cert_date']); 
    if not bd or int(bd[:4])>1915: stat['birth skipped, recent or undated']+=1; continue
    y=int(bd[:4]); cite=f"Birth certificate, Paramaribo {bd[:4]}, inventory {r['inventory_number']}, {r['id']}"
    n,k=full(r['child_fname'],r['child_prefix'],r['child_sname'])
    kid=add(name=n,key=k,sex={'male':'M','female':'F'}.get(r['child_sex'],'U'),yb=y,bd=bd,dy=None,dd=None,bp='Paramaribo, Suriname',occ=None,desc=None,cite=cite,k='B',ext='birth-'+r['id'])
    for w,sx in(('moth','F'),('fath','M')):
        n,k=full(r[w+'_fname'],r[w+'_prefix'],r[w+'_sname'])
        if n and k:
            o=r.get(w+'_occ'); p=add(name=n,key=k,sex=sx,yb=None,bd=None,dy=None,dd=None,bp=None,occ=T(o) if o and ok(o) else None,desc=None,cite=cite,k='R',ext=f'birth-{r["id"]}-{w}',kids=[y])
            L.append(['P',p,kid,'recorded',cite])
for r in rd(SRC+'/suriname_deaths.csv').to_dict('records'):
    dd=iso(r['death_date']) or iso(r['cert_date'])
    if not dd: continue
    a=years(r['dec_age']); y=int(dd[:4])-a if a is not None and a<115 else None; cite=f"Death certificate, Suriname {dd[:4]}, inventory {r['inventory_number']}, {r['id']}"
    n,k=full(r['dec_fname'],r['dec_prefix'],r['dec_sname']); bp=r['dec_birthplace']; bp=T(bp) if ok(bp) else None
    if bp and re.search(r'surin|kolonie',bp,re.I): bp='Suriname'
    if bp and re.search(r'brit',bp,re.I) and re.search('ind',bp,re.I): bp='British India'
    o=r['dec_occ']
    d=add(name=n,key=k,sex={'male':'M','female':'F'}.get(r['dec_sex'],'U'),yb=y,bd=None if y is None else f'about {y}' if a else str(y),dy=int(dd[:4]),dd=dd,bp=bp,occ=T(o) if ok(o) and not re.match('zonder|geen',o,re.I) else None,desc=None,cite=cite,k='D',ext='death-'+r['id'],age=a)
    if not n: P[d]['key']=''
    pr=[]
    for j in('1','2'):
        n,k=full(r['parent_fname_'+j],r['parent_prefix_'+j],r['parent_sname_'+j]); sx={'male':'M','female':'F'}.get(r['parent_sex_'+j],'U')
        if n and k:
            p=add(name=n,key=k,sex=sx,yb=None,bd=None,dy=None,dd=None,bp=None,occ=None,desc=None,cite=cite,k='R',ext=f'death-{r["id"]}-parent{j}',kids=[y] if y else [int(dd[:4])-30]); P[p]['soft']=y is None; pr.append(p); L.append(['P',p,d,'recorded',cite])
    for j in('1','2','3','4'):
        n,k=full(r['spouse_fname_'+j],r['spouse_prefix_'+j],r['spouse_sname_'+j])
        if n and k: p=add(name=n,key=k,sex={'M':'F','F':'M'}.get(P[d]['sex'],'U'),yb=None,bd=None,dy=None,dd=None,bp=None,occ=None,desc=None,cite=cite,k='R',ext=f'death-{r["id"]}-spouse{j}'); P[p]['sp']=y; L.append(['S',d,p,'recorded',cite])
# --- one person, several records
N=len(P); up=list(range(N))
def top(x):
    while up[x]!=x: up[x]=up[up[x]]; x=up[x]
    return x
par=collections.defaultdict(list)
for t,a,b,_,_ in L:
    if t=='P': par[b].append(a)
bykey=collections.defaultdict(list)
for i,p in enumerate(P):
    if p['key']: bykey[p['key']].append(i)
def mk(i,s): return {P[a]['key'] for a in par[i] if P[a]['sex']==s}
def join(a,b,why): 
    a,b=top(a),top(b)
    if a!=b: up[max(a,b)]=min(a,b); stat[why]+=1
def pair(xs,ys,test,why):
    c=[(x,y) for x in xs for y in ys if P[x]['sex'] in('U',P[y]['sex']) or P[y]['sex']=='U']; c=[(x,y) for x,y in c if test(x,y)]
    cx=collections.Counter(x for x,_ in c); cy=collections.Counter(y for _,y in c); r=[(x,y) for x,y in c if cx[x]==1 and cy[y]==1]
    for x,y in r: join(x,y,why)
for key,ids in bykey.items():
    B=[i for i in ids if P[i]['k']=='B']; D=[i for i in ids if P[i]['k']=='D' and P[i]['yb'] is not None]; S=[i for i in ids if P[i]['k']=='S' and P[i]['yb'] is not None and not P[i]['dy']]
    long=len(key.split('|')[0])>=9
    def bd(x,y):
        g=abs(P[x]['yb']-P[y]['yb']+SHIFT); a=P[y].get('age') or 0
        if g>1+a//12 or P[x]['bd']>P[y]['dd'] and not SHIFT: return False
        mx,my=mk(x,'F'),mk(y,'F'); fx,fy=mk(x,'M'),mk(y,'M')
        if mx and my: return bool(mx&my)
        return (bool(fx&fy) if fx and fy else long and g<=1+a//20)
    pair(B,D,bd,'birth = death')
    pair(S,D,lambda x,y:abs(P[x]['yb']-P[y]['yb']+SHIFT)<=(8 if long else 4) and P[y]['dy']>=1863 and (P[y]['bp'] or 'Suriname') not in('British India','China'),'emancipated = death')
    # parents and spouses named in certificates: one person if the ages allow it
    for sx in 'FM':
        R=sorted((i for i in ids if P[i]['k']=='R' and P[i]['sex']==sx and P[i]['kids']),key=lambda i:P[i]['kids'][0])
        if not R: continue
        span=32 if sx=='F' else 40; lo,hi=(13,50) if sx=='F' else (15,70); groups=[[R[0]]]
        for i in R[1:]:
            if P[i]['kids'][0]-P[groups[-1][0]]['kids'][0]<=span: groups[-1].append(i)
            else: groups.append([i])
        A={}
        for i in ids:
            if P[i]['k'] in 'BDS' and P[i]['yb'] is not None and P[i]['sex'] in (sx,'U'): A.setdefault(top(i),[]).append(i)
        for g in groups:
            if not long and len(g)>12: stat['common name left apart']+=len(g); continue
            if long or len(groups)==1:
                for i in g[1:]: join(g[0],i,'same parent')
            k0,k1=P[g[0]]['kids'][0],P[g[-1]]['kids'][0]
            fit=[t for t,m in A.items() if all(lo<=k0-P[i]['yb']+SHIFT and k1-P[i]['yb']+SHIFT<=hi+(8 if P[i]['k']=='D' else 2) and (P[i]['dy'] is None or P[i]['dy']>=k1-(1 if sx=='M' else 0)) for i in m)]
            if len(fit)==1 and (long or len(groups)==1): join(fit[0],g[0],'parent = '+''.join(sorted({P[i]['k'] for i in A[fit[0]]})))
print('shift',SHIFT,dict(stat))
if SHIFT: sys.exit()
# spouses: join to the person who has children with the same partner
cl=collections.defaultdict(list)
for i in range(N): cl[top(i)].append(i)
coup=collections.defaultdict(set)
kids=collections.defaultdict(set)
for t,a,b,_,_ in L:
    if t=='P': kids[top(b)].add(top(a))
for k,ps in kids.items():
    for a in ps:
        for b in ps:
            if a!=b: coup[a].add(b)
for t,a,b,_,_ in L:
    if t=='S':
        m=[x for x in coup[top(a)] if P[b]['key'] in {P[i]['key'] for i in cl[x]}]
        if len(m)==1: join(m[0],b,'spouse = parent')
# --- write
rank={'S':0,'B':1,'D':2,'R':3}; cl=collections.defaultdict(list)
for i in range(N): cl[top(i)].append(i)
good={}; links={}
for t,a,b,st,ci in L:
    a,b=top(a),top(b)
    if a==b: stat['self link']+=1; continue
    if t=='S' and a>b: a,b=b,a
    o=links.get((t,a,b)); 
    if not o or (o[0]=='probable' and st=='recorded'): links[(t,a,b)]=(st,ci)
# at most one mother and one father
pc=collections.defaultdict(lambda:collections.defaultdict(set))
def person(t):
    m=sorted(cl[t],key=lambda i:rank[P[i]['k']]); f=lambda k:next((P[i][k] for i in m if P[i][k]),None)
    b=[i for i in m if P[i]['k']=='B']; bd=P[b[0]]['bd'] if b else f('bd'); d=[i for i in m if P[i]['k']=='D']
    nm=next((P[i]['name'] for i in m if P[i]['name'] and P[i]['key']),None) or f('name')
    if not nm:  nm=None
    cites=[]; [cites.append(P[i]['cite']) for i in m if P[i]['cite'] not in cites]
    return dict(ext=P[m[0]]['ext'],name=nm,sex=next((P[i]['sex'] for i in m if P[i]['sex']!='U'),'U'),bd=bd,dd=(P[d[0]]['dd'] if d else f('dd')),bp=f('bp'),occ=f('occ'),desc=f('desc'),cite=' | '.join(cites[:6])+(f' | and {len(cites)-6} more' if len(cites)>6 else ''),n=len(cites))
Q={t:person(t) for t in cl}
for (t,a,b) in links:
    if t=='P': pc[b][Q[a]['sex']].add(a)
drop=set()
for b,x in pc.items():
    for sx,ps in x.items():
        if len(ps)>1 and sx!='U':
            stat['two of one parent']+=1
            names={P[i]['key'] for p in ps for i in cl[p] if P[i]['key']}
            for a in ps:
                if links[('P',a,b)][0]=='probable' or len(names)>1: drop.add(('P',a,b))
yr=lambda x:int(re.search(r'\d{4}',x)[0]) if x and re.search(r'\d{4}',x) else None
use=set(); out=[]
for k,(st,ci) in links.items():
    t,a,b=k
    if k in drop: stat['dropped, unclear parent']+=1; continue
    if not Q[a]['name'] or not Q[b]['name']: stat['unnamed']+=1; continue
    if t=='P':
        x,y,z=yr(Q[a]['bd']),yr(Q[b]['bd']),yr(Q[a]['dd'])
        if x and y and not 12<=y-x<=(55 if Q[a]['sex']=='F' else 85) or (z and y and y>z+1): stat['impossible']+=1; continue
    out.append((t,Q[a]['ext'],Q[b]['ext'],st,ci)); use|={a,b}
w=csv.writer(open(SRC+'/people.csv','w')); w.writerow(['ext','name','sex','bd','dd','bp','occ','descr','cite','records'])
for t in use: q=Q[t]; w.writerow([q[k] for k in('ext','name','sex','bd','dd','bp','occ','desc','cite','n')])
w=csv.writer(open(SRC+'/links.csv','w')); w.writerow(['type','a','b','status','cite']); w.writerows(out)
g={e:e for t in out for e in t[1:3]}
def f(x):
    while g[x]!=x: g[x]=g[g[x]]; x=g[x]
    return x
for t in out:
    a,b=f(t[1]),f(t[2]); g[a]=b
z=collections.Counter(f(x) for x in g); print(dict(stat)); print('people',len(use),'links',collections.Counter((o[0],o[3]) for o in out),'families',len(z),z.most_common(5))
