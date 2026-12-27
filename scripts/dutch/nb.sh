cd ~/ht/data
curl -s https://www.openarchieven.nl/exports/pico/oa_personreconstructions.nt.gz | zcat | LC_ALL=C awk '/schema.org\/(name|birthDate|birthPlace|deathDate)>/{i=substr($1,length($1)-36,36); k=$2; sub(/.*\//,"",k); sub(/>/,"",k); v=$0; sub(/^[^ ]+ [^ ]+ /,"",v); print i "\t" k "\t" v}' > oa_nb.tsv; echo ok > oa_nb.done
