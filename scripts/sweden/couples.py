"""Groups births into the children of one couple. Writes couples.pkl: a list of couples, each with its births.

Two births belong to one couple when the names of both parents agree and the rest (village, mother's age, how
common the names are) makes it at least ODDS times likelier than two couples of the same names."""
import pickle,sys,collections,bisect,statistics,datetime,math
sys.path.insert(0,'.')
from clean import fold
ODDS=float(sys.argv[1]) if len(sys.argv)>1 else 50
B=pickle.load(open('births.pkl','rb')); st=collections.Counter()
REG={'Malmöhus län':'S','Kristianstads län':'S','Blekinge län':'S','Hallands län':'S','Jämtlands län':'J','Västernorrlands län':'V'}
f={k:collections.defaultdict(collections.Counter) for k in('fgk','fsk','mgk','msk')}; per=collections.Counter()
for i,o in enumerate(B):
    o['i']=i; o['r']=REG[o['lan']]; o['dd']=(o['d'] or datetime.date(o['y'],7,1)).toordinal(); o['par']=o['par'] or '?'
    if o['fgk']: f['fgk'][o['r']][o['fgk']]+=1
    if o['mgk']: f['mgk'][o['r']][o['mgk']]+=1
    for t in o['fsk']: f['fsk'][o['r']][t]+=1
    for t in o['msk']: f['msk'][o['r']][t]+=1
    per[o['par'],o['y']//5]+=1
tot={k:{r:sum(c.values()) for r,c in v.items()} for k,v in f.items()}
fr=lambda k,r,v:max(f[k][r][v],1)/tot[k][r]
regcouples={r:sum(1 for o in B if o['r']==r)/ (len({o['y'] for o in B if o['r']==r})*0.6) *3 for r in 'SJV'}
def rare(o,fs,ms): return fr('fgk',o['r'],o['fgk'])*max(fr('fsk',o['r'],t) for t in fs)*fr('mgk',o['r'],o['mgk'])*max(fr('msk',o['r'],t) for t in ms)
class C:
    __slots__='b','fs','ms','pl','mby','mbd','first','last','par','r'
    def __init__(s,o): s.b=[o]; s.fs=set(o['fsk']); s.ms=set(o['msk']); s.pl={o['plk']}-{None,''}; s.mby=[o['mby']] if o['mby'] else []; s.mbd=o['mbd']; s.first=s.last=o['dd']; s.par={o['par']}; s.r=o['r']
    def add(s,o):
        s.b.append(o); s.fs|=o['fsk'] if len(s.fs)<2 else set(); s.ms|=o['msk'] if len(s.ms)<2 else set(); s.pl|={o['plk']}-{None,''}
        if o['mby']: s.mby.append(o['mby'])
        s.mbd=s.mbd or o['mbd']; s.first=min(s.first,o['dd']); s.last=max(s.last,o['dd']); s.par.add(o['par'])
def bf(a,b):
    """how much likelier the details are if a and b are the same couple; 0 if impossible"""
    x=1
    if a.mbd and b.mbd:
        if a.mbd!=b.mbd: return 0
        x*=3000
    elif a.mby and b.mby:
        d=abs(statistics.median(a.mby)-statistics.median(b.mby)); x*=9 if d<=.5 else 6 if d<=1 else 2 if d<=2 else .5 if d<=3 else 0
    if a.pl and b.pl: x*=25 if a.pl&b.pl else .4
    ys=[c for c in (a.mby or b.mby)]
    if max(a.last,b.last)-min(a.first,b.first)>28*365: return 0
    if ys:
        m=statistics.median(a.mby+b.mby)
        if (datetime.date.fromordinal(max(a.last,b.last)).year-m)>51 or datetime.date.fromordinal(min(a.first,b.first)).year-m<15: return 0
    return x
def clash(a,b):
    for o in b.b:
        for p in a.b:
            g=abs(o['dd']-p['dd'])
            if 4<=g<=240 and (o['d'] and p['d']): return True
    return False
blk=collections.defaultdict(list)
for o in B:
    if o['fgk'] and o['fsk'] and o['mgk'] and o['msk']: blk[o['fgk'],o['mgk'],o['par']].append(o); st['usable']+=1
binc=collections.defaultdict(collections.Counter); base=collections.Counter(); out=[]
for key,L in blk.items():
    L.sort(key=lambda o:o['dd']); cl=[]
    for o in L:
        n=C(o); act=per[o['par'],o['y']//5]/5*3+3; best=[]
        dup=False
        for c in cl:
            if o['dd']-c.last>10*365 or not(c.fs&o['fsk'] and c.ms&o['msk']): continue
            if c.mby and n.mby and abs(statistics.median(c.mby)-n.mby[0])>=7: base['clash' if clash(c,n) else 'ok']+=1; continue
            same=[p for p in c.b if p['dd']==o['dd'] and p['gk']==o['gk'] and p['sex']==o['sex']]
            x=bf(c,n)
            if same and x>0: dup=c; break
            if not x: continue
            lam=act*rare(o,c.fs&o['fsk'],c.ms&o['msk']); best.append((x/lam,x,clash(c,n),c))
        if dup: o['dup']=True; dup.add(o); st['same birth twice']+=1; continue
        best.sort(key=lambda t:-t[0])
        if best:
            q=min(int(math.log10(max(best[0][0],.01))*2),14); binc[q]['clash' if best[0][2] else 'ok']+=1
        good=[t for t in best if not t[2]]
        if good and good[0][0]>=ODDS and (len(good)==1 or good[0][1]>=10*good[1][1]): good[0][3].add(o); st['joined']+=1
        else:
            cl.append(n); st['new']+=1; st['ambiguous']+=bool(good)
    out+=cl
print('chance clash',base,base['clash']/sum(base.values()))
for q in sorted(binc): print('odds 10^%.1f'%(q/2),dict(binc[q]),round(binc[q]['clash']/sum(binc[q].values()),4))
print(st,len(out),collections.Counter(min(len(c.b),15) for c in out))
# second pass: parts of one family, in the same parish or after a move
by=collections.defaultdict(list)
for c in out: by[c.b[0]['fgk'],c.b[0]['mgk'],c.r].append(c)
moved=collections.Counter(); res=[]
for key,cs in by.items():
    cs.sort(key=lambda c:c.first); alive=dict(enumerate(cs))
    if len(cs)>1:
        pairs=[]
        tok=collections.defaultdict(list)
        for i,c in enumerate(cs):
            for t in c.ms: tok[t].append(i)
        seen=set()
        for t,ix in tok.items():
            for u,i in enumerate(ix):
                a=cs[i]
                for j in ix[u+1:]:
                    b=cs[j]
                    if b.first-a.last>9*365 or (i,j) in seen: 
                        continue
                    seen.add((i,j))
                    if not a.fs&b.fs: continue
                    x=bf(a,b)
                    if not x: continue
                    sp=bool(a.par&b.par)
                    if not sp and not(a.mby and b.mby): continue
                    lam=(per[b.b[0]['par'],b.b[0]['y']//5]/5*3+3 if sp else regcouples[a.r]*8)*rare(b.b[0],a.fs&b.fs,a.ms&b.ms)
                    pairs.append((x/lam*(1 if sp else .1),x,sp,clash(a,b),i,j))
        pairs.sort(key=lambda t:-t[0]); near=collections.defaultdict(list)
        for p in pairs:
            if not p[3]: near[p[4]].append(p); near[p[5]].append(p)
        rep={i:i for i in range(len(cs))}
        def root(i):
            while rep[i]!=i: i=rep[i]
            return i
        for o_,x,sp,cx,i,j in pairs:
            if o_<ODDS: break
            moved[('same' if sp else 'other','clash' if cx else 'ok')]+=1
            if cx: continue
            ri,rj=root(i),root(j)
            if ri==rj: continue
            # another candidate of similar strength that is not already part of either
            if any(root(p[5] if p[4]==e else p[4]) not in(ri,rj) and p[0]*10>o_ and clash(cs[root(p[5] if p[4]==e else p[4])],cs[rj if e==i else ri]) for e in(i,j) for p in near[e]): moved['ambiguous']+=1; continue
            a,b=alive[ri],alive[rj]
            if clash(a,b) or not bf(a,b): moved['late clash']+=1; continue
            for o in b.b: a.add(o)
            rep[rj]=ri; del alive[rj]; moved['merged '+('same' if sp else 'other')]+=1
    res+=alive.values()
print(moved,len(res)); print(collections.Counter(min(len(c.b),15) for c in res))
pickle.dump([dict(b=[o['i'] for o in sorted(c.b,key=lambda o:o['dd'])],mby=c.mby,mbd=c.mbd,par=c.par,fs=c.fs,ms=c.ms,pl=c.pl) for c in res],open('couples.pkl','wb'),4); pickle.dump(B,open('births2.pkl','wb'),4)
