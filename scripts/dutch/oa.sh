cd ~/ht/data
zcat oa_small.gz | LC_ALL=C awk '
/PersonReconstruction> \.$/{np++}
/schema.org\/birthDate/{b++} /schema.org\/deathDate/{d++} /wasDerivedFrom/{w++}
/schema.org\/children/{gsub(/[<>]/,"");sub(/reconstruction_/,"",$1);sub(/reconstruction_/,"",$3);print $1,$3 > "oa_child.txt";c++}
/schema.org\/spouse/{gsub(/[<>]/,"");sub(/reconstruction_/,"",$1);sub(/reconstruction_/,"",$3);print $1,$3 > "oa_sp.txt";s++}
/schema.org\/parent/{pp++}
END{print "persons",np,"birth",b,"death",d,"derived",w,"children",c,"spouse",s,"parent",pp > "oa_counts.txt"}'
echo ok > oa_parse.done
