# Dutch data -> compact files with integer ids
import os,re,gzip,numpy as np,pandas as pd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components as CC
D=os.path.expanduser('~/ht/data/'); O=os.path.expanduser('~/ht/out/')
c=pd.read_csv(D+'oa_child.txt',sep=' ',names=['p','c']).drop_duplicates(); s=pd.read_csv(D+'oa_sp.txt',sep=' ',names=['a','b'])
k,m=len(c),len(s); codes,u=pd.factorize(np.r_[c.p,c.c,s.a,s.b]); n=len(u); p,ch,a,b=codes[:k],codes[k:2*k],codes[2*k:2*k+m],codes[2*k+m:]; del c,s
_,l=CC(coo_matrix((np.ones(k+m,np.int8),(np.r_[p,a],np.r_[ch,b])),shape=(n,n)),directed=False); main=(l==np.bincount(l).argmax())
pd.DataFrame({'parent_id':p,'child_id':ch}).to_csv(O+'nl_parent_child.csv.gz',index=False,compression={'method':'gzip','compresslevel':5})
lo,hi=np.minimum(a,b),np.maximum(a,b); x=np.unique(lo.astype(np.int64)*n+hi); pd.DataFrame({'a_id':x//n,'b_id':x%n}).to_csv(O+'nl_couples.csv.gz',index=False,compression={'method':'gzip','compresslevel':5})
out=pd.DataFrame({'id':np.arange(n),'uuid':u,'in_main':main.astype(int)}); ix=pd.Index(u)
for ch_ in pd.read_csv(D+'oa_nb.tsv',sep='\t',names=['i','k','v'],quoting=3,dtype=str,chunksize=6_000_000):
    for key in ('name','birthDate','birthPlace','deathDate'):
        q=ch_[ch_.k==key]; 
        if key not in out: out[key]=None
        v=q.v.str.extract(r'^"(.*)"')[0] if key in('name','birthPlace') else q.v.str.extract(r'(\d{4}(?:-\d\d-\d\d)?)')[0]
        j=ix.get_indexer(q.i); ok=(j>=0)&v.notna().values; col=out[key].to_numpy(dtype=object,copy=True); col[j[ok]]=v.values[ok]; out[key]=col
print(out.notna().mean().to_string()); print(out.head(3).to_string())
out.to_csv(O+'nl_people.csv.gz',index=False,compression={'method':'gzip','compresslevel':5})
