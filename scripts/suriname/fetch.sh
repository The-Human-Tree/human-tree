#!/bin/sh
# Downloads the three Suriname datasets (CC BY-SA 4.0) to data/raw/suriname, about 150 MB, with their descriptions.
set -e; mkdir -p data/raw/suriname; cd data/raw/suriname
for p in 571329:slave_registers.tab 685110:paramaribo_births.csv 685123:suriname_deaths.csv; do
  curl -fL --retry 3 "https://dataverse.nl/api/access/datafile/${p%%:*}" -o "${p#*:}"; done
