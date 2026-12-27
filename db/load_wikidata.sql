-- Turns the staged Wikidata files (see scripts/03-load.sh) into people and links.
\set ON_ERROR_STOP on
\timing on
set synchronous_commit=off;
-- put back, and checked in one go, by indexes.sql
alter table link drop constraint if exists link_a_fkey, drop constraint if exists link_b_fkey;
create unlogged table w_one as select k, substr(s,32) q, min(v) v from s_kv where k not like 'link%' and k not like '%julian' group by 1,2;
create index on w_one(k,q);
-- the most precise date wins; earlier breaks ties
create unlogged table w_date as
select distinct on (k,s) k, substr(s,32) q, pr,
  -- the source counts years astronomically (0 is 1 BC); we store them as people say them (-1 is 1 BC)
  case when t like '-%' then -split_part(ltrim(t,'-'),'-',1)::int - 1 when t like '0000%' then -1 else split_part(t,'-',1)::int end y, t
from s_date where t ~ '^-?\d+-\d\d-\d\dT' and pr >= 7 and length(split_part(ltrim(t,'-'),'-',1)) <= 4
order by k, s, pr desc, t;
create index on w_date(k,q);
analyze w_one; analyze w_date;
create or replace function fmt_date(t text, pr int, y int) returns text language sql immutable as $$
  select case when pr>=10 then (case when y<0 then '-' else '' end)||lpad(abs(y)::text,4,'0')||substr(split_part(ltrim(t,'-'),'T',1),5,case when pr>=11 then 6 else 3 end)
              when pr=9 then y::text else 'about '||y end $$;
insert into person(source,ext_id,name,sex,birth_year,birth_date,death_year,death_date,birth_place,death_place,description,image,wiki_title,fame)
select 'wikidata', p.q,
  coalesce(le.v, lm.v, la.v), coalesce(p.sex,'U'),
  b.y, fmt_date(b.t,b.pr,b.y), d.y, fmt_date(d.t,d.pr,d.y), coalesce(bp.v,bm.v), dp.v, de.v,
  im.v, ew.v, coalesce(sl.v::int,0)
from (select substr(s,32) q, min(case when g like '%/Q6581097' or g like '%/Q2449503' then 'M' when g like '%/Q6581072' or g like '%/Q1052281' then 'F' end) sex from s_people group by 1) p
left join w_one le on le.k='label_en' and le.q=p.q
left join w_one lm on lm.k='label_mul' and lm.q=p.q
left join w_one la on la.k='label_any' and la.q=p.q
left join w_one de on de.k='desc_en' and de.q=p.q
left join w_one sl on sl.k='sitelinks' and sl.q=p.q
left join w_one im on im.k='image' and im.q=p.q
left join w_one bp on bp.k='birthplace' and bp.q=p.q
left join w_one bm on bm.k='birthplace_mul' and bm.q=p.q
left join w_one dp on dp.k='deathplace' and dp.q=p.q
left join w_one ew on ew.k='enwiki' and ew.q=p.q
left join w_date b on b.k='birth' and b.q=p.q
left join w_date d on d.k='death' and d.q=p.q
where coalesce(le.v,lm.v,la.v) is not null
on conflict (ext_id) do nothing;
-- Dates before the calendar reform arrive converted to the modern calendar. Turn them back into the dates people know them by.
create or replace function julian(x text) returns text language sql immutable as $$
  with p as (select case when x like '-%' then -1 else 1 end s, split_part(ltrim(x,'-'),'-',1)::int y, split_part(ltrim(x,'-'),'-',2)::int m, split_part(ltrim(x,'-'),'-',3)::int d),
  c as (select make_date(s*y,m,d) g, (case when s<0 then 1-y else y end) - (case when m<3 then 1 else 0 end) a, s from p)
  select case when s<0 then '-' else '' end||to_char(g - (floor(a/100.0)-floor(a/400.0)-2)::int,'YYYY-MM-DD') from c $$;
update person p set birth_date=julian(birth_date) from (select distinct substr(s,32) q from s_kv where k='birth_julian') j where p.ext_id=j.q and length(ltrim(birth_date,'-'))=10 and birth_date !~ '^about';
update person p set death_date=julian(death_date) from (select distinct substr(s,32) q from s_kv where k='death_julian') j where p.ext_id=j.q and length(ltrim(death_date,'-'))=10 and death_date !~ '^about';
update person set birth_year=(regexp_match(birth_date,'-?\d+'))[1]::int where source='wikidata' and length(ltrim(birth_date,'-'))=10 and birth_year<>(regexp_match(birth_date,'-?\d+'))[1]::int;
analyze person;
create unlogged table w_link as
with x as (
  select 'P' t, substr(v,32) a, substr(s,32) b from s_kv where k in ('link_P22','link_P25') and v like 'http://www.wikidata.org/entity/Q%'
  union select 'P', substr(s,32), substr(v,32) from s_kv where k='link_P40' and v like 'http://www.wikidata.org/entity/Q%'
  union select 'S', least(substr(s,32),substr(v,32)), greatest(substr(s,32),substr(v,32)) from s_kv where k='link_P26' and v like 'http://www.wikidata.org/entity/Q%'
  union select 'B', least(substr(s,32),substr(v,32)), greatest(substr(s,32),substr(v,32)) from s_kv where k='link_P3373' and v like 'http://www.wikidata.org/entity/Q%')
-- "about" dates can be out by a century, so they only count as impossible when they are wildly off
select t, pa.id a, pb.id b, pa.birth_year ya, pb.birth_year yb, pa.death_year da,
  case when pa.birth_date like 'about%' or pb.birth_date like 'about%' then 100 else 0 end sb, case when pa.death_date like 'about%' or pb.birth_date like 'about%' then 100 else 0 end sd from x join person pa on pa.ext_id=x.a join person pb on pb.ext_id=x.b where pa.id<>pb.id;
insert into link(type,a,b,source,status,reason)
select t,a,b,'wikidata',
  case when t='P' and (yb-ya<11-sb or yb-ya>90+sb or yb>da+2+sd) then 'disputed' else 'recorded' end,
  case when t='P' and yb-ya<11-sb then 'The parent would have been '||greatest(yb-ya,0)||' when this child was born'
       when t='P' and yb-ya>90+sb then 'The parent would have been '||(yb-ya)||' when this child was born'
       when t='P' and yb>da+2+sd then 'The child was born '||(yb-da)||' years after the parent died' end
from w_link where t<>'B';
create index if not exists link_a on link(a); create index if not exists link_b on link(b);
analyze link;
-- siblings only where no shared parent already says so
insert into link(type,a,b,source)
select 'B',a,b,'wikidata' from w_link w where t='B' and not exists (
  select 1 from link x join link y on x.a=y.a and x.type='P' and y.type='P' where x.b=w.a and y.b=w.b);
drop table w_one, w_date, w_link, s_kv, s_date, s_people;
select source,count(*) from person group by 1; select type,status,count(*) from link group by 1,2;
