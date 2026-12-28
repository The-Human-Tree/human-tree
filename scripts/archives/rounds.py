import duckdb,sys,time,pyarrow as pa,family
from family import run
c=duckdb.connect('nl.duckdb'); c.execute("set memory_limit='40GB'; set threads=9; set preserve_insertion_order=false; attach 'ht.duckdb' as h (read_only)")
q=lambda s:print(c.sql(s).df().to_string(),flush=True); n=lambda s:c.execute(s).fetchone()[0]
if sys.argv[1]=='start':
    c.execute("""create or replace table P as select id,gk,sk,sex,est_year yb,case when length(birth_date)=10 then birth_date end bd,case when length(death_date)=10 then death_date end dd,name,false isnew,0 round from pk""")
    c.execute("""create or replace table C as select f,m,fgk,fsk,mgk,msk,fy,my,0 round from h.couple where fgk is not null and mgk is not null and length(fsk)>1 and length(msk)>1""")
    c.execute("create or replace table K as select distinct f,m,id from h.kids")
    c.execute("create or replace table PN as select id,f,m,fgk,fsk,mgk,msk from par")       # names of the parents each person has
    c.execute("create or replace table A as select rid,x id,0 round from item where x is not null and not doubt")
    c.execute("create or replace table W(rid bigint,f int,m int,how int,round int)")         # whose child each record's person is
    c.execute("create or replace table PL(child int,f int,m int,rid bigint,round int,isnew bool)"); c.execute("create or replace table SL(a int,b int,rid bigint,round int)")
    c.execute("create or replace table key as select rid,arc,guid,t,side,yb,coalesce(yb,try_cast(left(edate,4) as int)-26) y0,try_cast(left(edate,4) as int) ey,gk,sk,sex,fgk,fsk,mgk,msk,sgk,ssk from rec")
    c.execute("create or replace table skip as select rid from item where x is null and doubt")
R=int(sys.argv[2]) if len(sys.argv)>2 else 1
for rnd in range(R,R+int(sys.argv[3] if len(sys.argv)>3 else 1)):
    t0=time.time(); print('--- round',rnd,flush=True)
    # 1. people who are here already, found by their marriage: one side is known, or the names and ages of both fit one couple
    c.execute("create or replace temp table free as select k.* from key k where k.t in('bsh','bso') and k.rid not in (select rid from A) and k.rid not in (select rid from skip)")
    c.execute("create or replace temp table free0 as select r.rid,r.gk,r.sk,coalesce(r.bdate,r.edate) bd from rec r where r.t='bsg' and length(r.sk)>1 and length(coalesce(r.bdate,r.edate))=10 and coalesce(r.bdate,r.edate) not like '%-01-01' and r.rid not in (select rid from A) and r.rid not in (select rid from skip)")
    c.execute("""create or replace temp table wed as select g.rid gr,b.rid br,ga.id gx,ba.id bx,g.gk,g.sk,b.gk bgk,b.sk bsk,g.yb gy,b.yb by_,g.ey y from key g join key b using(arc,guid) left join A ga on ga.rid=g.rid left join A ba on ba.rid=b.rid where g.t='bsh' and b.t='bsh' and g.side='GROOM' and b.side='BRIDE'""")
    c.execute("""create or replace temp table fx as with a as (
       select br rid,k.m id,(gr,gx) o from wed join C k on k.f=gx and k.mgk=bgk and k.msk=bsk where gx is not null and bx is null and abs(k.my-coalesce(by_,y-26))<=20
       union all select gr,k.f,(br,bx) from wed join C k on k.m=bx and k.fgk=gk and k.fsk=sk where bx is not null and gx is null and abs(k.fy-coalesce(gy,y-28))<=20
       union all select r.rid,k.f,(0,0) from free r join C k on k.fgk=r.gk and k.fsk=r.sk and k.mgk=r.sgk and k.msk=r.ssk where r.t='bso' and r.sex<>'F' and abs(k.fy-r.yb)<=8
       union all select r.rid,k.m,(0,0) from free r join C k on k.mgk=r.gk and k.msk=r.sk and k.fgk=r.sgk and k.fsk=r.ssk where r.t='bso' and r.sex<>'M' and abs(k.my-r.yb)<=8)
      select rid,min(id) id from a group by 1 having count(distinct id)=1""")
    # and by a birth record with the same name and the same day
    c.execute("insert into fx select r.rid,p.id from free0 r join P p on p.bd=r.bd and p.gk=r.gk and p.sk=r.sk where not p.isnew")
    c.execute("""insert into fx with a as (select gr,br,k.f,k.m from wed join C k on k.fgk=gk and k.fsk=sk and k.mgk=bgk and k.msk=bsk where gx is null and bx is null and abs(k.fy-coalesce(gy,y-27))<=12 and abs(k.my-coalesce(by_,y-25))<=12),
       u as (select gr,br,min(f) f,min(m) m from a group by 1,2 having count(distinct (f,m))=1) select gr,f from u union all select br,m from u""")
    c.execute("""create or replace temp table fx2 as select f.rid,f.id,case when p.id is null then 'none' when k.fgk is null and k.mgk is null then 'same' when (p.fgk=k.fgk or p.fsk=k.fsk) and (p.mgk=k.mgk or p.msk=k.msk) then 'same' else 'other' end par from (select rid,min(id) id from fx group by 1 having count(distinct id)=1) f join key k using(rid) left join PN p on p.id=f.id where f.rid not in (select rid from skip)""")
    q("select par,count(*) from fx2 group by 1")
    c.execute("insert into skip select rid from fx2 where par='other' and rid not in (select rid from A)")
    c.execute(f"insert into A select rid,id,{rnd} from fx2 where par<>'other' and rid not in (select rid from A)")
    # 2. whose children the people in the records are: as the source says, or by the parents' names
    if rnd==1: c.execute("insert into W select i.rid,i.f,i.m,1,1 from item i where i.f is not null and i.m is not null and i.f<>i.m and i.rid not in (select rid from skip)")
    c.execute("create or replace temp table nf as select fgk,fsk,count(distinct f) n from C group by 1,2"); c.execute("create or replace temp table nm as select mgk,msk,count(distinct m) n from C group by 1,2")
    c.execute("create or replace temp table home as select distinct w.f,w.m,k.arc from W w join key k using(rid)")
    if rnd==1: c.execute("insert into home select distinct f,m,arc from main.home")
    tot=n("select count(*) from C")*0.37
    c.execute(f"""create or replace temp table hit as with t as (select k.*,i.f if_,i.m im from key k left join item i using(rid) where k.fgk is not null and k.mgk is not null and length(k.fsk)>1 and length(k.msk)>1 and k.rid not in (select rid from W) and k.rid not in (select rid from skip)),
      a as (select t.rid,t.arc,k.fgk,k.fsk,k.mgk,k.msk,k.f,k.m from t join C k using(fgk,fsk,mgk,msk) where (t.if_ is null or t.if_=k.f) and (t.im is null or t.im=k.m) and t.y0-k.my between 13 and 52 and t.y0-k.fy between 13 and 75),
      u as (select rid,any_value(arc) arc,any_value(fgk) fgk,any_value(fsk) fsk,any_value(mgk) mgk,any_value(msk) msk,min(f) f,min(m) m from a group by 1 having count(distinct (f,m))=1)
      select u.rid,u.f,u.m from u join nf using(fgk,fsk) join nm using(mgk,msk) left join home h on h.f=u.f and h.m=u.m and h.arc=u.arc where u.f<>u.m and floor(2+log10(nf.n*nm.n/{tot}*20))<=case when h.f is null then 0 else 1 end""")
    c.execute(f"insert into W select rid,f,m,2,{rnd} from hit")
    print('records with parents',n(f"select count(*) from W where round={rnd}"),round(time.time()-t0),'s',flush=True)
    # 3. sort them out, couple by couple
    family.PY.clear(); family.PY.update(c.execute("select id,yb from P where yb is not null").fetchall())
    family.PD.clear(); family.PD.update(c.execute("select p.id,coalesce(left(p.dd,4)::int,k.death_year) from P p left join pk k using(id) where p.dd is not null or k.death_year is not null").fetchall())
    cur=c.cursor(); c.execute(f"create or replace table now as select distinct f,m from W where round={rnd}")
    cur.execute(f"""select w.f,w.m,0 k,w.rid,r.t,r.side,r.arc,r.guid,r.edate,case when r.t='bso' and r.arc in('vev','rar','haw') then null else r.bdate end bdate,r.yb,r.age,r.name,r.gn,r.gk,r.sex,a.id x,null dd from W w join rec r using(rid) left join A a using(rid) where w.round={rnd}
      union all select k.f,k.m,1,p.id,null,null,null,null,null,p.bd,p.yb,null,p.name,null,p.gk,p.sex,p.id,p.dd from K k join now using(f,m) join P p on p.id=k.id order by 1,2,3,4""")
    new,att,bad,st=run(cur); print(st)
    base=max(20000000,n("select max(id) from P"))+1
    NP=[(base+i,p.gk,p.sex,p.yb or min(int(r[8][:4]) for r in p.recs)-26,p.bd,p.dd,p.name,f,m,p.recs[0][3]) for i,(f,m,p) in enumerate(new)]
    AS=[(r[3],base+i) for i,(f,m,p) in enumerate(new) for r in p.recs]
    T=lambda rows,names:pa.table({k:list(v) for k,v in zip(names,zip(*rows))}) if rows else None
    np_=T(NP,['id','gk','sex','yb','bd','dd','name','f','m','rid']); as_=T(AS,['rid','id']); at_=T(att,['id','rid','f','m'])
    if at_ is not None:
        c.register('at_',at_); c.execute(f"insert into A select rid,min(id),{rnd} from at_ where rid not in (select rid from A) group by 1")
        # parents for someone who had none
        c.execute(f"create or replace temp table np0 as select id,min(f) f,min(m) m,min(rid) rid from at_ where f is not null and id not in (select id from PN) and id<>f and id<>m group by 1 having count(distinct (f,m))=1")
        c.execute(f"insert into PL select id,f,m,rid,{rnd},false from np0"); c.execute("insert into K select f,m,id from np0")
        c.execute("insert into PN select x.id,x.f,x.m,a.gk,a.sk,b.gk,b.sk from np0 x join P a on a.id=x.f join P b on b.id=x.m"); print('people here already who gain parents',n("select count(*) from np0"))
    if np_ is not None:
        c.register('np_',np_); c.register('as_',as_)
        c.execute(f"insert into P select x.id,x.gk,r.sk,coalesce(x.sex,'U'),x.yb,x.bd,x.dd,x.name,true,{rnd} from np_ x join rec r using(rid)")
        c.execute("insert into K select f,m,id from np_"); c.execute(f"insert into PL select id,f,m,rid,{rnd},true from np_"); c.execute(f"insert into A select rid,id,{rnd} from as_")
        c.execute("insert into PN select x.id,x.f,x.m,a.gk,a.sk,b.gk,b.sk from np_ x join P a on a.id=x.f join P b on b.id=x.m")
    print('new people',len(NP),round(time.time()-t0),'s',flush=True)
    # 4. marriages: two people who are both here now, or one who is and a partner who is not
    c.execute("""create or replace temp table wed as select g.rid gr,b.rid br,ga.id gx,ba.id bx,g.gk,g.sk,b.gk bgk,b.sk bsk,g.yb gy,b.yb by_,g.ey y from key g join key b using(arc,guid) left join A ga on ga.rid=g.rid left join A ba on ba.rid=b.rid where g.t='bsh' and b.t='bsh' and g.side='GROOM' and b.side='BRIDE'""")
    base=n("select max(id) from P")+1
    c.execute(f"""create or replace temp table mate as with a as (
       select br rid,gx known,bgk gk,bsk sk,coalesce(by_,y-25) yb,by_ is not null dated,'F' sex,y from wed where gx is not null and bx is null union all select gr,bx,gk,sk,coalesce(gy,y-28),gy is not null,'M',y from wed where bx is not null and gx is null),
       b as (select * from a where gk is not null and length(sk)>1 and yb<=case when dated then 1915 else 1890 end and rid not in (select rid from skip)),
       g as (select known,gk,sk,sex,min(rid) rid,min(yb) yb,max(yb)-min(yb) spread from b group by all) select {base}+row_number() over(order by known,rid)-1 id,* from g where spread<=3""")
    # leave out a partner whose name and age already belong to a partner of the same person
    c.execute(f"insert into P select m.id,m.gk,m.sk,m.sex,m.yb,null,null,r.name,true,{rnd} from mate m join rec r using(rid)")
    c.execute(f"""insert into A select w.br,m.id,{rnd} from wed w join mate m on m.known=w.gx and m.sex='F' and m.gk=w.bgk and m.sk=w.bsk where w.bx is null and w.br not in (select rid from skip) union select w.gr,m.id,{rnd} from wed w join mate m on m.known=w.bx and m.sex='M' and m.gk=w.gk and m.sk=w.sk where w.gx is null and w.gr not in (select rid from skip)""")
    print('new partners',n("select count(*) from mate"))
    c.execute("""create or replace temp table duo as select ga.id f,ba.id m,min(w.gr) rid from wed w join A ga on ga.rid=w.gr join A ba on ba.rid=w.br where ga.id<>ba.id group by 1,2""")
    c.execute("""delete from duo where exists (select 1 from C where C.f=duo.f and C.m=duo.m) or exists(select 1 from SL where SL.a=duo.f and SL.b=duo.m) or exists(select 1 from K where K.f=duo.f and K.m=duo.m) or exists (select 1 from h.link l where l.type='S' and least(l.a,l.b)=least(duo.f,duo.m) and greatest(l.a,l.b)=greatest(duo.f,duo.m))""")
    c.execute(f"insert into SL select f,m,rid,{rnd} from duo")
    c.execute(f"insert into C select d.f,d.m,a.gk,a.sk,b.gk,b.sk,a.yb,b.yb,{rnd} from duo d join P a on a.id=d.f join P b on b.id=d.m where a.gk is not null and b.gk is not null and length(a.sk)>1 and length(b.sk)>1 and a.yb is not null and b.yb is not null")
    print('new couples',n("select count(*) from duo"),'people so far',n("select count(*) from P where isnew"),round(time.time()-t0),'s',flush=True)
