-- The Dutch file writes accented letters as codes (Bartholom\u00EBe), and the first load kept them that way.
-- Turns the codes into letters. Safe to run again: it only touches Dutch records that still hold a code.
begin;
create temp table was on commit drop as select id, name, birth_place, death_place from person where source = 'openarchives' and (name ~ '\\' or birth_place ~ '\\' or death_place ~ '\\');
create function pg_temp.plain(t text) returns text language sql immutable as $$ select nullif(btrim(regexp_replace(unistr(regexp_replace(replace(t, '\\', ' '), '\\([^uU]|$)', '\1', 'g')), '[[:cntrl:][:space:]]+', ' ', 'g')), '') $$;
update person p set name = coalesce(pg_temp.plain(p.name), p.name), birth_place = pg_temp.plain(p.birth_place), death_place = pg_temp.plain(p.death_place) from was w where w.id = p.id;
-- first names with an accent were not recognized, so these people had no sex on record
create temp table first_names on commit drop as select norm(split_part(name, ' ', 1)) f, avg((sex = 'M')::int) m, avg((sex = 'F')::int) w from person where source = 'wikidata' and sex <> 'U' group by 1 having count(*) >= 5;
update person p set sex = case when f.m > 0.97 then 'M' else 'F' end from was w, first_names f where w.id = p.id and p.sex = 'U' and f.f = norm(split_part(btrim(p.name), ' ', 1)) and (f.m > 0.97 or f.w > 0.97);
commit;
