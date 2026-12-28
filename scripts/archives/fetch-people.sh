#!/bin/bash
mkdir -p recon && cd recon || exit 1
U=https://www.openarchieven.nl/exports/pico/oa_personreconstructions.nt.gz
curl -sI $U | tr -d '\r' > headers.txt; SIZE=$(awk 'tolower($1)=="content-length:"{print $2}' headers.txt); PART=33554432; export U SIZE PART
part(){ f=$(printf "part_%03d" $1); s=$(($1*PART)); e=$((s+PART-1)); [ $e -ge $SIZE ] && e=$((SIZE-1)); want=$((e-s+1)); for t in $(seq 1 30); do have=$(stat -f %z $f 2>/dev/null || echo 0); [ "$have" -ge "$want" ] && return; curl -s -m 900 -r $((s+have))-$e $U >> $f; done; echo "incomplete $1"; }
export -f part; seq 0 $(((SIZE-1)/PART)) | xargs -P 5 -I{} bash -c 'part {}'
cat part_* > recon.nt.gz; [ "$(stat -f %z recon.nt.gz)" = "$SIZE" ] && rm part_* && gzip -t recon.nt.gz && echo COMPLETE
