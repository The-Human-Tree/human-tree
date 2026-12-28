#!/bin/bash
# one pass over the reconstruction dump: which records each person came from, and their details
cd recon
gzip -dc recon.nt.gz | LC_ALL=C perl -ne '
BEGIN{open S,"|zstd -q -3 -f -o seen.tsv.zst";open F,"|zstd -q -3 -f -o facts.tsv.zst"}
next unless m{^<https://www.openarchieven.nl/id/reconstruction_([^>]{36})> <([^>]+)> (.*) \.$}; my($u,$k,$v)=($1,$2,$3); $k=~s{.*[/#]}{};
if($k eq "wasDerivedFrom"){ if($v=~m{/id/record_([a-z0-9]+)_\{?([0-9a-fA-F]{8}-[0-9a-fA-F-]{27})\}?_?([^>]*)>}){print S "$u\t$1\t".lc($2)."\t$3\n"}elsif($v=~m{/id/record_([a-z0-9]+)_\{?([^_>]+?)\}?_([^>]+)>}){print S "$u\t$1\t".lc($2)."\t$3\n"}else{$odd++;print STDERR "$v\n" if $odd<8} }
elsif($k eq "gender"||$k eq "familyName"||$k eq "givenName"||$k eq "birthDate"||$k eq "birthPlace"||$k eq "deathDate"||$k eq "deathPlace"||$k eq "hasOccupation"){$v=~s/\@\w+$//;$v=~s/^"|"$//g;$v=~s/\t/ /g;print F "$u\t$k\t$v\n"}
END{print STDERR "odd ",$odd+0,"\n"}'
echo SCANNED
