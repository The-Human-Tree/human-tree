"""Gives the new people and links their final numbers, and lists what changes for people already in the tree.
final.py FIRST_PERSON FIRST_LINK OUT"""
import duckdb,sys,os
p0,l0,out=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]; os.makedirs(out,exist_ok=True)
c=duckdb.connect('nl.duckdb'); c.execute("set memory_limit='40GB'; set threads=9; attach 'ht.duckdb' as h (read_only)")
q=lambda s:print(c.sql(s).df().to_string(),flush=True); n=lambda s:c.execute(s).fetchone()[0]
# parents of someone who was here before must be of a possible age, and alive
print('parents of an impossible age, left out',n("select count(*) from PL l join P k on k.id=l.child join P a on a.id=l.f join P b on b.id=l.m where not l.isnew and (k.yb-a.yb not between 12 and 85 or k.yb-b.yb not between 12 and 54 or k.yb>left(b.dd,4)::int or k.yb>left(a.dd,4)::int+1)"))
c.execute("create or replace table PL0 as select l.* from PL l join P k on k.id=l.child join P a on a.id=l.f join P b on b.id=l.m where l.isnew or not coalesce(k.yb-a.yb not between 12 and 85 or k.yb-b.yb not between 12 and 54 or k.yb>left(b.dd,4)::int or k.yb>left(a.dd,4)::int+1,false)")
# numbers: children follow their parents and each other, partners follow the person they married, so that the file the site starts from stays small
c.execute("create or replace temp table num as select id,id::bigint k from P where not isnew")
top=p0
for r in range(1,n("select coalesce(max(round),0) from P where isnew")+1):
    for part,sql in (('children',f"select child id,min(f) f from PL0 where round={r} and isnew group by 1"),('partners',f"select x.id,min(o) f from P x join (select a i,b o from SL where round={r} union all select b,a from SL where round={r}) s on s.i=x.id where x.isnew and x.id not in (select id from num) and s.o in (select id from num) group by 1")):
        c.execute(f"create or replace temp table step as with o as ({sql}) select o.id,{top}-1+row_number() over(order by z.k,p.yb,o.id) k from o join num z on z.id=o.f join P p on p.id=o.id")
        c.execute("insert into num select * from step"); m=n("select count(*) from step"); print('round',r,part,m,flush=True); top+=m
left_=n("select count(*) from P where isnew and id not in (select id from num)"); print('without a number',left_); 
c.execute("create or replace table NUM_ as select * from num")
# a misread year, such as 965 for a marriage: nothing can be known about when they lived, so they are left out
c.execute("delete from num where id in (select id from P where isnew and yb<1550)")
c.execute("create or replace temp table code as select r.rid,t||':'||arc||':'||guid||case side when 'GROOM' then ':g' when 'BRIDE' then ':b' else '' end code from rec r join (select distinct rid from A) using(rid)")
c.execute("""create or replace table ar as select a.id,a.rid,p.isnew,case t when 'bsg' then 0 when 'dtb_d' then 1 when 'bsh' then 2 else 3 end k from A a join P p on p.id=a.id join rec r on r.rid=a.rid""")
c.execute("""create or replace table newp as with f as (select a.id,a.k,a.rid,r.*exclude(rid),code from ar a join rec r using(rid) join code using(rid) where a.isnew),
  g as (select id,arg_min(name,k) as "name",mode(sex) filter(where sex<>'U') sex,
   arg_min(case when length(bdate)=10 then bdate when t='bsg' and length(edate)=10 then edate end,k) bd,
   arg_min(coalesce(bplace,case when t='bsg' then eplace end),k) bp,min(case when t='bso' then edate end) dd,min(case when t='bso' then eplace end) dp,
   arg_max(occ,k) occ,list(code order by k,edate,code) codes,count(distinct code) recs from f group by 1)
  select num.k as final,g.*,p.yb,p.sex psex from g join P p using(id) join num using(id)""")
c.execute("alter table newp add column ext varchar"); c.execute("update newp set ext=codes[1]")
c.execute("update newp set ext=ext||':'||x.n from (select id,row_number() over(partition by ext order by final) n from newp) x where x.id=newp.id and x.n>1")
# a death before a child was born belongs to someone else, so it is left out
c.execute("create or replace temp table kid1 as select par,max(case when dad then yb-1 else yb end) y from (select f par,true dad,id from K union all select m,false,id from K) k join P p using(id) where p.yb is not null and (p.bd is not null or p.round=0) group by 1")
print('deaths of new people before a child was born, left out',n("select count(*) from newp u join kid1 on par=u.id where left(u.dd,4)::int<y"))
c.execute("update newp set dd=null,dp=null from kid1 where par=newp.id and left(newp.dd,4)::int<y")
# nobody who may be living
c.execute("create or replace temp table young as select id from newp where dd is null and (yb>1915 or yb is null or left(bd,4)::int>1915)"); print('may be living, left out',n("select count(*) from young"))
c.execute("delete from newp where id in (select id from young)"); c.execute("delete from num where id in (select id from young)")
print('new',n("select count(*) from newp"),'of',n("select count(*) from P where isnew"))
q("select substr(ext,1,3) kind,count(*) n,avg((bd is not null)::int) bd,avg((dd is not null)::int) dd,avg((bp is not null)::int) bp,avg((occ is not null)::int) occ,min(yb),max(yb) from newp group by 1")
# links
c.execute(f"""create or replace temp table newl0 as select {l0}-1+row_number() over(order by greatest(a.k,b.k),t,least(a.k,b.k)) id,t as "type",a.k as a,b.k as b,cite from (
   select 'P' t,f a,child b,case when isnew then null else rid end rid from PL0 union all select 'P',m,child,case when isnew then null else rid end from PL0 union all select 'S',a,b,rid from SL) x join num a on a.id=x.a join num b on b.id=x.b and a.k<>b.k left join (select rid,code cite from code) using(rid)""")
# nobody is both a parent and a partner of the same person, or gets a second set of parents
c.execute("create or replace temp table pair as select least(a,b) x,greatest(a,b) y from h.link union all select least(a,b),greatest(a,b) from newl0 where type='P'")
c.execute("create or replace temp table no as select distinct id from newl0 n join (select x,y,count(*) k from pair group by 1,2) p on p.x=least(n.a,n.b) and p.y=greatest(n.a,n.b) where n.type='S' union select n.id from newl0 n join h.link l on least(l.a,l.b)=least(n.a,n.b) and greatest(l.a,l.b)=greatest(n.a,n.b) union select n.id from newl0 n where type='P' and b in (select b from h.link where type='P' and status<>'disputed')")
print('contradictory links left out',n("select count(*) from no"))
c.execute(f"create or replace table newl as select {l0}-1+row_number() over(order by id) id,* exclude(id) from newl0 where id not in (select id from no)")
q("select type,count(*),count(cite) from newl group by 1")
# facts for people already here, where the tree has none. More than one different answer: none is used
c.execute("""create or replace table upd as with k as (select a.id,r.*,code from ar a join rec r using(rid) join code using(rid) where not a.isnew),
  dead as (select id,min(edate) dd,min(eplace) dp,min(code) dcode from k where t='bso' and length(edate)=10 group by 1 having count(distinct edate)=1),
  born as (select id,min(coalesce(bdate,edate)) bd,min(coalesce(bplace,eplace)) bp,min(code) bcode from k where (t='bsg' and length(coalesce(bdate,edate))=10) or (t in('bsh') and length(bdate)=10 and bdate not like '%-01-01') group by 1 having count(distinct coalesce(bdate,edate))=1),
  work as (select id,min(occ) occ from k where occ is not null and t in('bsh','bso') group by 1 having count(distinct occ)=1)
  select t.id,t.birth_date obd,t.birth_year oby,t.death_date odd,t.death_year ody,t.hidden ohid,case when t.birth_date is null and (t.birth_year is null or abs(t.birth_year-left(b.bd,4)::int)<=1) and (t.est_year is null or abs(t.est_year-left(b.bd,4)::int)<=12) then b.bd end bd,b.bp,b.bcode,
   case when t.death_date is null and t.death_year is null and d.dd>=coalesce(t.birth_date,'0') and left(d.dd,4)::int-coalesce(t.birth_year,t.est_year) between 0 and 105 then d.dd end dd,d.dp,d.dcode,w.occ
  from h.pk t left join dead d using(id) left join born b using(id) left join work w using(id) where d.id is not null or b.id is not null or w.id is not null""")
q("select count(*),count(bd),count(dd),count(occ),count(*) filter(where ohid and dd is not null) unhide,count(*) filter(where ohid) hidden from upd")
print('deaths before a child was born, left out:',n("select count(*) from upd u join kid1 on par=u.id where left(u.dd,4)::int<y"))
c.execute("update upd set dd=null from kid1 where par=upd.id and left(upd.dd,4)::int<y")
# words that say there is no occupation, or no place
for t in('newp','upd'):
    c.execute(f"update {t} set occ=null where regexp_full_match(lower(occ),'(zonder|geen|z\\.? ?b\\.?|niet|onbekend|sans)( beroep| bedrijf| profession)?( vermeld| opgegeven| bekend)?|beroep niet vermeld|sans prof.*')")
    for k in('bp','dp'): c.execute(f"update {t} set {k}=null where regexp_full_match(lower({k}),'(al)?hier|onbekend.*|niet vermeld|onleesbaar|onb\\.?|als boven|idem|elders|alhier.*|buiten.*gemeente')")
# families: numbers joined by the new links become one, and keep the lowest, which belongs to the largest
import numpy as np
c.execute("create or replace table AP as select * from read_csv('db/component.csv')"); O=c.execute("select id,component from AP").fetchnumpy(); N1=int(O['id'].max()); comp=np.zeros(N1+1,np.int64); comp[O['id']]=O['component']
L=c.execute("select a,b,type from newl order by id").fetchnumpy(); a,b=L['a'].astype(np.int64),L['b'].astype(np.int64); top=int(max(a.max(),b.max()))
node=np.concatenate([comp,np.arange(len(comp),top+1)+10**8]); u,v=node[a],node[b]
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
ids,inv=np.unique(np.concatenate([u,v]),return_inverse=True); k=len(u); lab=connected_components(coo_matrix((np.ones(k,np.int8),(inv[:k],inv[k:])),shape=(len(ids),len(ids))),directed=False)[1]
low=np.full(lab.max()+1,1<<60); np.minimum.at(low,lab,ids); to=low[lab]; fin=node.copy(); pos=np.searchsorted(ids,node); pos[pos==len(ids)]=0; ok=ids[pos]==node; fin[ok]=to[pos[ok]]
moved=(fin[:len(comp)]!=comp)&(comp>0); print('families joined to a larger one',len(np.unique(comp[moved])),'people in them',int(moved.sum()),'new people without a family',int((fin[len(comp):]>=10**8).sum()))
print('largest family',int((fin[1:len(comp)]==1).sum()),'of the people here before,',int((fin==1).sum()),'now'); open(f'{out}/families_joined','w').write(str(len(np.unique(comp[moved]))))
np.save(f'{out}/fin.npy',fin); import pyarrow as pa
i=np.arange(1,top+1); T=pa.table({'id':i,'comp':fin[1:]}); c.register('T',T); c.execute("create or replace table FC as select * from T")
# where each new member of the largest family stands in the diagram: next to a relative
ang=np.fromfile('angle.bin',np.float32) if os.environ.get('ANGLE') is None else np.fromfile(os.environ['ANGLE'],np.float32); A=np.full(top+1,-1,np.float32); m=min(len(ang),len(comp)); A[:m]=ang[:m]; A[:len(comp)][comp!=1]=-1
E1=c.execute("select a,b from h.link where status<>'disputed'").fetchnumpy(); x=np.concatenate([a,E1['a'].astype(np.int64)]); y=np.concatenate([b,E1['b'].astype(np.int64)]); keep=(fin[x]==1); x,y=x[keep],y[keep]
while True:
    s=(A[x]>=0)&(A[y]<0); t=(A[y]>=0)&(A[x]<0)
    if not s.any() and not t.any(): break
    A[y[s]]=A[x[s]]; t&=A[x]<0; A[x[t]]=A[y[t]]
print('in the largest family without a place',int(((fin==1)&(A<0)).sum())); A.tofile(f'{out}/angle.bin')
# files
esc="nullstr '\\N', delimiter '\t', header false, quote ''"
clean=lambda e:f"replace(replace(replace(replace({e},'\\','\\\\'),chr(9),' '),chr(10),' '),chr(13),' ')"
c.execute(f"""copy (select final,'records',ext,{clean('name')},coalesce(sex,psex,'U'),coalesce(left(bd,4)::int,case when ext like 'dtb%' or ext like 'bsg%' then yb end),bd,left(dd,4)::int,dd,{clean('bp')},{clean('dp')},{clean('occ')},null::varchar,0,least(recs,32000),coalesce(left(bd,4)::int,yb),'f','f',fc.comp,(select string_agg(x,' | ') from unnest(list_filter(list_distinct(codes),x->x<>codes[1])[1:5]) t(x)) from newp join FC on FC.id=final order by final) to '{out}/person.tsv' ({esc})""")
c.execute(f"copy (select id,type,a,b,'records','probable',cite from newl order by id) to '{out}/link.tsv' ({esc})")
# people already here: new values where there were none, and the family they are now part of. What they had before is kept in before.tsv
c.execute(f"""create or replace table chg as select p.id,u.bd,u.dd,case when u.bd is not null then {clean('u.bp')} end bp,case when u.dd is not null then {clean('u.dp')} end dp,{clean('u.occ')} occ,nullif(concat_ws(' | ',case when u.bd is not null then bcode end,case when u.dd is not null then dcode end),'') cite,case when fc.comp<>p.component then fc.comp end comp
  from AP p join FC on FC.id=p.id left join upd u on u.id=p.id where u.bd is not null or u.dd is not null or fc.comp<>p.component""")
c.execute(f"copy (select id,bd,left(bd,4)::int,bp,dd,left(dd,4)::int,dp,occ,cite,comp from chg order by id) to '{out}/change.tsv' ({esc})")
q("select count(*) changed,count(bd) births,count(dd) deaths,count(occ) occ,count(comp) families from chg")

for t in('person','link'):
    with open(f'{out}/{t}.tsv',encoding='utf8') as f: open(f'{out}/{t}.head','w').write(f.readline())
