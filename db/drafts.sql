-- Families prepared by a person's own AI, waiting to be opened by that person. Safe to repeat.
-- The contents are encrypted with a key made from the link, which is not stored, so they can be read only by whoever has the link. Rows are deleted after 7 days, or once the family is saved.
create table if not exists draft (
  id text primary key,                        -- made from the link, one way
  data bytea not null, visitor text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists draft_updated on draft(updated_at);
