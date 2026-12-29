"""Finds an adult's own birth: a parent or somebody who married or died, by name, patronymic or family name, and date of birth.
SHIFT moves the dates of birth by that many days, to see how often chance would do the same."""
import pickle,sys,collections,datetime,re,statistics
sys.path.insert(0,'.')
from clean import *
SHIFT=int(sys.argv[1]) if len(sys.argv)>1 else 0
exec(open('join1.py').read().split("st=collections.Counter(); wk={}; alone")[0].split("SHIFT=int")[1].split('\n',1)[1])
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
o1=lambda d:d.toordinal()
tolof={5:5,12:12,35:45,400:400}
for n,k in enumerate(K):
    b0=B[k['b'][0]]
    if k['mbd']: go(('mother',n),k['r'],'F',k['mg'],k['ms'],o1(k['mbd']),0,k['par'],True)
    if k['fbd']: go(('father',n),k['r'],'M',k['fg'],k['fs'],o1(k['fbd']),0,k['par'],True)
for w,o in enumerate(W):
    r=REG.get(o['lan'])
    for s,x in(('m','M'),('f','F')):
        if o[s]['bd'] and o[s]['sk']: go(('wed '+x,w),r,x,o[s]['gk'],o[s]['sk'],o1(o[s]['bd']),0,{o['par']},True)
for i,o in enumerate(D):
    if i in J['cb'] or not o['b'] or o['sex']=='U' or o['prec']>12 or not o['d'] or (o['d']-o['b']).days<14*365: continue
    r=REG.get(o['lan'])
    if o['sk']: go(('death',i),r,o['sex'],o['gk'],o['sk'],o1(o['b']),12,{o['par']},False)
print(SHIFT,st)
bad=sum(1 for k,n in res.items() if n in dead); print('found somebody who had died as a child',bad,round(bad/len(res),4),'share of births that died as children',round(len(dead)/len(B),3))
if not SHIFT: pickle.dump(res,open('join2.pkl','wb'),4)
