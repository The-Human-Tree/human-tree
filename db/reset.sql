truncate revision, match, contributor, link, person, meta restart identity cascade;
drop index if exists person_name, person_known, person_made, person_family, link_flagged, link_a, link_b, match_a, match_b, revision_person;
