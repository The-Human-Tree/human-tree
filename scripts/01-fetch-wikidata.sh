#!/bin/bash
# Pulls family links and basic facts for everyone in Wikidata who has a recorded relative.
# Source: QLever's public Wikidata mirror. Licence: CC0.
cd "$(dirname "$0")/../data/raw/wd" || exit 1
PFX='PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX wd: <http://www.wikidata.org/entity/> PREFIX p: <http://www.wikidata.org/prop/> PREFIX psv: <http://www.wikidata.org/prop/statement/value/> PREFIX wikibase: <http://wikiba.se/ontology#> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> PREFIX schema: <http://schema.org/>'
# everyone who appears at either end of a father/mother/child/spouse/sibling link
SET='{ SELECT DISTINCT ?s WHERE { { ?s wdt:P22 ?x } UNION { ?s wdt:P25 ?x } UNION { ?s wdt:P40 ?x } UNION { ?s wdt:P26 ?x } UNION { ?s wdt:P3373 ?x } UNION { ?x wdt:P22 ?s } UNION { ?x wdt:P25 ?s } UNION { ?x wdt:P40 ?s } UNION { ?x wdt:P26 ?s } UNION { ?x wdt:P3373 ?s } } }'
get(){ # name, query
  [ -s "$1.csv" ] && [ -s "$1.ok" ] && { echo "skip $1"; return; }
  for i in $(seq 1 40); do
    code=$(curl -s --compressed -m 900 -A "HumanTreeSeed/0.1" -H "Accept: text/csv" --data-urlencode "query=$PFX $2" https://qlever.dev/api/wikidata -o "$1.csv" -w "%{http_code}")
    n=$(wc -l < "$1.csv" | tr -d ' ')
    echo "$1 http=$code rows=$n"
    if [ "$code" = 200 ] && [ "$n" -gt 10 ] && [ -z "$(tail -c1 "$1.csv")" ] && ! tail -c 400 "$1.csv" | grep -qiE '"exception"|!!!!'; then echo 1 > "$1.ok"; return; fi
    # the service allows 600 seconds of query time an hour and says when to come back; a missing final newline means a cut-off download
    w=$(grep -oE 'retry in [0-9]+' "$1.csv" | grep -oE '[0-9]+' | head -1); sleep $(( ${w:-15} + 3 ))
  done
  echo "FAILED $1"
}
# three lanes in parallel, to be quick without crowding the public service
(
for p in P22 P25 P40 P26 P3373; do get "link_$p" "SELECT ?s ?o WHERE { ?s wdt:$p ?o . ?s wdt:P31 wd:Q5 }"; done
) &
(
get people   "SELECT ?s ?g WHERE { $SET ?s wdt:P31 wd:Q5 OPTIONAL { ?s wdt:P21 ?g } }"
get label_mul "SELECT ?s ?l WHERE { $SET ?s @mul@rdfs:label ?l }"
get sitelinks "SELECT ?s ?n WHERE { $SET ?s wikibase:sitelinks ?n . FILTER(?n > 0) }"
get birth2   "SELECT ?s ?t ?pr WHERE { $SET ?s p:P569 ?st . ?st a wikibase:BestRank . ?st psv:P569 ?v . ?v wikibase:timeValue ?t . ?v wikibase:timePrecision ?pr }"
get birthplace "SELECT ?s ?l WHERE { $SET ?s wdt:P19 ?p . ?p rdfs:label ?l . FILTER(LANG(?l)='en') }"
get enwiki   "SELECT ?s ?a WHERE { $SET ?a schema:about ?s . ?a schema:isPartOf <https://en.wikipedia.org/> }"
) &
(
get label_en "SELECT ?s ?l WHERE { $SET ?s @en@rdfs:label ?l }"
get desc_en  "SELECT ?s ?d WHERE { $SET ?s schema:description ?d . FILTER(LANG(?d)='en') }"
get image    "SELECT ?s ?i WHERE { $SET ?s wdt:P18 ?i }"
get death2   "SELECT ?s ?t ?pr WHERE { $SET ?s p:P570 ?st . ?st a wikibase:BestRank . ?st psv:P570 ?v . ?v wikibase:timeValue ?t . ?v wikibase:timePrecision ?pr }"
get deathplace "SELECT ?s ?l WHERE { $SET ?s wdt:P20 ?p . ?p rdfs:label ?l . FILTER(LANG(?l)='en') }"
get label_any "SELECT ?s (SAMPLE(?l) AS ?n) WHERE { $SET ?s rdfs:label ?l . MINUS { ?s @en@rdfs:label ?e } } GROUP BY ?s"
) &
wait
# descriptions again for people with an article anywhere, because the full list is long enough to be cut off
get desc_known "SELECT ?s ?d WHERE { $SET ?s wikibase:sitelinks ?n . FILTER(?n > 0) ?s @en@schema:description ?d }"
get link_P26_tail "SELECT ?s ?o WHERE { ?s wdt:P26 ?o . ?s wdt:P31 wd:Q5 FILTER(STR(?s) > 'http://www.wikidata.org/entity/Q96') }"
# dates given in the Julian calendar arrive converted to Gregorian; these lists let us show them as history books do
get birth_julian "SELECT ?s ?t WHERE { $SET ?s p:P569 ?st . ?st a wikibase:BestRank . ?st psv:P569 ?v . ?v wikibase:timeCalendarModel wd:Q1985786 . ?v wikibase:timePrecision 11 . ?v wikibase:timeValue ?t }"
get death_julian "SELECT ?s ?t WHERE { $SET ?s p:P570 ?st . ?st a wikibase:BestRank . ?st psv:P570 ?v . ?v wikibase:timeCalendarModel wd:Q1985786 . ?v wikibase:timePrecision 11 . ?v wikibase:timeValue ?t }"
get birthplace_mul "SELECT ?s ?l WHERE { $SET ?s wdt:P19 ?p . ?p @mul@rdfs:label ?l . MINUS { ?p @en@rdfs:label ?e } }"
echo ALLDONE
