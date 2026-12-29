set maintenance_work_mem='1GB'; set max_parallel_maintenance_workers=4;
create index if not exists person_name on person using gin(to_tsvector('simple', norm(name)));
-- Well-known people are also found by their Wikipedia title ("Queen Victoria" is recorded as "Victoria"), and by near spellings.
create or replace function known_as(name text, wiki text) returns text language sql immutable parallel safe as $$ select public.norm(name || ' ' || coalesce(replace(regexp_replace(wiki, '^.*/', ''), '_', ' '), '')) $$;
create index if not exists person_known_as on person using gin(to_tsvector('simple', known_as(name, wiki_title))) where fame>0;
create index if not exists person_near on person using gin(norm(name) gin_trgm_ops) where fame>0;
create index if not exists person_made on person(created_by) where created_by is not null;
create index if not exists person_family on person(component, fame desc);
create index if not exists link_flagged on link(status) where status='disputed';
create index if not exists match_a on match(a); create index if not exists match_b on match(b);
create index if not exists revision_person on revision(person_id);
alter table link add constraint link_a_fkey foreign key(a) references person(id), add constraint link_b_fkey foreign key(b) references person(id);
vacuum analyze person; analyze link;
-- Notable people born in a town, for families that are looked up.
create index if not exists person_birthplace on person (norm(split_part(birth_place, ',', 1)), fame desc) where fame >= 10 and source='wikidata';
