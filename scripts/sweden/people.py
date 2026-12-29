"""Puts births, parents, marriages and deaths together into people and links: people.csv and links.csv."""
import pickle,sys,collections,csv,re
sys.path.insert(0,'.')
from clean import *
B=pickle.load(open('births2.pkl','rb')); K=pickle.load(open('couples.pkl','rb')); W=pickle.load(open('marriages.pkl','rb')); D=pickle.load(open('deaths.pkl','rb')); J=pickle.load(open('join1.pkl','rb')); E2=pickle.load(open('join2.pkl','rb')); E3=pickle.load(open('join3.pkl','rb'))
st=collections.Counter()
DROP=re.compile(r'(?i)^(barn|dödfött?.*|odöpt.*|gosse|flicka|son|dotter|okänd.*|anonym|n)$')
import statistics
for k in K:
    b=[B[i] for i in k['b']]; k.update(fg=b[0]['fgk'],mg=b[0]['mgk'],med=statistics.median(k['mby']) if k['mby'] else None); v=[x['fby'] for x in b if x['fby']]; k['fm']=statistics.median(v) if v else None; k['fbd']=next((x['fbd'] for x in b if x['fbd']),None)
def alike(g,h,side):
    """could the husbands (0) or wives (1) of two families be the same person, by name and age?"""
    if g>=len(K) or h>=len(K): return False
    A,C=K[g],K[h]
    if side==0: return A['fg']==C['fg'] and bool(A['fs']&C['fs'])
    return A['mg']==C['mg'] and bool(A['ms']&C['ms']) and not(A['med'] and C['med'] and abs(A['med']-C['med'])>3)
kid={}      # birth -> the birth that stands for the child
fam=[]      # (father node, mother node, [births])
for k,c in enumerate(K):
    seen={}; ch=[]
    for i in c['b']:
        o=B[i]; key=(o['dd'],o['gk'],o['sex'])
        if key in seen: kid[i]=seen[key]; continue
        seen[key]=i; kid[i]=i; ch.append(i)
    fam.append((('F',k),('M',k),ch))
for o in B:   # the register names only the mother
    if o['i'] in kid or o['fgk'] or o['fsk'] or not(o['mgk'] and o['msk'] and o['gn']) : continue
    kid[o['i']]=o['i']; fam.append((None,('O',o['i']),[o['i']])); st['mother only']+=1
wn=[w for w in J['alone'] if W[w]['m']['g'] and W[w]['m']['s'] and W[w]['f']['g'] and W[w]['f']['s']]
seenw={}
for w in sorted(wn):  # the banns and the wedding, or two copies of a register
    o=W[w]; key=(o['m']['gk'],o['m']['sk'],o['f']['gk'],o['f']['sk'],o['lan'],o['y'])
    if any(q in seenw for q in(key,key[:-1]+(o['y']-1,),key[:-1]+(o['y']+1,))): st['wedding twice']+=1; continue
    seenw[key]=w
wn=set(seenw.values())
par={}
def root(x):
    while par.get(x,x)!=x: par[x]=par.get(par[x],par[x]); x=par[x]
    return x
def union(a,b): a,b=root(a),root(b); par[a]=b if a!=b else a
att=collections.defaultdict(lambda:{'d':[],'w':[]})   # records that describe a node
def target(key):
    t,i=key
    if t=='mother': return ('M',i)
    if t=='father': return ('F',i)
    if t in('wed M','wed F'):
        s=t[-1]
        if i in J['wk']: return ('F' if s=='M' else 'M',J['wk'][i])
        return ('w'+s,i) if i in wn else None
    if i in J['dk']: k,s=J['dk'][i]; return (s,k)
    return ('d',i)
ends=[]
for i,(k,s) in J['dk'].items(): att[(s,k)]['d'].append(i)
for i,n in J['cb'].items():
    if n in kid: att[('b',kid[n])]['d'].append(i)
for w,k in J['wk'].items(): att[('F',k)]['w'].append((w,'m')); att[('M',k)]['w'].append((w,'f'))
for w in wn: att[('wM',w)]['w'].append((w,'m')); att[('wF',w)]['w'].append((w,'f'))
edges=[]
for E,q in((E2,1),(E3,2)):
    for key,n in E.items():
        if n not in kid or not B[n]['gn']: continue
        t=target(key)
        if t is None: continue
        if key[0]=='death' and t==('d',key[1]): att[t]['d']=[key[1]]
        edges.append((t,('b',kid[n]),q))
def info(nodes):
    bs=[x[1] for x in nodes if x[0]=='b']; ds=[i for x in nodes for i in att[x]['d']] if 1 else []; ws=[z for x in nodes for z in att[x]['w']]
    return bs,ds,ws
famof=collections.defaultdict(list)
for f,(a,b,ch) in enumerate(fam):
    if a: famof[a].append(f)
    famof[b].append(f)
def wrong(nodes):
    """why these records can't all be about one person, or None"""
    bs,ds,ws=info(nodes)
    if len(bs)>1: return 'two births'
    sx={'M' if x[0] in('F','wM') else 'F' for x in nodes if x[0] in('F','M','O','wM','wF')}|{B[i]['sex'] for i in bs}|{D[i]['sex'] for i in ds}; sx.discard('U')
    if len(sx)>1: return 'man and woman'
    dd=sorted({(D[i]['d'] or datetime.date(D[i]['y'],7,1)).toordinal() for i in ds})
    if dd and dd[-1]-dd[0]>21: return 'two deaths'
    kids=[B[i]['dd'] for x in nodes for f in famof[x] for i in fam[f][2]]; wd=[(W[w]['d'] or datetime.date(W[w]['y'],7,1)).toordinal() for w,_ in ws]
    b=B[bs[0]]['dd'] if bs else None
    if b is not None:
        if kids and min(kids)-b<14.5*365: return 'a parent too young'
        if kids and max(kids)-b>(52 if sx=={'F'} else 80)*365: return 'a parent too old'
        if wd and min(wd)-b<14.5*365: return 'married too young'
        if dd and dd[0]<b-1: return 'died before birth'
        if dd and dd[0]-b>106*365: return 'too old'
    if dd:
        if kids and max(kids)>dd[-1]+(1 if sx=={'F'} else 290): return 'a child after death'
        if wd and max(wd)>dd[-1]: return 'married after death'
    f=[f for x in nodes for f in famof[x]]
    sp=sorted((min(B[i]['dd'] for i in fam[g][2]),max(B[i]['dd'] for i in fam[g][2]),g) for g in f)
    for (a,b_,g),(c,d_,h) in zip(sp,sp[1:]):
        if c<b_ and not alike(g,h,0 if 'F' in sx else 1): return 'two families at once'
    return None
def groups():
    g=collections.defaultdict(list)
    for x in list(par): g[root(x)].append(x)
    return g
bad0=collections.Counter()
for x in list(att):  # deaths and weddings that don't fit the person they were joined to on their own
    e=wrong([x])
    if e: bad0[e]+=1; st['records detached']+=len(att[x]['d']); att[x]['d']=[]
print('single',bad0)
for a,b,q in edges: union(a,b)
bad=collections.Counter(); broken=set()
for r,x in groups().items():
    e=wrong(x)
    if e: bad[e]+=1; broken|=set(x)
print('people whose records contradict each other, taken apart',bad,'of',len(groups()))
par.clear(); kept=[(a,b,q) for a,b,q in edges if a not in broken]; [union(a,b) for a,b,q in kept]
# the same husband and wife found in two places: if one is the same person, a partner of the same name is too
twin=0
for r,x in list(groups().items()):
    f=[f for z in x for f in famof[z]]
    for i,g in enumerate(f):
        for h in f[i+1:]:
            side=0 if any(z==fam[g][1] for z in x) else 1
            if not alike(g,h,side): continue
            p,q=fam[g][side],fam[h][side]
            if root(p)!=root(q): union(p,q); twin+=1; edges.append((p,q,9))
E=groups(); late=0
for r,x in E.items():
    if wrong(x): late+=1
print('partners joined',twin,'of which contradict',late)
if late:
    bads={z for x in E.values() if wrong(x) for z in x}; par.clear(); [union(a,b) for a,b,q in kept+[e for e in edges if e[2]==9] if not(q==9 and (a in bads or b in bads))]
    left={z for x in groups().values() if wrong(x) for z in x}; print('still wrong',len(left))
    if left: k2=[(a,b) for a,b,q in kept+[e for e in edges if e[2]==9] if a not in left and b not in left and not(q==9 and (a in bads or b in bads))]; par.clear(); [union(a,b) for a,b in k2]
# everybody
mem=collections.defaultdict(set)
for f,(a,b,ch) in enumerate(fam):
    named=[i for i in ch if B[i]['gn'] and not DROP.match(B[i]['gn'])]
    if not named: st['families without a named child']+=1
    for x in(a,b): 
        if x: mem[root(x)].add(x)
    for i in named: mem[root(('b',i))].add(('b',i))
for w in wn: mem[root(('wM',w))].add(('wM',w)); mem[root(('wF',w))].add(('wF',w))
for x in list(par): 
    if x[0]=='d' and root(x) in mem: mem[root(x)].add(x)
PROV={'Malmöhus län':'Skåne','Kristianstads län':'Skåne','Blekinge län':'Blekinge','Hallands län':'Halland','Jämtlands län':'Jämtland','Västernorrlands län':'Västernorrland','Gotlands län':'Gotland'}
place=lambda o:', '.join(x for x in(o['par'] if o['par'] and o['par']!='?' else None,PROV.get(o['lan']),'Sweden') if x)
def ref(t,o):
    """kind : number of the entry : scan : parish : archive and volume : page"""
    a,v,p,img=o['src']; t_=lambda x:re.sub(r'\s+',' ',(x or '').replace('|',' ')).strip()
    img=t_(img); img=img if re.match(r'^[A-Z]?\d{7,8}(_\d{5})?$',img) else img.zfill(8) if re.match(r'^\d{5,7}$',img) else ''
    vol=t_(v).replace(':','/'); p=t_(p).replace(':','.')
    return ':'.join((t,o['id'],img,fix(o['par']) if o['par'] and o['par']!='?' else '',t_(a)+('/'+vol if vol else ''),p)).rstrip(':')
def best(c): return c.most_common(1)[0][0] if c else None
NOJ=re.compile(r'(?i)^(hustru|jungfru|änka|änkling|enka|fru|fröken|mamsell|son|dotter|dräng|piga|drängen|pigan|okänd|dito|d:o|barn|flicka|gosse|dr|p|p\.|dr\.|ogift|gift|-+|hemmason|hemmadotter|hemmansägaredotter|.*dotter|.*hustru|.*änka)$')
WORK={'barnmorska','lärarinna','sömmerska','småskollärarinna','folkskollärarinna','sjuksköterska','handlerska','hushållerska','kokerska','mejerska'}
def trade(o,sex):
    if not o: return ''
    o=o.lower().strip(' .,'); return '' if len(o)<4 or (sex=='F' and o not in WORK) else o
P=[]; num={}; nl=0
def dval(o,ok): return o['d'].isoformat() if o['d'] and ok(o['kind']) else None
for r,x in mem.items():
    bs,ds,ws=info(x); g=collections.Counter(); s=collections.Counter(); occ=collections.Counter(); recs=[]
    for z in x:
        for f in famof[z]:
            for i in fam[f][2]:
                o=B[i]; 
                if z[0]=='F': g[o['fg']]+=1; s[o['fs']]+=1; occ[o['focc']]+=1
                else: g[o['mg']]+=1; s[o['ms']]+=1
    for w,k in ws:
        o=W[w][k]; g[o['g']]+=1; s[o['s']]+=1.5; occ[o['occ']]+=.5; recs.append(ref('sew',W[w]))
    for i in ds:
        o=D[i]; recs.append(ref('sed',o))
        if o['sn']: s[o['sn']]+=1; g[o['gn']]+=.5; occ[o['occ']]+=.4
    for c in(g,s,occ): c.pop(None,None)
    for k in [k for k in occ if NOJ.match(k) or len(k)>60]: del occ[k]
    woman=any(z[0] in('M','O','wF') for z in x)
    if woman:
        dt=collections.Counter({k:v for k,v in s.items() if 'dotter' in k}); s=dt or s
    b=B[bs[0]] if bs else None
    if b: recs.insert(0,ref('seb',b)); given=b['gn']
    else: given=best(g)
    if b and g and s and len(given.split())==1 and 0: given=best(g)
    name=' '.join(y for y in(given,best(s)) if y)
    if not name: st['no name']+=1; continue
    sex='F' if woman else 'M' if any(z[0] in('F','wM') for z in x) else b['sex'] if b else 'U'
    exact={W[w][k]['bd'] for w,k in ws if W[w][k]['bd']}|{K[z[1]]['mbd'] if z[0]=='M' else K[z[1]]['fbd'] for z in x if z[0] in 'FM' and len(z[0])==1}; exact.discard(None)
    bd=dval(b,lambda k:(k or 'födelse')=='födelse') if b else (next(iter(exact)).isoformat() if len(exact)==1 else None)
    if b and not bd and len(exact)==1 and next(iter(exact)).year==b['y']: bd=next(iter(exact)).isoformat()
    by=b['y'] if b else int(bd[:4]) if bd else None; est=None
    if not by:
        a=[D[i]['b'].year for i in ds if D[i]['b'] and (D[i]['prec'] or 999)<=400]+[W[w][k]['by'] for w,k in ws if W[w][k]['by']]+[int(K[z[1]]['med'] if z[0]=='M' else K[z[1]]['fm']) for z in x if z[0] in('F','M') and (K[z[1]]['med'] if z[0]=='M' else K[z[1]]['fm'])]
        if a: est=sorted(a)[len(a)//2]
    dd=next((v for v in(dval(D[i],lambda k:(k or 'död')=='död' ) for i in ds) if v),None); dy=D[ds[0]]['y'] if ds else None
    if not recs:   # a parent known only from the births of the children
        z=min((i for z in x for f in famof[z] for i in fam[f][2]),key=lambda i:B[i]['dd']); recs=[ref('seb',B[z])]; src0=('f' if sex=='M' else 'm')+B[z]['id']
    z0=min(x); 
    ext='b'+b['id'] if b else {'F':'f','M':'m','O':'m'}.get(z0[0]) and {'F':'f','M':'m','O':'m'}[z0[0]]+(B[min(K[z0[1]]['b'])]['id'] if z0[0] in 'FM' else B[z0[1]]['id']) or {'wM':'g','wF':'w'}[z0[0]]+W[z0[1]]['id']
    num[r]=len(P)
    P.append(dict(ext=ext,name=name[:120],sex=sex,by=by or '',bd=bd or '',dy=dy or '',dd=dd or '',bp=place(b) if b else '',dp=place(D[ds[0]]) if ds else '',occ=trade(best(occ),sex),est=est or '',cite=' | '.join(dict.fromkeys(recs[:4])),records=len(recs)+sum(len(fam[f][2]) for z in x for f in famof[z]),
      parents='',k=len(x)))
    st['with birth and family of their own']+=bool(b and (ws or any(famof[z] for z in x))); st['with a death']+=bool(ds)
L={}
def link(t,a,b,c):
    a,b=num.get(root(a)),num.get(root(b))
    if a is None or b is None or a==b: return
    if t=='S' and a>b: a,b=b,a
    if (t,a,b) not in L: L[t,a,b]=c
for f,(a,b,ch) in enumerate(fam):
    if a and any(('b',i) in mem.get(root(('b',i)),()) for i in ch): link('S',a,b,ref('seb',B[ch[0]]))
    for i in ch:
        if ('b',i) in mem.get(root(('b',i)),()):
            if a: link('P',a,('b',i),'')
            link('P',b,('b',i),'')
for w in wn: link('S',('wM',w),('wF',w),'')
for w,k in J['wk'].items():
    a,b=num.get(root(('F',k))),num.get(root(('M',k)))
    if a is not None and b is not None: L['S',min(a,b),max(a,b)]=''
used={x for k in L for x in k[1:]}; print('without a relative, left out',len(P)-len(used))
np_=collections.Counter(b for t,a,b in L if t=='P'); print('more than two parents',sum(v>2 for v in np_.values()))
three={b for b,v in np_.items() if v>2}
assert len({p['ext'] for p in P})==len(P),'ext twice'
with open('people.csv','w',newline='',encoding='utf8') as f:
    w=csv.writer(f); w.writerow(['n',*P[0]]); [w.writerow([i,*p.values()]) for i,p in enumerate(P) if i in used]
with open('links.csv','w',newline='',encoding='utf8') as f:
    w=csv.writer(f); w.writerow(['type','a','b','cite']); [w.writerow([*k,c]) for k,c in L.items() if not(k[0]=='P' and k[2] in three)]
print(st); print('people',len(used),'links',len(L),collections.Counter(k[0] for k in L))
