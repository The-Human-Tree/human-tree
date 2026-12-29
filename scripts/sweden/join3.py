"""Finds an adult's own birth: a parent or somebody who married or died, by name, patronymic or family name, and date of birth.
SHIFT moves the dates of birth by that many days, to see how often chance would do the same."""
import pickle,sys,collections,datetime,re,statistics
sys.path.insert(0,'.')
from clean import *
SHIFT=int(sys.argv[1]) if len(sys.argv)>1 else 0
exec(open('join1.py').read().split("st=collections.Counter(); wk={}")[0].split("SHIFT=int")[1].split('\n',1)[1])
J=pickle.load(open('join1.pkl','rb')); st=collections.Counter()
def stem(g): 
    g=(g or '').split(); return {SPELL.get(t[:-1] if t.endswith('s') else t,t[:-1] if t.endswith('s') else t) for t in g}
dead={n for n in J['cb'].values()}
nb=collections.Counter(o['r'] for o in B); yb=collections.Counter((o['r'],o['y']) for o in B)
GV=collections.defaultdict(collections.Counter); ST=collections.defaultdict(collections.Counter); FS=collections.defaultdict(collections.Counter)
bx=collections.defaultdict(list)
for o in B:
    if not o['gk']: continue
    toks=set(o['gk'].split()); o['tk']=toks
    o['pat']=stem(o['fgk']) if o['fgk'] else set(); o['fam']=set(o['fsk'])|(set(o['msk']) if not o['fgk'] else set())
    era=o['y']//40
    for t in toks: GV[o['r'],o['sex'],era][t]+=1
    for t in o['pat']: ST[o['r'],era][t]+=1
    for t in o['fam']: FS[o['r'],era][t]+=1
    if o['sex']!='U' and (o['pat'] or o['fam']):
        for t in toks: bx[o['r'],o['sex'],t,o['dd']//30].append(o['i'])
N1={k:sum(1 for _ in ()) for k in ()}; ny=collections.Counter((o['r'],o['sex'],o['y']//40) for o in B if o['gk']); ns=collections.Counter((o['r'],o['y']//40) for o in B if o['gk'])
def find(r,sex,gk,sk,b,tol,par,exact):
    """b: date of birth as a day number, tol: how far off it may be"""
    if not gk or not sk: return None
    tk=set(gk.split()); c=[]; seen=set(); b+=SHIFT
    for t in tk:
        for q in range((b-tol)//30,(b+tol+8)//30+1):
            for n in bx[r,sex,t,q]:
                if n in seen: continue
                seen.add(n); k=B[n]; g=k['dd']-b
                if not -tol<=g<=tol+(8 if k['kind']=='dop' else 0): continue
                if not(tk<=k['tk'] or k['tk']<=tk or gk.split()[0]==k['gk'].split()[0]): continue
                e=k['y']//40; p=[]
                for s in sk:
                    if s in k['pat']: p.append(ST[r,e][s]/ns[r,e]*1.3)
                    if s in k['fam']: p.append(FS[r,e][s]/ns[r,e]*(3 if s[0]!='=' else 1.3))
                if not p: continue
                pg=1
                for z in tk&k['tk']: pg*=max(GV[r,sex,e][z],1)/ny[r,sex,e]
                if tk!=k['tk']: pg*=3*len(tk^k['tk'])
                a=abs(g); near=1 if a==0 else (.12 if a<=3 else .03 if a<=8 else .02) if exact or tol<=20 else 1/(2*tol)*2
                same=par and k['par'] in par
                x=near*.4*((.5*nb[r]/per[k['par']]) if same else .5)
                c.append((x/(yb[r,k['y']]/365/2*pg*min(p)),x/(pg*min(p)),n))
    c.sort(key=lambda t:-t[0])
    if not c or c[0][0]<300: return None
    if len(c)>1 and c[1][1]*10>c[0][1]: st['ambiguous']+=1; return None
    return c[0][2]
res={}
def go(key,*a):
    st[key[0]+' tried']+=1; n=find(*a)
    if n is not None: res[key]=n; st[key[0]+' found']+=1
# parents whose age is given, but not the date: only a name that is rare enough near the parish will do
E1=pickle.load(open('join2.pkl','rb')); ex=collections.Counter()
wf={}
for w,n in J['wk'].items(): wf.setdefault(n,[]).append(w)
o1=lambda d:d.toordinal()
for n,k in enumerate(K):
    for who,s,med,g,sk in(('mother','F',k['med'],k['mg'],k['ms']),('father','M',k['fm'],k['fg'],k['fs'])):
        m=[W[w]['f' if s=='F' else 'm']['by'] for w in wf.get(n,[])]; m=[x for x in m if x]
        v=med if med else (m[0] if m else None)
        if not v: continue
        # an age of 30 in 1850 means born between the middle of 1819 and the middle of 1820, give or take
        go((who,n),k['r'],s,g,sk,datetime.date(int(v),4,1).toordinal(),430,k['par'],False)
        if not SHIFT and (who,n) in res:
            known=E1.get((who,n)) or next((E1[('wed '+s,w)] for w in wf.get(n,[]) if ('wed '+s,w) in E1),None)
            if known is not None: ex['agrees' if known==res[who,n] else 'differs']+=1
print(SHIFT,st,ex)
bad=sum(1 for k,n in res.items() if n in dead); print('found somebody who had died as a child',bad,round(bad/max(len(res),1),4))
if not SHIFT: pickle.dump(res,open('join3.pkl','wb'),4)
