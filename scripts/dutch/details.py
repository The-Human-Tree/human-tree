"""Occupations, places of death and sex of the people from Open Archives, from the source's own file of facts (one per line: number, field, value).
Fills empty fields only, except for sex: it was first inferred from the given name, and what the source records comes before that.
  python details.py facts.tsv.zst postgres://… folder      writes details.tsv: number, occupation, place of death, sex. Needs duckdb and psql."""
import subprocess, sys
import duckdb
FACTS, DB, OUT = sys.argv[1:4]
def copy(sql, name): subprocess.run(['psql', '-q', '-v', 'ON_ERROR_STOP=1', DB, '-c', f"\\copy ({sql}) to '{OUT}/{name}.csv' csv header"], check=True)
copy("select id,ext_id,sex,death_date,death_place,occupation,description from person where source='openarchives' and merged_into is null", 'now')
# the other parent of each child, so that nobody becomes the second father
copy("select distinct x.a,y.a b from link x join link y on y.b=x.b and y.type='P' and y.a>x.a and y.status<>'disputed' join person p on p.id=x.a join person r on r.id=y.a where x.type='P' and x.status<>'disputed' and (p.source='openarchives' or r.source='openarchives')", 'partners')
c = duckdb.connect(f'{OUT}/details.duckdb'); c.execute("set preserve_insertion_order=false")
c.execute(f"create or replace table f as select column0 k,column1 p,trim(regexp_replace(column2,'\\s+',' ','g')) v from read_csv('{FACTS}',delim='\t',header=false,quote='',columns={{'column0':'VARCHAR','column1':'VARCHAR','column2':'VARCHAR'}}) where column1 in ('gender','hasOccupation','deathPlace')")
c.execute(f"create or replace table o as select * from read_csv('{OUT}/now.csv',types={{'sex':'VARCHAR','death_date':'VARCHAR','description':'VARCHAR','occupation':'VARCHAR','death_place':'VARCHAR'}})")
c.execute(f"create or replace table partners as select * from read_csv('{OUT}/partners.csv')")
NOTHING = r"[^a-z]*|.*\b(zonder|geen|z\.?) ?(eenig |enig |bijzonder |vast )?(b|beroep|bedrijf|ber|profession)\b.*|zonder|geen|nihil|z\.? ?b\.?|niet.*|.*niet (vermeld|bekend|opgegeven|ingevuld).*|onbekend.*|sans( prof.*)?|onleesbaar.*|.*\?.*|overleden|wijlen|n\.?v\.?t\.?|.*[<>\\^].*"
c.execute(f"create or replace table occ as with x as (select k,lower(v) v,count(*) n from f where p='hasOccupation' and length(v) between 3 and 60 and not regexp_full_match(lower(v),'{NOTHING}') group by 1,2) select k,array_to_string(list(v order by n desc,length(v) desc,v)[:3],', ') v from x group by 1")
NOWHERE = r"[^a-z]*|(al)?hier|onbekend.*|niet vermeld|onleesbaar.*|onb\.?|als boven|idem|elders|alhier.*|buiten.*gemeente|.*[<>\\^?].*"
c.execute(f"create or replace table dp as with y as (select k,case when split_part(v,' / ',1)=split_part(v,' / ',2) then split_part(v,' / ',1) else v end v from f where p='deathPlace'), x as (select k,lower(v) w,any_value(v) v,count(*) n from y where not regexp_full_match(lower(v),'{NOWHERE}') and length(v)<=80 group by 1,2) select k,arg_max(v,n) v from x group by 1 having count(*)=1 or max(n)>list(n order by n desc)[2]")
c.execute("create or replace table sx as select k,case when bool_or(v like '%Female%') then 'F' else 'M' end v from f where p='gender' group by 1 having bool_or(v like '%Female%')<>bool_or(v like '%/Male%')")
c.execute("""create or replace table d as select o.id,case when o.occupation is null then occ.v end occupation,case when o.death_place is null and o.death_date is not null then dp.v end death_place,case when sx.v<>o.sex then sx.v end sex,o.sex was
 from o left join occ on occ.k=o.ext_id left join dp on dp.k=o.ext_id left join sx on sx.k=o.ext_id""")
psex = subprocess.run(['psql', '-q', DB, '-c', f"\\copy (select id,sex from person where source<>'openarchives' and id in (select a from link where type='P')) to '{OUT}/others.csv' csv"], check=True)
c.execute(f"create or replace temp table s as select id,coalesce(sex,was) s from d union all select column0,column1 from read_csv('{OUT}/others.csv',header=false,types={{'column1':'VARCHAR'}})")
c.execute("update d set sex=null where sex is not null and id in (select x.id from (select a id,b o from partners union all select b,a from partners) x join s me on me.id=x.id join s other on other.id=x.o where me.s=other.s)")
c.execute("delete from d where occupation is null and death_place is null and sex is null")
print(c.sql("select count(*) people,count(occupation) occupations,count(death_place) places,count(sex) sexes,count(*) filter(where sex is not null and was<>'U') corrected from d").df().to_string())
print(c.sql("select occupation,count(*) n from d group by 1 order by 2 desc limit 30").df().to_string()); print(c.sql("select occupation from d where occupation is not null using sample 25").fetchall())
c.sql("select id,occupation,death_place,sex from d order by id").write_csv(f'{OUT}/details.tsv', sep='\t', header=False)
