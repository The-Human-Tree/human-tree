-- Joins pairs whose full name, birth date and death date all agree to the day. Everything less certain waits for a person.
-- Each join is signed "Automatic matching" in Recent changes and can be undone there like any other.
\set ON_ERROR_STOP on
begin;
insert into contributor(name,token) select 'Automatic matching', 'disabled-'||gen_random_uuid() where not exists (select 1 from contributor where name='Automatic matching');
create temp table j as select distinct on (m.b) m.id, m.a, m.b, a.name from match m join person a on a.id=m.a join person b on b.id=m.b
  where m.status='open' and norm(a.name)=norm(b.name) and length(a.birth_date)=10 and a.birth_date=b.birth_date and length(a.death_date)=10 and a.death_date=b.death_date order by m.b, m.a;
create temp table mv as select l.id, l.type, l.a, l.b, coalesce(x.a,l.a) na, coalesce(z.a,l.b) nb, coalesce(x.id,z.id) mid
  from link l left join j x on x.b=l.a left join j z on z.b=l.b where (x.id is not null or z.id is not null) and l.status<>'disputed';
update link l set a=mv.na, b=mv.nb from mv where mv.id=l.id and mv.na<>mv.nb;
update person p set merged_into=j.a from j where p.id=j.b;
update match m set status='accepted', decided_at=now() from j where j.id=m.id;
insert into revision(person_id,contributor_id,action,summary,before)
select j.a, (select id from contributor where name='Automatic matching'), 'merge', 'Merged two records of '||j.name||': same name, birth date and death date',
  jsonb_build_object('drop',j.b,'match',j.id,'moved',coalesce((select jsonb_agg(jsonb_build_object('id',mv.id,'type',mv.type,'a',mv.a,'b',mv.b,'na',mv.na,'nb',mv.nb)) from mv where mv.mid=j.id and mv.na<>mv.nb),'[]'))
from j;
commit;
select count(*) joined from revision where action='merge';
