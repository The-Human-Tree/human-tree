"""Reads the birth registers into one clean list: births.pkl"""
import duckdb,pickle,sys,collections,re
sys.path.insert(0,'.')
from clean import *
c=duckdb.connect('se.db',read_only=True)
cur=c.execute("""select Postid,Forsamling,Lan,Datum,Datum_avser,Dopdatum,Fornamn,Fornamn_mod,Kon,Aktenskaplig_bord,Dodfodd,Fodelseort,
 Far_fornamn,Far_fornamn_mod,Far_efternamn,Far_efternamn_mod,Far_yrke,Far_yrke_mod,Far_ort,Far_ort_mod,
 Mor_fornamn,Mor_fornamn_mod,Mor_efternamn,Mor_efternamn_mod,Mor_fodelsear_alder,Mor_yrke_mod,Mor_ort,Mor_ort_mod,Referenskod,Volym,Sida,BildID,Far_fodelsear_alder from b""")
cols=[d[0] for d in cur.description]; out=[]; st=collections.Counter()
while True:
    rows=cur.fetchmany(100000)
    if not rows: break
    for r in rows:
        r=dict(zip(cols,r)); y=year(r['Datum']); st['all']+=1
        if not y or y>1914: st['no year']+=1; continue
        d=date(r['Datum'])
        a,ex=born(r['Mor_fodelsear_alder'],y); fa,fex=born(r['Far_fodelsear_alder'],y)
        gn=nice(r['Fornamn'])
        o=dict(id=r['Postid'],par=fix(r['Forsamling']),lan=r['Lan'],y=y,d=d,kind=r['Datum_avser'],raw=r['Datum'],gn=gn,gk=gnkey(r['Fornamn_mod'],r['Fornamn']),sex={'M':'M','K':'F'}.get(r['Kon'],'U'),
          ill=r['Aktenskaplig_bord'],dead=r['Dodfodd'],
          fg=nice(r['Far_fornamn']),fgk=gnkey(r['Far_fornamn_mod'],r['Far_fornamn']),fs=nice(r['Far_efternamn']),fsk=snkey(r['Far_efternamn_mod'],r['Far_efternamn']),focc=fix(r['Far_yrke_mod'] or r['Far_yrke']),
          mg=nice(r['Mor_fornamn']),mgk=gnkey(r['Mor_fornamn_mod'],r['Mor_fornamn']),ms=nice(r['Mor_efternamn']),msk=snkey(r['Mor_efternamn_mod'],r['Mor_efternamn']),
          mby=a,mbd=ex,fby=fa,fbd=fex,pl=name(r['Far_ort_mod'] or r['Far_ort'] or r['Mor_ort_mod'] or r['Mor_ort'] or r['Fodelseort']),
          src=(r['Referenskod'],r['Volym'],r['Sida'],r['BildID']))
        o['plk']=fold(re.sub(r'(?i)\bn(o|r|:o)?\b.*|\d.*','',o['pl'])).strip() if o['pl'] else None
        st['child named']+=gn is not None; st['both parents full']+=bool(o['fgk'] and o['fsk'] and o['mgk'] and o['msk']); st['mother age']+=a is not None; st['mother exact']+=ex is not None; st['exact date']+=d is not None; st['father exact']+=fex is not None
        out.append(o)
pickle.dump(out,open('births.pkl','wb'),4); print(st)
print(collections.Counter(o['par']+'/'+(o['lan'] or '') for o in out if o['par']).most_common(12),len({o['par'] for o in out}))
