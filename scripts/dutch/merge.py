import os,re,unicodedata,numpy as np,pandas as pd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components as CC
D=os.path.expanduser('~/ht/data/')
def norm(s): 
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower(); return re.sub(r'[^a-z ]','',s).strip()
nb=pd.read_csv(D+'oa_nb.tsv',sep='\t',names=['i','k','v'],quoting=3,dtype=str,on_bad_lines='skip')
b=nb[nb.k=='birthDate'].copy(); b['d']=b.v.str.extract(r'(\d{4}(?:-\d\d-\d\d)?)')[0]; b=b.dropna()
full=b[b.d.str.len()==10]; print('birth dates',len(b),'full',len(full)); y=b.d.str[:4].astype(int); print(pd.cut(y,[0,1600,1700,1750,1800,1850,1900,1915,1930,2030]).value_counts(sort=False).to_string())
nm=nb[nb.k=='name'].drop_duplicates('i').set_index('i').v.str.extract(r'^"(.*)"')[0]
full=full.drop_duplicates('i').set_index('i').d.to_frame(); full['n']=nm.reindex(full.index); full=full.dropna()
w=pd.read_csv(D+'wd_nl.tsv',sep='\t',header=0,names=['s','l','b'],dtype=str,quoting=3); w['q']=w.s.str.extract(r'Q(\d+)>')[0]; w['n']=w.l.str.extract(r'^"(.*)"')[0].fillna(''); w['d']=w.b.str.extract(r'(\d{4}-\d\d-\d\d)')[0]; w=w.dropna()
w=w[~w.d.str.endswith('-01-01')].drop_duplicates(['q','d']); print('Dutch Wikidata people with full birth date',w.q.nunique())
w['nn']=w.n.map(norm)
want=set(w.d); full=full[full.d.isin(want)]; full['nn']=full.n.map(norm)
def tok(s): t=s.split(); return (t[0],t[-1]) if t else ('','')
ex=w.merge(full.reset_index(),on=['d','nn']); print('exact full name+date: people',ex.q.nunique(),'reconstructions',ex.i.nunique())
w['fl']=w.nn.map(tok); full['fl']=full.nn.map(tok)
fz=w.merge(full.reset_index(),on=['d','fl']); print('first+last name+date: people',fz.q.nunique())
# chance baseline: shift dates by one year
w2=w.copy(); w2['d']=(w2.d.str[:4].astype(int)+1).astype(str)+w2.d.str[4:]
f3=b[b.d.str.len()==10].drop_duplicates('i').set_index('i').d.to_frame(); f3=f3[f3.d.isin(set(w2.d))]; f3['nn']=nm.reindex(f3.index).fillna('').map(norm); print('chance baseline exact',w2.merge(f3.reset_index(),on=['d','nn']).q.nunique())
c=pd.read_csv(D+'oa_child.txt',sep=' ',names=['p','c']); s=pd.read_csv(D+'oa_sp.txt',sep=' ',names=['a','b'])
codes,u=pd.factorize(np.r_[c.p,c.c,s.a,s.b]); k=len(c); n=len(u); x=np.r_[codes[:k],codes[2*k:2*k+len(s)]]; yv=np.r_[codes[k:2*k],codes[2*k+len(s):]]
_,l=CC(coo_matrix((np.ones(len(x),np.int8),(x,yv)),shape=(n,n)),directed=False); big=np.bincount(l).argmax(); inbig=set(u[l==big]); main=set(np.load(D+'main.npy').tolist())
g=ex.drop_duplicates('q'); print('exact matches: in Dutch big family',g.i.isin(inbig).sum(),'| Wikidata side in main',g.q.astype(int).isin(main).sum(),'| both',(g.i.isin(inbig)&g.q.astype(int).isin(main)).sum())
print(ex[ex.q.astype(int).isin(main)&ex.i.isin(inbig)][['q','n_x','d']].drop_duplicates('q').head(15).to_string())
