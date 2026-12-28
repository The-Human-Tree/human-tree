"""First step: finds the mother of each person in the slave registers, twice, from two sources that were written separately."""
import duckdb, re, unicodedata
fold = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c)).lower()
R = 'data/raw/suriname'; c = duckdb.connect(f'{R}/work.duckdb')
def plain(x): return re.sub(r'[^a-z]', '', fold(x or '').replace('ij', 'y').replace('ph', 'f').replace('th', 't').replace('c', 'k'))
def loose(x): return re.sub(r'(.)\1+', r'\1', re.sub(r'[^a-z]', '', re.sub(r'\(.*?\)', '', fold(x or '')).replace('ij', 'y').replace('ph', 'f').replace('th', 't').replace('c', 'k').replace('z', 's')))
def child_of(x):
    m = re.match(r'\s*(kind|zoon|dochter)\s+van\s+(?!wijlen)([^,;]+?)(?:\s+en\s+.*|[,;].*)?$', x or '', re.I); return m[2] if m else None
for n, f in (('plain', plain), ('loose', loose), ('child_of', child_of)): c.create_function(n, f, ['VARCHAR'], 'VARCHAR', null_handling='special')
c.execute(f"create or replace table s as select * from read_csv('{R}/slave_registers.tab',delim='\t',header=true,all_varchar=true,quote='\"')")
c.execute("create or replace table p as select Id_person::int id,max(Sex) sex,max(try_cast(Year_birth as int)) yb from s group by 1")
c.execute("create or replace table e as select Id_person::int id,plain(Name_enslaved) n,plain(Name_mother) mo,coalesce(nullif(plain(Plantation),''),plain(Name_owner)) own,try_cast(StartEntryYear as int) sy,coalesce(try_cast(EndEntryYear as int),1863) ey from s")
# the register names the mother: a woman of that name, on the same plantation at the same time, of a possible age
c.execute("""create or replace table mc as select distinct k.id kid,w.id mum from e k join p kp on kp.id=k.id join e w on w.n=k.mo and w.own=k.own and w.id<>k.id and w.sy<=k.ey and w.ey>=k.sy join p wp on wp.id=w.id
  where length(k.mo)>1 and wp.sex='female' and (kp.yb is null or wp.yb is null or kp.yb-wp.yb between 13 and 50)""")
# the emancipation register of 1863 names her in full: "Kind van ..."
c.execute("create or replace table em as select Id_person::int id,loose(coalesce(First_name,'')||coalesce(Family_name,'')) whole,loose(child_of(Family_relations)) mum,try_cast(Year_birth as int) yb from s where Serieregister='1863' and Family_name is not null")
c.execute("""create or replace table em_mum as select k.id kid,min(m.id) mum,count(distinct m.id) n from em k join em m on m.whole=k.mum and m.id<>k.id join p on p.id=m.id
  where length(k.mum)>5 and p.sex is distinct from 'male' and (k.yb-m.yb between 12 and 52 or k.yb is null or m.yb is null) group by 1""")
print('named in the register, one woman fits:', c.execute("select count(*) from (select kid from mc group by 1 having count(*)=1)").fetchone()[0])
print('named in the emancipation register, one woman fits:', c.execute("select count(*) from em_mum where n=1").fetchone()[0])
print('named in both, and share that agree:', c.execute("select count(*),round(avg((r.mum=e.mum)::int),4) from (select kid,min(mum) mum from mc group by 1 having count(*)=1) r join em_mum e using(kid) where e.n=1").fetchone())
