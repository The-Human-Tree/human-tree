#!/bin/bash
# Downloads the Open Archives person reconstructions (CC BY-SA 4.0) in resumable parts,
# a few at a time because each connection to the archive is slow.
cd "$(dirname "$0")/../data/raw" || exit 1; mkdir -p oa
U=https://www.openarchieven.nl/exports/pico/oa_personreconstructions.nt.gz
SIZE=$(curl -sI -A "HumanTreeSeed/0.1" $U | tr -d '\r' | awk 'tolower($1)=="content-length:"{print $2}')
PART=33554432; export U SIZE PART
size(){ [ -f "$1" ] && wc -c < "$1" | tr -d " " || echo 0; } # stat differs between Mac and Linux
part(){ i=$1; f=$(printf "oa/part_%03d" $i); s=$((i*PART)); e=$((s+PART-1)); [ $e -ge $SIZE ] && e=$((SIZE-1)); want=$((e-s+1))
  for t in $(seq 1 30); do have=$(size $f); [ "$have" -ge "$want" ] && return 0
    curl -s -m 900 -A "HumanTreeSeed/0.1" -r $((s+have))-$e $U >> $f; done; echo "part $i incomplete"; }
export -f part size
seq 0 $(( (SIZE-1)/PART )) | xargs -P 6 -I{} bash -c 'part {}'
cat oa/part_* > oa_recon.nt.gz && [ "$(size oa_recon.nt.gz)" = "$SIZE" ] && echo COMPLETE
