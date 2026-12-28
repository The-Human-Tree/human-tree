"""Puts each record with its couple, and tells apart people already in the tree and people who are missing."""
import sys,collections,re,datetime,functools
PY={}; PD={}
st=collections.Counter(); D=datetime.date.fromisoformat
import functools
@functools.lru_cache(2000000)
def full(d):
    if not d or len(d)!=10 or d.endswith('-01-01'): return None
    try: D(d); return d
    except ValueError: return None
def toks(n): return [t for t in re.findall(r'[^\W\d_]+',(n or '').lower())]
PRE={'van','de','den','der','het','t','ten','ter','te','la','le','du','von','in','op'}
class P: __slots__=('id','gk','name','gn','sex','bd','yb','exact','dd','recs','new')
def similar(a,b):
    """the same first name in another spelling, or one of several given names"""
    if a.gk==b.gk: return True
    x,y=toks(a.gn or a.name)[:3],toks(b.gn or b.name)[:3]
    return bool(x and y) and (x[0][:3]==y[0][:3] or x[0] in y or y[0] in x)
RANK={'bsg':0,'dtb_d':1,'bso':2,'bsh':3}
bad=[];new=[];att=[]   # new people; records attached to people in the tree
def person(r,kid):
    p=P(); p.id=r[16]; p.gk=r[14]; p.name=r[12]; p.gn=r[13]; p.sex=r[15] or 'U'; p.recs=[]; p.new=not kid; p.dd=r[17]
    t=r[4]; p.bd=full(r[9]) if kid or r[9] else (full(r[8]) if t=='bsg' else None); p.yb=int(p.bd[:4]) if p.bd else r[10]; p.exact=bool(p.bd) or t in('bsg','dtb_d'); return p
def fits(p,r,q):
    """could this record be about person p?"""
    if p.sex!='U' and q.sex!='U' and p.sex!=q.sex: return False
    if p.bd and q.bd: return p.bd==q.bd or (abs((D(p.bd)-D(q.bd)).days)<=3)
    if not q.yb and p.yb and r[8] and not 15<=int(r[8][:4])-p.yb<=70: return False
    if p.yb and q.yb:
        w=1 if p.exact and q.exact else 2 if (r[11] or 0)<60 else 3
        if abs(p.yb-q.yb)>w: return False
    t,d=r[4],full(r[8])
    if t=='bso' and p.dd and d and p.dd!=d: return False
    if t=='bso' and not p.dd and any(z[4]=='bsh' and z[8] and d and z[8]>d for z in p.recs): return False
    if t=='bsh' and p.dd and d and p.dd<d: return False
    return True
def couple(f,m,rows):
    ps=[]
    for r in rows:
        if r[2]==1: ps.append(person(r,True))
    known={p.id:p for p in ps}
    todo=sorted((r for r in rows if r[2]==0),key=lambda r:(r[16] is None,RANK[r[4]],r[8] or '',r[3]))
    for r in todo:
        if r[16] is not None: # the source, or a spouse, says who this is
            p=known.get(r[16])
            if p is None: p=person(r,False); p.new=False; ps.append(p); known[r[16]]=p; att.append((r[16],r[3],f,m))
            else: att.append((r[16],r[3],None,None))
            p.recs.append(r)
            if r[4]=='bso' and not p.dd: p.dd=full(r[8])
            if full(r[9]) and not p.bd: p.bd=full(r[9])
            if r[4]=='bsg' and not p.bd: p.bd=full(r[8])
            continue
        if not r[14]: st['no first name']+=1; continue
        q=person(r,False); yb=q.yb
        if not yb and not(r[4]=='bsh' and r[8]): st['no year']+=1; continue
        wy=int(r[8][:4]) if r[8] else None
        fy,my=PY.get(f),PY.get(m)
        if yb and ((my and not 12<=yb-my<=54) or (fy and not 12<=yb-fy<=85)) or not yb and ((my and not 28<=wy-my<=110) or (fy and not 28<=wy-fy<=130)): st['parent of an impossible age']+=1; continue
        if yb and (yb>PD.get(m,9999) or yb>PD.get(f,9999)+1): st['born after a parent died']+=1; continue
        hit=[p for p in ps if p.gk==q.gk and fits(p,r,q)]
        if len(hit)>1 and q.bd:
            h2=[p for p in hit if p.bd==q.bd]; hit=h2 or hit
        if len(hit)==1:
            p=hit[0]; p.recs.append(r)
            if not p.new: att.append((p.id,r[3],None,None)); st['known '+r[4]]+=1
            else: st['joined '+r[4]]+=1
            if r[4]=='bso' and not p.dd: p.dd=full(r[8])
            if q.bd and not p.bd: p.bd=q.bd; p.yb=q.yb
            if p.sex=='U': p.sex=q.sex
            continue
        if len(hit)>1: st['two fit '+r[4]]+=1; continue
        near=[p for p in ps if p.gk!=q.gk and similar(p,q) and fits(p,r,q)]
        if near:
            if any(p.bd and p.bd==q.bd for p in near) and len(near)==1: # the same day of birth: the same child, unless they are twins
                p=near[0]; p.recs.append(r); st['same day, other spelling']+=1
                if not p.new: att.append((p.id,r[3],None,None))
            else: st['similar name '+r[4]]+=1
            continue
        if q.bd: # brothers and sisters are born together or at least seven months apart
            gap=[p for p in ps if p.bd and 3<abs((D(p.bd)-D(q.bd)).days)<200]
            st['birth checked']+=1
            bad.append((r[3],bool(gap)))
            if gap: st['born too soon after another']+=1; continue
        q.recs=[r]; q.dd=full(r[8]) if r[4]=='bso' else None; ps.append(q); st['new '+r[4]]+=1
    for p in ps:
        if p.new:
            if not p.dd and (p.yb or min(int(r[8][:4]) for r in p.recs)-15)>1915: st['may be living, left out']+=1; continue
            new.append((f,m,p))

def run(cur):
    """cur gives rows f,m,k,rid|id,t,side,arc,guid,edate,bdate,yb,age,name,gn,gk,sex,x,dd in order of f,m,k"""
    st.clear(); new.clear(); att.clear(); bad.clear(); last=None; buf=[]
    while True:
        b=cur.fetchmany(200000)
        if not b: break
        for r in b:
            k=(r[0],r[1])
            if k!=last:
                if buf: couple(*last,buf)
                last,buf=k,[]
            buf.append(r)
    if buf: couple(*last,buf)
    return new,att,bad,dict(st)
