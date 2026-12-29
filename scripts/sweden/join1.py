"""Finds the couple of each marriage and of each death that names a wife or husband, and the birth of each child that died.
SHIFT moves the years of the marriages and deaths, to see how often chance would do the same."""
import pickle,sys,collections,statistics,datetime,re
sys.path.insert(0,'.')
from clean import *
SHIFT=int(sys.argv[1]) if len(sys.argv)>1 else 0
B=pickle.load(open('births2.pkl','rb')); K=pickle.load(open('couples.pkl','rb')); W=pickle.load(open('marriages.pkl','rb')); D=pickle.load(open('deaths.pkl','rb'))
REG={'Malmöhus län':'S','Kristianstads län':'S','Blekinge län':'S','Hallands län':'S','Jämtlands län':'J','Västernorrlands län':'V','Gotlands län':'G'}
F={k:collections.defaultdict(collections.Counter) for k in('g','s')}
for o in B:
    for a,b in(('fgk','g'),('mgk','g')): 
        if o[a]: F[b][o['r'],a[0]][o[a]]+=1
    for a in('fsk','msk'):
        for t in o[a]: F['s'][o['r'],a[0]][t]+=1
T={k:{r:sum(c.values()) for r,c in v.items()} for k,v in F.items()}
def fr(k,r,x,v): return max(F[k][r,x][v],1)/T[k].get((r,x),1e9)
def sh(d,y): 
    if not SHIFT or not d: return d
    try: return d.replace(year=d.year+SHIFT)
    except ValueError: return d.replace(year=d.year+SHIFT,day=28)
ncp=collections.Counter()
for k in K:
    b=[B[i] for i in k['b']]; k.update(first=b[0]['dd'],last=b[-1]['dd'],y0=b[0]['y'],y1=b[-1]['y'],fg=b[0]['fgk'],mg=b[0]['mgk'],r=b[0]['r'],med=statistics.median(k['mby']) if k['mby'] else None,fbd=next((x['fbd'] for x in b if x['fbd']),None),fby=[x['fby'] for x in b if x['fby']]); k['fm']=statistics.median(k['fby']) if k['fby'] else None
    for p in k['par']: ncp[p]+=1
per=collections.Counter(z['par'] for z in B); ix=collections.defaultdict(list)
for n,k in enumerate(K):
    for t in k['ms']: ix[k['r'],k['fg'],k['mg'],t].append(n)
st=collections.Counter(); wk={}; alone=set()
def pick(c,odds=1000,lead=10):
    c.sort(key=lambda t:-t[0])
    if not c or c[0][0]<odds: return None
    if len(c)>1 and c[1][1]*lead>c[0][1]: st['ambiguous']+=1; return None
    return c[0][2]
# marriages
for w,o in enumerate(W):
    m,f=o['m'],o['f']; r=REG.get(o['lan'])
    if not(m['gk'] and m['sk'] and f['gk'] and f['sk']): continue
    st['marriages']+=1; c=[]; y=o['y']+SHIFT; seen=set()
    for t in f['sk']:
        for n in ix[r,m['gk'],f['gk'],t]:
            k=K[n]
            if n in seen or not(k['fs']&m['sk']) or not -1<=k['y0']-y<=15 or k['y1']<y: continue
            seen.add(n); x=1
            fb=f['bd'] and sh(f['bd'],0)
            if k['mbd'] and fb:
                if k['mbd']!=fb: continue
                x*=3000
            elif k['med'] and f['by']:
                d=abs(k['med']-f['by']-SHIFT); x*=9 if d<=.5 else 6 if d<=1 else 2 if d<=2 else .5 if d<=3 else 0
            if m['by'] and k['fby']:
                d=abs(k['fm']-m['by']-SHIFT); x*=9 if d<=.5 else 6 if d<=1 else 2 if d<=2 else .5 if d<=3 else 0
            if k['pl']: 
                p={m['plk'],f['plk']}-{None,''}
                if p: x*=12 if p&k['pl'] else .6
            gap=k['y0']-y; x*=6 if gap<=1 else 3 if gap<=3 else 1 if gap<=6 else .4
            same=o['par'] in k['par']; x*=(1/max(ncp[o['par']],1)*len(K)/3*.7) if same else .3
            if not x: continue
            lam=len(K)/3/15*rare(k,m,f) if 0 else len(K)/3*.08*fr('g',r,'f',m['gk'])*max(fr('s',r,'f',t) for t in k['fs']&m['sk'])*fr('g',r,'m',f['gk'])*max(fr('s',r,'m',t) for t in k['ms']&f['sk'])
            c.append((x/lam,x,n))
    if not c: alone.add(w)
    n=pick(c)
    if n is not None: wk[w]=n
u=collections.Counter(wk.values()); st['marriages joined']=len(wk); st['couples with two marriages']=sum(v>1 for v in u.values())
wk={w:n for w,n in wk.items() if u[n]==1 or o['y']==0}
print(SHIFT,st,flush=True); st.clear()
# deaths of married people
dk={}
rx=re.compile(r'^(sv|sw|styv|styf|foster)')
for i,o in enumerate(D):
    rel=o['rel'].strip(' .'); r=REG.get(o['lan'])
    if rel in('make','maka','man','hustru') or rel.endswith((' make',' maka')):
        if not(o['gk'] and o['rgk'] and o['rsk']): continue
        wife=rel.endswith('make') or rel=='man'; h,wi=((o['rgk'],o['rsk']),(o['gk'],o['sk'])) if wife else ((o['gk'],o['sk']),(o['rgk'],o['rsk']))
        if not(h[1] and wi[1]): continue
        st['married deaths']+=1; y=o['y']+SHIFT; c=[]; seen=set()
        for t in wi[1]:
            for n in ix[r,h[0],wi[0],t]:
                k=K[n]
                if n in seen or not k['fs']&h[1]: continue
                seen.add(n)
                if y<k['y1']-(0 if wife else 1) or y-k['y0']>75: continue
                x=1; by=o['b'].year+SHIFT if o['b'] else None; kb=k['med'] if wife else k['fm']
                if by and kb:
                    d=abs(by-kb); x*=9 if d<=1 else 4 if d<=2 else 1 if d<=3 else .2 if d<=5 else 0
                elif by and not 15<=k['y0']-by<=(50 if wife else 75): continue
                if o['plk'] and k['pl']: x*=12 if o['plk'] in k['pl'] else .6
                same=o['par'] in k['par']; x*=(1/max(ncp[o['par']],1)*len(K)/3*.7) if same else .3
                if not x: continue
                lam=len(K)/3*.35*fr('g',r,'f',h[0])*max(fr('s',r,'f',t) for t in k['fs']&h[1])*fr('g',r,'m',wi[0])*max(fr('s',r,'m',t) for t in k['ms']&wi[1])
                c.append((x/lam,x,n))
        n=pick(c)
        if n is not None: dk[i]=(n,'M' if wife else 'F')
u=collections.Counter(dk.values()); st['joined']=len(dk); st['two deaths']=sum(v>1 for v in u.values()); dk={i:n for i,n in dk.items() if u[n]==1}
print(SHIFT,st,flush=True); st.clear()
# deaths of children, by the name of the child and a parent
cb={}; bx=collections.defaultdict(list); G=collections.Counter()
for o in B:
    if o['gk']:
        for t in set(o['gk'].split()): bx[o['r'],t,o['dd']//40].append(o['i'])
        G[o['r'],o['sex'],o['gk'].split()[0]]+=1
nb=collections.Counter(o['r'] for o in B); yb=collections.Counter((o['r'],o['y']) for o in B); mo=re.compile(r'(?i)\bmod?e?r?(?:en|n)?\b\.?:?\s*([A-ZÅÄÖ][a-zåäöéü]+)\s+(?:[A-ZÅÄÖ][a-zåäöéü]+\s+)?([A-ZÅÄÖ][a-zåäöéü]+(?:s ?d-?r|dotter|sson)?\S*)')
for i,o in enumerate(D):
    rel=o['rel'].strip(' .'); r=REG.get(o['lan'])
    fa=rel=='fader'; ma=rel=='moder'
    if not(fa or ma) or not o['gk'] or not o['b'] or not o['rgk'] or o['prec']>400: continue
    if (o['d'] and (o['d']-o['b']).days>30*365): continue
    st['child deaths']+=1
    try: b=sh(o['b'],0).toordinal()
    except ValueError: continue
    dd=sh(o['d'],0).toordinal() if o['d'] else None; tol={5:5,12:20,35:50,400:400}[o['prec']]; c=[]; seen=set()
    mm=mo.search(o['note'] or ''); mk=(gnkey(None,mm[1]),snkey(None,mm[2])) if mm and fa else None
    for t in set(o['gk'].split()):
        for q in range((b-tol)//40,(b+tol)//40+1):
            for n in bx[r,t,q]:
                k=B[n]
                if n in seen or abs(k['dd']-b)>tol or (dd and k['dd']>dd+1): continue
                seen.add(n)
                if 'U' not in(o['sex'],k['sex']) and o['sex']!=k['sex']: continue
                g,s=(k['fgk'],k['fsk']) if fa else (k['mgk'],k['msk'])
                if g!=o['rgk'] or (o['rsk'] and s and not s&o['rsk']): continue
                x=1; l=1
                if o['rsk'] and s: l*=max(fr('s',r,'f' if fa else 'm',t) for t in s&o['rsk'])
                if mk and mk[0] and k['mgk']:
                    if mk[0]==k['mgk']: l*=fr('g',r,'m',mk[0])
                    else: x*=.05
                    if mk[1] and k['msk']:
                        if mk[1]&k['msk']: l*=max(fr('s',r,'m',t) for t in mk[1]&k['msk'])
                        else: x*=.1
                l*=fr('g',r,'f' if fa else 'm',g)
                l*=G[r,k['sex'],t]/nb[r] if t==k['gk'].split()[0] else .02
                if o['gk']!=k['gk']: x*=.3
                same=o['par']==k['par']; days=max(abs(k['dd']-b),1)
                l*=yb[r,k['y']]/365*2*(3 if days<=3 and tol<=20 else tol)
                x*=(20 if o['plk']==k['plk'] else .5) if o['plk'] and k['plk'] else 1
                x*=nb[r]/max(per[k['par']],1)*.8 if same else .2
                c.append((x/l,x/l,n))
    n=pick(c)
    if n is not None: cb[i]=n
u=collections.Counter(cb.values()); st['joined']=len(cb); st['two deaths']=sum(v>1 for v in u.values()); cb={i:n for i,n in cb.items() if u[n]==1}
print(SHIFT,st,flush=True)
if not SHIFT: pickle.dump(dict(wk=wk,dk=dk,cb=cb,alone=alone),open('join1.pkl','wb'),4)
