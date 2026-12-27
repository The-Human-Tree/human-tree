-- Turns the staged Dutch records into people and links. Run after Wikidata, which supplies the sex of first names.
\set ON_ERROR_STOP on
\timing on
create or replace function y(t text) returns smallint language sql immutable as $$ select (substring(t from '(1[0-9]{3}|20[0-2][0-9])'))::smallint $$;
create or replace function d(t text) returns text language sql immutable as $$ select case when t ~ '^\d{4}(-\d\d(-\d\d)?)?$' then t when t ~ '1[0-9]{3}' then 'about '||substring(t from '(1[0-9]{3})') end $$;
-- Skip records that carry no name or no family link: they add nothing to a tree.
-- Sex is missing from this extract. Take it from the first name when Wikidata's people with that name are almost all one sex.
create unlogged table w_first as
select norm(split_part(name,' ',1)) f, case when avg((sex='M')::int)>0.97 then 'M' when avg((sex='F')::int)>0.97 then 'F' end sex
from person where source='wikidata' and sex<>'U' group by 1 having count(*)>=5;
insert into person(source,ext_id,name,sex,birth_year,birth_date,death_year,death_date,birth_place)
select 'openarchives', n.uuid, btrim(n.name), coalesce(f.sex,'U'),
  y(n.bd), d(n.bd), y(n.dd), d(n.dd), nullif(btrim(n.bp),'')
from s_nl n left join w_first f on f.f=norm(split_part(btrim(n.name),' ',1))
where coalesce(btrim(n.name),'')<>'' order by n.id
on conflict(ext_id) do nothing;
analyze person;
create unlogged table w_id as select n.id nid, p.id pid, p.birth_year y, p.death_year dy from s_nl n join person p on p.ext_id=n.uuid;
create unique index on w_id(nid) include (pid,y,dy); analyze w_id;
insert into link(type,a,b,source,status,reason)
select 'P',a.pid,b.pid,'openarchives',
  case when b.y-a.y<11 or b.y-a.y>90 or b.y>a.dy+2 then 'disputed' else 'probable' end,
  case when b.y-a.y<11 then 'The parent would have been '||greatest(b.y-a.y,0)||' when this child was born'
       when b.y-a.y>90 then 'The parent would have been '||(b.y-a.y)||' when this child was born'
       when b.y>a.dy+2 then 'The child was born '||(b.y-a.dy)||' years after the parent died' end
from s_pc l join w_id a on a.nid=l.a join w_id b on b.nid=l.b;
insert into link(type,a,b,source,status) select 'S',a.pid,b.pid,'openarchives','probable' from s_co l join w_id a on a.nid=l.a join w_id b on b.nid=l.b;
drop table w_first; drop table w_id; drop table s_nl, s_pc, s_co;
analyze link;
select source,count(*) from person group by 1; select source,type,status,count(*) from link group by 1,2,3 order by 1,2,3;
