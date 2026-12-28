"""Loads the people of the tree and the records into work databases, and finds which records the source has already put with someone.
Needs, in this folder: db/person.csv, db/link.csv (export.sh), rec/*.parquet (parse.py), recon/seen.tsv.zst (people.sh). Makes ht.duckdb and nl.duckdb."""
import duckdb, pyarrow as pa
from parse import gnorm, snorm
c=duckdb.connect('ht.duckdb'); c.execute("set memory_limit='30GB'")
c.execute("create or replace table person as select * from read_csv('db/person.csv',sample_size=-1)"); c.execute("create or replace table link as select * from read_csv('db/link.csv',sample_size=-1)")
# names as they sound, so that spellings agree
PRE={'van','de','den','der','het','ten','ter','te','la','le','du','von','in','op',"'t",'vande','vander','vanden','d',"d'"}
def surname(n):
    t=n.split(' ')
    for i,x in enumerate(t):
        if i and x.lower() in PRE: return ' '.join(t[i:])
    return t[-1] if len(t)>1 else ''
names=[r[0] for r in c.execute("select distinct name from person where source='openarchives'").fetchall()]
t=pa.table({'name':names,'gk':[gnorm(n) for n in names],'sk':[snorm(surname(n)) for n in names]}); c.register('t',t); c.execute("create or replace table namekey as select * from t")
c.execute("""create or replace table pk as select p.*,k.gk,k.sk from person p join namekey k using(name) where source='openarchives' and merged_into is null""")
# couples: spouse links plus two parents of one child
c.execute("""create or replace table couple as with x as (
 select least(a,b) a,greatest(a,b) b from link where type='S' and source='openarchives'
 union select least(l.a,m.a),greatest(l.a,m.a) from link l join link m on l.b=m.b and l.a<m.a and l.type='P' and m.type='P' and l.source='openarchives' and m.source='openarchives'),
 y as (select distinct * from x),
 z as (select f.id f,m.id m,f.gk fgk,f.sk fsk,m.gk mgk,m.sk msk,f.est_year fy,m.est_year my,f.name fname,m.name mname,f.sex fs,m.sex ms from y join pk f on f.id=y.a join pk m on m.id=y.b
   union all select m.id,f.id,m.gk,m.sk,f.gk,f.sk,m.est_year,f.est_year,m.name,f.name,m.sex,f.sex from y join pk f on f.id=y.a join pk m on m.id=y.b)
 select * from z where fs<>'F' and ms<>'M'""")
print(c.sql("select count(*),count(distinct (least(f,m),greatest(f,m))) from couple"))
c.execute("""create or replace table kids as select k.f,k.m,p.id,p.gk,p.sk,p.birth_date,p.birth_year,p.death_date,p.death_year,p.est_year,p.name from couple k join link a on a.a=k.f and a.type='P' join link b on b.a=k.m and b.type='P' and b.b=a.b join pk p on p.id=a.b""")
c.close()

# the records, and the people the source found in each
import duckdb,os
c=duckdb.connect('nl.duckdb'); c.execute("set memory_limit='40GB'; set threads=10; set preserve_insertion_order=false"); 
c.execute("attach 'ht.duckdb' as h (read_only)")
q=lambda s:print(c.sql(s).df().to_string(),flush=True)
c.execute("""create or replace table pk as select id,ext_id,name,sex,birth_year,birth_date,death_year,death_date,birth_place,est_year,hidden,component,gk,sk from h.pk""")
c.execute("""create or replace table rec as select row_number() over() rid,*,coalesce(try_cast(left(bdate,4) as int), try_cast(left(edate,4) as int)-coalesce(age,case when t in('bsg','dtb_d') then 0 end)) yb from 'rec/*.parquet' where t<>'dtb_t'""")
q("select count(*) recs,count(distinct (arc,guid,side)) uniq from rec")
c.execute("""create or replace table seen as select distinct s.arc,s.guid,k.id,k.gk,k.sk,k.sex from read_csv('recon/seen.tsv.zst',delim='\t',header=false,quote='',columns={'uuid':'varchar','arc':'varchar','guid':'varchar','pers':'varchar'}) s join pk k on k.ext_id=s.uuid""")
q("select count(*) seen,count(distinct id) people from seen")
# which role each known person has in the record: child, father or mother, by name; only when exactly one fits
c.execute("""create or replace table role as with x as (select r.rid,s.id,
   case when s.gk=r.fgk and s.sk=r.fsk and s.sex<>'F' then 1 else 0 end f, case when s.gk=r.mgk and s.sk=r.msk and s.sex<>'M' then 1 else 0 end m,
   case when s.gk=r.gk and (s.sk=r.sk or s.sk=r.fsk) and not (r.sex<>'U' and s.sex<>'U' and r.sex<>s.sex) then 1 else 0 end x
   from rec r join seen s using(arc,guid))
 select * from x where f+m+x>0""")
q("select f,m,x,count(*) n from role group by 1,2,3 order by 1,2,3")
c.close()

# which of them is the child, the father and the mother
import duckdb
c=duckdb.connect('nl.duckdb'); c.execute("set memory_limit='40GB'; set threads=8; set preserve_insertion_order=false")
q=lambda s:print(c.sql(s).df().to_string(),flush=True)
# one person per role. A father and child of the same name are told apart by age: a child is born when the record says, a father is at least 13 years older.
c.execute("""create or replace table who as with a as (select o.rid,o.id,o.f,o.m,o.x,r.yb,p.est_year ey from role o join rec r using(rid) join pk p using(id)),
 b as (select *,case when f+m+x=1 then case when f=1 then 'f' when m=1 then 'm' else 'x' end when yb is null or ey is null then null when abs(ey-yb)<=6 then 'x' when yb-ey between 13 and 80 then case when f=1 then 'f' else 'm' end end k from a)
 select rid,case when count(distinct id) filter(where k='f')=1 then min(id) filter(where k='f') end f,case when count(distinct id) filter(where k='m')=1 then min(id) filter(where k='m') end m,
  case when count(distinct id) filter(where k='x')=1 then min(id) filter(where k='x') end x, count(distinct id) filter(where k='x')>1 xx, bool_or(k is null) unclear from b group by 1""")
q("select r.t,r.side,count(*) n,count(w.x) child,count(*) filter(where w.f is not null and w.m is not null) twop,count(*) filter(where w.x is null and not coalesce(w.xx,false) and w.f is not null and w.m is not null) twop_new,count(*) filter(where w.x is null and not coalesce(w.xx,false) and (w.f is null)<>(w.m is null)) one_new, count(*) filter(where w.rid is null and r.fgk is not null and r.mgk is not null and r.fsk is not null and r.msk is not null) none_parents from rec r left join who w using(rid) group by 1,2 order by 1,2")
c.close()

# people the source found under a name that differs
import duckdb
c=duckdb.connect('nl.duckdb'); c.execute("set memory_limit='40GB'; set threads=8; set preserve_insertion_order=false")
q=lambda s:print(c.sql(s).df().to_string(),flush=True)
# people the source places in a record under a name that differs from the one written there
c.execute("""create or replace table odd as select s.arc,s.guid,s.id from seen s anti join (select r.arc,r.guid,o.id from role o join rec r using(rid)) z using(arc,guid,id)""")
q("select count(*) from odd")
c.execute("""create or replace table odd1 as select r.rid,min(o.id) id,count(distinct o.id) n,bool_or(p.sk=r.sk or p.gk=r.gk) alike from odd o join rec r using(arc,guid) left join who w on w.rid=r.rid join pk p on p.id=o.id
 where w.x is null and not coalesce(w.xx,false) and abs(p.est_year-r.yb)<=4 and not (r.sex<>'U' and p.sex<>'U' and r.sex<>p.sex) and (r.sex<>'U' or r.t not in('bsh')) group by 1""")
q("select r.t,n,alike,count(*) from odd1 join rec r using(rid) group by 1,2,3 order by 1,2,3")
q("select r.t,r.name,r.yb,r.sname,p.name,p.est_year,o.alike from odd1 o join rec r using(rid) join pk p using(id) where n=1 using sample 16")
q("select t,count(*) from rec r join who w using(rid) where w.x is null and not coalesce(w.xx,false) and w.f is not null and w.m is not null and rid not in (select rid from odd1) group by 1")
c.close()

# one row for each record
import duckdb
c=duckdb.connect('nl.duckdb'); c.execute("set memory_limit='40GB'; set threads=9; set preserve_insertion_order=false; attach 'ht.duckdb' as h (read_only)")
c.execute("""create or replace table item as select r.rid,coalesce(w.x,case when o.n=1 and coalesce(o.alike,false) then o.id end) x,w.f,w.m,coalesce(w.xx,false) or (o.rid is not null and not (o.n=1 and coalesce(o.alike,false))) doubt from rec r left join who w using(rid) left join odd1 o using(rid)""")
c.execute("""create or replace table home as select f,m,arc,count(*) n from (select w.f,w.m,r.arc from who w join rec r using(rid) where w.f is not null and w.m is not null) group by 1,2,3""")
c.execute("""create or replace table par as select l.b id,min(p.id) filter(where p.sex<>'F') f,min(p.id) filter(where p.sex<>'M') m,max(p.gk) filter(where p.sex<>'F') fgk,max(p.sk) filter(where p.sex<>'F') fsk,max(p.gk) filter(where p.sex<>'M') mgk,max(p.sk) filter(where p.sex<>'M') msk from h.link l join pk p on p.id=l.a where l.type='P' and l.status<>'disputed' group by 1""")
print('ready',c.execute("select count(*) from rec").fetchone())
c.close()
