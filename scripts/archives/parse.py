"""Turns Open Archives CSV dumps into one table of people as named in each record.  parse.py ARCHIVE...
One row per record: the event, the main person(s), their parents and partner. Written to rec/<archive>.<type>.parquet"""
import csv,gzip,sys,os,re,glob,unicodedata,datetime
import duckdb
csv.field_size_limit(10**9)
def fold(s): return ''.join(c for c in unicodedata.normalize('NFD',s) if not unicodedata.combining(c)).lower()
JUNK=re.compile(r'^(n\.?\s?n\.?|onbekend|niet vermeld|nn|\?+|\.+|-+|zonder naam|geen|levenloos.*|doodgeboren.*|kind|\[.*\]|n\.?v\.?t\.?|onb\.?|naamloos|zoon|dochter|onecht)$',re.I)
def clean(s):
    s=re.sub(r'\s+',' ',s.replace('_',' ')).strip(' ,;')
    return '' if JUNK.match(s) or not re.search(r'[^\W\d_]{2}',s) else s
def snorm(s):
    s=fold(s); s=re.sub(r"[^a-z ]",'',s); s=re.sub(r'\b(van|de|den|der|het|t|ten|ter|te|la|le|du|des|d|von|in|op|vande|vander|vanden)\b',' ',s).replace(' ','')
    s=s.replace('ij','y').replace('ei','y').replace('ey','y').replace('uy','ui').replace('ch','g').replace('ck','k').replace('ph','f').replace('th','t').replace('dt','t').replace('ae','a').replace('oo','o').replace('ee','e').replace('aa','a').replace('uu','u').replace('gh','g').replace('sch','s').replace('z','s').replace('v','f').replace('c','k').replace('q','k').replace('x','ks').replace('ou','au').replace('w','w').replace('ie','i').replace('y','i')
    s=re.sub(r'(.)\1+',r'\1',s); s=re.sub(r'(sen|s|se)$','',s) if len(s)>5 else s; return re.sub(r'[td]$','t',s)
def gnorm(s):
    s=fold(s); t=re.findall(r'[a-z]+',s); 
    if not t: return ''
    s=t[0]; s=s.replace('ij','i').replace('y','i').replace('ph','f').replace('th','t').replace('ch','g').replace('ck','k').replace('c','k').replace('z','s').replace('ae','a').replace('ie','i').replace('q','k').replace('x','ks').replace('v','f').replace('j','i').replace('h','')
    s=re.sub(r'(.)\1+',r'\1',s); s=re.sub(r'(us|a|e|i|o|en|n|s|ie|um|is|je|ien)$','',s) if len(s)>3 else s; return s
def num(x):
    try: return int(x)
    except: return None
def when(y,m,d):
    y,m,d=num(y),num(m),num(d)
    if not y or not 1000<y<2030: return None
    try: return datetime.date(y,m,d).isoformat()
    except Exception: return str(y)
def age(s):
    """age in years, or None; '3 maanden' is 0"""
    s=s.lower().strip()
    m=re.search(r'(\d+)\s*(jaar|jr|j\b|jaren|ans)',s)
    if m: return int(m[1])
    if re.search(r'\d+\s*(maand|week|weken|dag|uur|uren|mnd|minu|mois|jours)',s) or 'levenloos' in s: return 0
    m=re.fullmatch(r'0*(\d{1,3})(?:[.,]\d+)?',s); return int(m[1]) if m else None
R={'bsg':('PR',),'dtb_d':('PR',),'bso':('PR',),'bsh':('GROOM','BRIDE'),'dtb_t':('GROOM','BRIDE')}
def person(r,p):
    g=lambda k:r.get(p+'_'+k,'')
    gn=clean(g('NAME_GN')); pa=clean(g('NAME_PATR')); pre=clean(g('NAME_SPRE')).strip(); su=clean(g('NAME_SURN'))
    if not gn and not su and g('NAME'): 
        t=clean(g('NAME')).split(' '); gn,su=t[0],' '.join(t[1:])
    if not su and pa: su,pa2=pa,''
    else: pa2=pa
    nm=' '.join(x for x in (gn,pa2,pre,su) if x)
    sx={'Man':'M','Vrouw':'F'}.get(g('GENDER'),'U')
    return nm,gn,su,sx,when(g('BIR_YEAR'),g('BIR_MONTH'),g('BIR_DAY')),clean(g('BIR_PLACE')),age(g('AGE')) if g('AGE') else None,clean(g('OCCUPATION'))
COLS=['arc','guid','t','side','edate','eplace','name','gn','sn','gk','sk','sex','bdate','bplace','age','occ','fname','fgk','fsk','fbdate','mname','mgk','msk','mbdate','sname','sgk','ssk','url']
def run(f,out):
    a,t=os.path.basename(f).split('.')[:2]; tmp=out+'.csv'; n=0
    with gzip.open(f,'rt',encoding='utf-8',errors='replace',newline='') as h,open(tmp,'w',newline='') as o:
        rd=csv.reader(h,delimiter='|',quoting=csv.QUOTE_NONE); H=next(rd); w=csv.writer(o); w.writerow(COLS)
        for x in rd:
            if len(x)!=len(H): continue
            r={k:v for k,v in zip(H,x) if v}; guid=r.get('SOURCE_RECORD_GUID','').strip('{}').lower()
            ed=when(r.get('EVENT_YEAR') or r.get('SOURCE_DATE_YEAR',''),r.get('EVENT_MONTH',''),r.get('EVENT_DAY',''))
            pl=clean(r.get('EVENT_PLACE','') or r.get('SOURCE_PLACE',''))
            sides=R[t]; ps={s:person(r,s) for s in sides}
            for s in sides:
                nm,gn,su,sx,bd,bp,ag,oc=ps[s]
                f_=person(r,s+'_FTHR'); m_=person(r,s+'_MTHR')
                if len(sides)==2: sp=ps[sides[1-sides.index(s)]]
                else: sp=person(r,'SPOUSE')
                if s=='GROOM': sx='M'
                if s=='BRIDE': sx='F'
                if not nm: continue
                w.writerow([a,guid,t,s,ed,pl,nm,gn,su,gnorm(gn),snorm(su),sx,bd,bp,ag,oc,f_[0],gnorm(f_[1]),snorm(f_[2]),f_[4],m_[0],gnorm(m_[1]),snorm(m_[2]),m_[4],sp[0],gnorm(sp[1]),snorm(sp[2]),'']); n+=1
    c=duckdb.connect(); c.execute(f"""copy (select * exclude(url,age), try_cast(age as smallint) age from read_csv('{tmp}',header=true,all_varchar=true,delim=',',quote='"',escape='"')) to '{out}.part' (format parquet, compression zstd)"""); os.remove(tmp); os.rename(out+'.part',out); print(out,n,flush=True)
if __name__=='__main__':
    os.makedirs('rec',exist_ok=True)
    from multiprocessing import Pool
    fs=[f for a in sys.argv[1:] for f in glob.glob(f'oa/csv/{a}.*.csv.gz')]; fs=[f for f in fs if os.path.basename(f).split('.')[1] in R]
    with Pool(6) as p: p.starmap(run,[(f,'rec/'+'.'.join(os.path.basename(f).split('.')[:2])+'.parquet') for f in sorted(fs,key=os.path.getsize,reverse=True)],chunksize=1)
