"""Reads the death and marriage registers: deaths.pkl and marriages.pkl"""
import duckdb,pickle,sys,collections,re,datetime
sys.path.insert(0,'.')
from clean import *
R="read_csv('csv/%s',delim=';',header=true,all_varchar=true,nullstr='NULL',quote='\"',escape='\"',strict_mode=false,union_by_name=true)"
c=duckdb.connect()
def rows(pat):
    cur=c.execute('select * from '+R%pat); cols=[d[0] for d in cur.description]
    while True:
        x=cur.fetchmany(50000)
        if not x: return
        for r in x: yield dict(zip(cols,r))
def num(s):
    m=re.search(r'\d+',s or ''); return int(m[0]) if m else 0
def yob(s,y): 
    s=(s or '').strip(); d=date(s)
    if d: return d.year,d
    m=re.match(r'^(1[6-9]\d\d)',s)
    if m: return int(m[1]),None
    m=re.match(r'^(\d\d)(?!\d)',s); return (y-int(m[1]),None) if m and int(m[1])>=14 else (None,None)
pl=lambda r,k:name(r.get(k+'_mod') or r.get(k))
plk=lambda p:fold(re.sub(r'(?i)\bn(o|r|:o)?\b.*|\d.*','',p)).strip() if p else None
D=[];st=collections.Counter()
for r in rows('Doda*.csv'):
    y=year(r['Datum']); st['all']+=1
    if not y or y>1952: st['no year']+=1; continue
    d=date(r['Datum']); a=[num(r['Ar']),num(r['Manad']),num(r['Vecka']),num(r['Dag'])]
    has=any((r[k] or '').strip() not in ('','0') for k in('Ar','Manad','Vecka','Dag'))
    b=None;prec=None   # estimated birth date and how far off it may be, in days
    if has and a[0]<=105:
        yy,mm=divmod((d or datetime.date(y,7,1)).month-1-a[1]%12,12); base=d or datetime.date(y,7,1)
        try: b=datetime.date(base.year-a[0]-a[1]//12+yy,mm+1,min(base.day,28))-datetime.timedelta(days=a[2]*7+a[3])
        except ValueError: b=None
        prec=400 if not(a[1] or a[2] or a[3]) else 35 if not (a[2] or a[3]) else 12
    al=(r.get('Alder') or '')
    if not has and re.search(r'tim|strax|nyfödd|minut',al,re.I) and d: b,prec=d,5
    rel=(r['Anhorig_relation'] or '').lower().replace('avliden ','')
    D.append(dict(id=r['PostID'],par=fix(r['Forsamling']),lan=r['Lan'],y=y,d=d,kind=r['Datum_avser'],raw=r['Datum'],gn=nice(r['Fornamn']),gk=gnkey(r['Fornamn_mod'],r['Fornamn']),sn=nice(r['Efternamn']),sk=snkey(r['Efternamn_mod'],r['Efternamn']),
      sex={'M':'M','K':'F'}.get(r['Kon'],'U'),civ=r['Civilstand'],b=b,prec=prec,occ=fix(r['Yrke_mod'] or r['Yrke']),pl=pl(r,'Hemort'),plk=plk(pl(r,'Hemort')),
      rel=rel,rg=nice(r['Anhorig_fornamn']),rgk=gnkey(r['Anhorig_fornamn_mod'],r['Anhorig_fornamn']),rs=nice(r['Anhorig_efternamn']),rsk=snkey(r['Anhorig_efternamn_mod'],r['Anhorig_efternamn']),
      note=fix(' '.join(filter(None,(r['Anm'],r['Anm1'])))),src=(r['Referenskod'],r['Volym'],r['Sida'],r['BildID'])))
    st['named']+=D[-1]['gn'] is not None; st['surname']+=bool(D[-1]['sk']); st['age']+=b is not None; st['age precise']+=prec is not None and prec<100; st['rel '+rel]+=1
pickle.dump(D,open('deaths.pkl','wb'),4); print(st.most_common(24))
W=[];st=collections.Counter()
for r in rows('*vigsel.csv'):
    y=year(r['Datum']) or year(r['Lysningsdatum']); st['all']+=1
    if not y or y>1930: st['no year']+=1; continue
    o=dict(id=r['Postid'],par=fix(r['Forsamling']),lan=r['Lan'],y=y,d=date(r['Datum']),raw=r['Datum'],kind=r['Datum_avser'],src=(r['Referenskod'],r['Volym'],r['Sida'],r['BildID']),note=fix(' '.join(filter(None,(r['Anm'],r['Anm1'])))))
    for k,p,al in(('m','Brudgum','Brudgum_alder'),('f','Brud','Brud_Alder')):
        by,bd=yob(r[al],y)
        o[k]=dict(g=nice(r[p+'_fornamn']),gk=gnkey(r[p+'_fornamn_mod'],r[p+'_fornamn']),s=nice(r[p+'_efternamn']),sk=snkey(r[p+'_efternamn_mod'],r[p+'_efternamn']),by=by if by and 14<=y-by<=95 else None,bd=bd if bd and 14<=y-by<=95 else None,civ=r[p+'_civilstand'],occ=fix(r[p+'_yrke_mod'] or r[p+'_yrke']),pl=pl(r,p+'_hemort'),plk=plk(pl(r,p+'_hemort')))
    st['full']+=bool(o['m']['gk'] and o['m']['sk'] and o['f']['gk'] and o['f']['sk']); st['age m']+=o['m']['by'] is not None; st['exact m']+=o['m']['bd'] is not None; st['age f']+=o['f']['by'] is not None; st['exact f']+=o['f']['bd'] is not None
    st['kind '+str(o['kind'])]+=1; W.append(o)
pickle.dump(W,open('marriages.pkl','wb'),4); print(st)
