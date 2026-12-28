#!/bin/bash
# Downloads the Open Archives CSV dumps (CC BY 4.0) of civil registration and church records. Resumable.
mkdir -p oa/csv && cd oa || exit 1
get(){ f=csv/${1##*/}; for t in 1 2 3 4 5 6; do have=$(stat -f %z "$f" 2>/dev/null || echo 0); [ "$have" = "$2" ] && { echo "ok $f"; return; }; [ "$have" -gt "$2" ] && rm "$f"; curl -s -m 1800 -C - -o "$f" "$1"; done; echo "INCOMPLETE $f"; }
export -f get
grep -E '\.(bsh|bso|bsg|dtb_d|dtb_t)\.' files.txt | sort -k2 -n | xargs -P 5 -L 1 bash -c 'get "$0" "$1"'
date -u +%FT%TZ > fetched_at; echo DONE
