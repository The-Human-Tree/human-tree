"""Third step: tidies names, places and occupations, and writes new-people.csv and new-links.csv."""
import csv,re,collections
R='data/raw/suriname/'
P=list(csv.DictReader(open(R+'people.csv')));L=list(csv.DictReader(open(R+'links.csv')))
def name(x):
    x=re.sub(r'^\s*[xX*]\)\s*','',x); x=re.sub(r'[#§?=]|&$',' ',x).replace('*','').replace(']','').replace('[','')
    x=re.sub(r'\s*/\s*',' ',x) if x.count('/') else x
    if x.count('(')!=x.count(')'): x=x.replace('(',' ').replace(')',' ')
    return re.sub(r'\s+',' ',x).strip(' ,;:.-/')
PL={'Paramaribo':'Paramaribo, Suriname','Coronie':'Coronie, Suriname','Nickerie':'Nickerie, Suriname','Afrika':'Africa','Nederland':'Netherlands','Suriname':'Suriname'}
NONE={'zonder','geen','zonder beroep','geene','zonder bedrijf','zonder  beroep','n.v.t.','onbekend','-','niet vermeld'}
E=lambda e:'sr-'+e
# The registers describe some work with words for race. The kind of work is kept, in neutral Dutch.
W=[(r've[il]dn?eger|veldneger|veldcreool','veldarbeider'),(r've[il]dmeid','veldarbeidster'),(r'dres(neger|mulat)|ziekendresser','ziekenverzorger'),(r'ponteneger','pontvoerder'),(r'wachtneger','wachter'),(r'timmerneger','timmerman'),(r'mulatinhuismeid','huismeid'),(r'huiscreool','huisbediende'),(r'werk(end)?creool','arbeider'),(r'^.*(neger|creool|mulat|karboeger).*$','')]
def work(o):
    o='' if o.strip().lower() in NONE else o.strip()
    for a,b in W: o=re.sub(a,b,o,flags=re.I)
    return o[:1].upper()+o[1:]
def place(b):
    b=PL.get(b,b)
    if b.lower() in('aldaar','alhier','onbekend','idem','als boven'): return ''
    m=re.match(r'(plantage|district) (.+)$',b,re.I)
    if m and ',' not in b and '(' not in b: return (f'{m[2]} plantation' if m[1].lower()=='plantage' else m[2])+', Suriname'
    return re.sub(r'^eiland ','',b)
bad=set();out={}
for p in P:
    n=name(p['name'])
    if len(re.sub(r'[^A-Za-zÀ-ÿ]','',n))<2: bad.add(p['ext']); continue
    p['name']=n; p['bp']=place(p['bp']); p['occ']=work(p['occ'])
    p['dp']='Suriname' if p['dd'] and 'Death certificate' in p['cite'] else ''
    out[p['ext']]=p
K=[l for l in L if l['a'] not in bad and l['b'] not in bad]; use={x for l in K for x in(l['a'],l['b'])}
print('unnamed',len(bad),'left alone',len(out)-len(use&set(out)))
w=csv.DictWriter(open(R+'new-people.csv','w'),['ext','name','sex','bd','dd','bp','dp','occ','descr','cite','records']);w.writeheader()
for e in use: q=out[e]; q['ext']=E(e); w.writerow(q)
w=csv.DictWriter(open(R+'new-links.csv','w'),['type','a','b','status','cite']);w.writeheader()
for l in K: l['a'],l['b']=E(l['a']),E(l['b']); w.writerow(l)
