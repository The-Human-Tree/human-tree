"""Hides what the source says about the parents, finds them by name instead, and compares."""
import duckdb
c=duckdb.connect('nl.duckdb',read_only=True); c.execute("set memory_limit='40GB'; set threads=9")
q=lambda s:print(c.sql(s).df().to_string(),flush=True)
c.execute("create temp table C0 as select * from C where round=0"); T=c.execute("select count(*)*0.37 from C0").fetchone()[0]
c.execute("create temp table nf as select fgk,fsk,count(distinct f) n from C0 group by 1,2"); c.execute("create temp table nm as select mgk,msk,count(distinct m) n from C0 group by 1,2")
c.execute("create temp table s as select k.*,w.f tf,w.m tm from W w join key k using(rid) where w.how=1 and k.fgk is not null and k.mgk is not null and length(k.fsk)>1 and length(k.msk)>1 and w.rid%4=0")
for d in(0,60):
    q(f"""with a as (select s.rid,s.t,s.tf,s.tm,s.fgk,s.fsk,s.mgk,s.msk,k.f,k.m from s join C0 k using(fgk,fsk,mgk,msk) where s.y0+{d}-k.my between 13 and 52 and s.y0+{d}-k.fy between 13 and 75),
     u as (select rid,t,tf,tm,any_value(fgk) fgk,any_value(fsk) fsk,any_value(mgk) mgk,any_value(msk) msk,min(f) f,min(m) m from a group by 1,2,3,4 having count(distinct (f,m))=1)
     select t,floor(2+log10(nf.n*nm.n/{T}*20))<=0 rare,count(*) found,round(100.0*avg((f=tf and m=tm)::int),2) same_couple,round(100.0*avg((f=tf or m=tm)::int),2) one_parent_same,(select count(*) from s z where z.t=u.t) tried from u join nf using(fgk,fsk) join nm using(mgk,msk) group by 1,2 order by 2 desc,1""")
q("""with a as (select s.rid,s.tf,s.tm,k.f,k.m,s.fsk,s.msk from s join C0 k using(fgk,fsk,mgk,msk) where s.y0-k.my between 13 and 52 and s.y0-k.fy between 13 and 75), u as (select rid,tf,tm,min(f) f,min(m) m from a group by 1,2,3 having count(distinct(f,m))=1)
 select pf.name tree_father,pt.name source_father,pf.yb y1,pt.yb y2,pm.name tree_mother,qt.name source_mother,pm.yb y3,qt.yb y4 from u join P pf on pf.id=f join P pt on pt.id=tf join P pm on pm.id=m join P qt on qt.id=tm where f<>tf and m<>tm limit 12""")
