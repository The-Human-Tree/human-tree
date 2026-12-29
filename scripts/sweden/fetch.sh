#!/bin/sh
# Downloads the birth, marriage and death registers that the Swedish National Archives publish under CC0. About 250 MB.
# The pages that describe them: https://sok.riksarkivet.se/data-api/nedladdningsbara-datamangder/fodelse-vigsel-och-dodbocker
# The addresses of the files are on those pages. Save Fodelse_csv.zip, Vigsel_csv.zip and Doda_csv.zip in this folder, then run this to unpack them.
set -e
mkdir -p csv; for f in Fodelse Vigsel Doda; do test -f ${f}_csv.zip || { echo "Missing ${f}_csv.zip"; exit 1; }; unzip -o -q ${f}_csv.zip -d raw; done
# the files are in the Windows alphabet for western Europe
find raw -name '*.csv' | while read -r f; do iconv -f cp1252 -t utf-8 "$f" > "csv/$(basename "$f")"; done
