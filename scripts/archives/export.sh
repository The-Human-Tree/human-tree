#!/bin/bash
# Copies the people and links of the clean database to files that DuckDB can read. Reads only.
mkdir -p db
Q(){ PGOPTIONS="-c default_transaction_read_only=on" psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "$1"; }
Q "copy (select id,source,ext_id,name,sex,birth_year,birth_date,death_year,death_date,birth_place,death_place,est_year,living,hidden,component,merged_into,fame from person) to stdout csv header" > db/person.csv
Q "copy (select id,type,a,b,source,status from link) to stdout csv header" > db/link.csv
Q "copy (select id,component from person) to stdout csv header" > db/component.csv
