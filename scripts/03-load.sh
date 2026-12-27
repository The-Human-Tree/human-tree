#!/bin/bash
# Loads the downloaded files into Postgres: staging in parallel, then Wikidata, Dutch records, families, indexes.
cd "$(dirname "$0")/.." || exit 1
P="psql -h localhost -p 5544 -U humantree -d humantree -v ON_ERROR_STOP=1 -q -P pager=off"
# drops the last line of a file that was cut off mid-row
whole(){ [ -z "$(tail -c1 "$1")" ] && cat "$1" || sed '$d' "$1"; }
kv(){ [ -s "data/raw/wd/$1.csv" ] && [ "$(head -c1 "data/raw/wd/$1.csv")" != "{" ] || { echo "no $1, skipped"; return; }; whole "data/raw/wd/$1.csv" | awk -v k="${2:-$1}" 'NR>1{print k","$0}' | $P -c "copy s_kv(k,s,v) from stdin csv" && echo "staged $1"; }
dt(){ awk -v k="$1" 'NR>1{print k","$0}' "data/raw/wd/$2.csv" | $P -c "copy s_date(k,s,t,pr) from stdin csv" && echo "staged $1"; }
tab(){ $P -c "copy $1 from stdin csv header" < "$2" && echo "staged $1"; }
$P -f db/staging.sql
tab s_people data/raw/wd/people.csv & tab s_nl data/raw/nl/people.csv & tab s_pc data/raw/nl/parent_child.csv & tab s_co data/raw/nl/couples.csv &
dt birth birth2 & dt death death2 &
for k in label_en label_mul label_any desc_en sitelinks image birthplace deathplace enwiki link_P22 link_P25 link_P40 link_P26 link_P3373 birth_julian death_julian birthplace_mul; do kv $k & done
kv desc_known desc_en & kv link_P26_tail link_P26 &
wait
run(){ echo "== $1"; PGOPTIONS="-c work_mem=1GB -c maintenance_work_mem=2GB" $P -f "db/$1.sql" || exit 1; }
if [ "$(psql -h localhost -p 5544 -U humantree -d humantree -Atc "select count(*) from revision where contributor_id not in (select id from contributor where name='Automatic matching')")" != 0 ]; then echo "People have already contributed to this database. Loading again would erase that, so this stops here."; exit 1; fi
run reset; run load_wikidata; run load_openarchives; run load_matches; run join_certain
node --max-old-space-size=8192 --import tsx scripts/compute.ts && run indexes && echo "Loaded."
