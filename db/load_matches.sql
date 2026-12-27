-- Pairs that look like one person in both collections: same normalised name and the same exact birth date. A human decides each one.
\set ON_ERROR_STOP on
create temp table s_br(q text, uuid text, name text, bd text);
\copy s_br from 'data/raw/nl/bridges.csv' csv header
insert into match(a,b,score,evidence)
select distinct on (a.id,b.id) a.id, b.id, 0, '{}' from s_br s
join person a on a.ext_id='Q'||ltrim(s.q,'Q') join person b on b.ext_id=s.uuid where a.id<>b.id
on conflict do nothing;
select count(*) from match;
