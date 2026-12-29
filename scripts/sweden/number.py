"""Gives the new people and links their numbers, finds the families they join, and writes the files that scripts/records/join.ts loads.
  python -I number.py <folder of people.csv, links.csv, match.pkl, here.tsv, herelinks.tsv> <angle.bin> <first person> <first link> <first family> <out>"""
import csv,sys,pickle,re,os,collections
import numpy as np
D,ANG,p0,l0,c0,OUT=sys.argv[1:7]; p0,l0,c0=int(p0),int(l0),int(c0); os.makedirs(OUT,exist_ok=True); csv.field_size_limit(10**9)
P={int(r['n']):r for r in csv.DictReader(open(f'{D}/people.csv',encoding='utf8'))}; M=pickle.load(open(f'{D}/match.pkl','rb'))
T={}
for r in csv.reader(open(f'{D}/here.tsv',encoding='utf8'),delimiter='\t',quoting=csv.QUOTE_NONE): T[int(r[0])]=dict(zip('id name sex bd by dd dy bp dp src comp hid'.split(),[None if x=='\\N' else x for x in r]))
had=set(); up=collections.defaultdict(set)
for t,a,b in csv.reader(open(f'{D}/herelinks.tsv'),delimiter='\t'):
    a,b=int(a),int(b); had.add((t,a,b)); 
    if t=='S': had.add((t,b,a))
    elif t=='P': up[b].add(a)
def tidy(s):
    s=re.sub('\u00c3([\u0080-\u00bf])',lambda m:chr(0xC0+ord(m[1])-0x80),s); s=re.sub(r'\b(Von|Af|Zu|Van)\b(?=\s)',lambda m:m[1].lower(),s); return re.sub(r'\s+',' ',s).strip()
NONE=re.compile(r"(?i)(^|\W)(dödf\w*|df|odöpt\w*|oläsl\w*|namnl\w*|onämn\w*|ej namn\w*)(\W|$)|^(utan namn|(uä |ett |en |två )?(goss\w*|flick\w*|barn|son|söner|dotter|döttrar)|s|d|n\W*n|\W*)$")
unnamed=set()
for n_,p in P.items():
    p['name']=tidy(p['name'].replace('\u00c2','').replace('(',' ').replace(')',' ')); p['occ']=tidy(p['occ'])
    if p['ext'][0]=='b' and p['k']=='1': p['name']=re.sub(r'( [SDH]\.?)+$','',p['name'])
    if NONE.search(p['name']): unnamed.add(n_)
R=lambda n:('t',M[n]) if n in M else ('n',n)
L={}; left=collections.Counter(); par=collections.defaultdict(list)
rows=list(csv.DictReader(open(f'{D}/links.csv',encoding='utf8')))
wed=lambda a,b:next(iter({c for c in P[a]['cite'].split(' | ') if c.startswith('sew')}&{c for c in P[b]['cite'].split(' | ') if c.startswith('sew')}),'')
for r in rows:
    a,b,t=int(r['a']),int(r['b']),r['type']; x,y=R(a),R(b)
    if a in unnamed or b in unnamed: left['stillborn, or without a name']+=1; continue
    if x==y: left['one person']+=1; continue
    if x[0]==y[0]=='t':
        if (t,x[1],y[1]) in had: left['in the tree']+=1; continue
        if t=='P' and ('P',y[1],x[1]) in had: left['the other way round']+=1; continue
    if t=='P' and y[0]=='t':
        now=up[y[1]]
        if len(now)>=2 or any(T.get(q,{}).get('sex')==P[a]['sex'] for q in now if not(x[0]=='t' and q==x[1])): left['has another parent already']+=1; continue
    cite=r['cite'] or (wed(a,b) if t=='S' else '')
    if t=='P' and y[0]=='t': cite=P[b]['cite'].split(' | ')[0]
    if t=='S' and (('S',y,x) in L): continue
    L[t,x,y]=cite
    if t=='P': par[y].append(x)
assert max(map(len,par.values()))<=2
used={z for _,a,b in L for z in(a,b)}; kin=collections.defaultdict(list)
for t,a,b in L:
    k=30 if t=='P' else 0; kin[a].append((b,-k)); kin[b].append((a,k))
yr=lambda v:int(v) if v and re.match(r'^-?\d+$',str(v)) else None
est={}
for z in used:
    if z[0]=='t': h=T[z[1]]; v=yr(h['by']) or (yr(h['dy'])-60 if yr(h['dy']) else None)
    else: p=P[z[1]]; v=yr(p['by']) or yr(p['est'])
    if v: est[z]=v
W={o['id']:o['y'] for o in pickle.load(open(f'{D}/marriages.pkl','rb'))}   # a couple without ages counts as 27 at the wedding
for z in used:
    if z not in est and z[0]=='n' and P[z[1]]['ext'][0] in 'gw' and W.get(P[z[1]]['ext'][1:]): est[z]=W[P[z[1]]['ext'][1:]]-27
Y={p['ext'][1:]:int(p['by']) for p in P.values() if p['ext'][0]=='b' and p['by']}   # a parent known only from a child who had no name counts as 30 at that birth
for z in used:
    if z not in est and z[0]=='n' and P[z[1]]['ext'][0] in 'fm' and Y.get(P[z[1]]['ext'][1:]): est[z]=Y[P[z[1]]['ext'][1:]]-30
front=list(est)
while front:
    new={}
    for x in {y for f in front for y,_ in kin[f] if y not in est}:
        v=[est[y]+k for y,k in kin[x] if y in est]; new[x]=round(sum(v)/len(v))
    est.update(new); front=list(new)
print('without a year',sum(z not in est for z in used),'latest',max(est[z] for z in used if z[0]=='n' and z in est),[P[z[1]]['ext']+' '+P[z[1]]['cite'] for z in used if z not in est][:4])
root={}
def top(x):
    root.setdefault(x,x)
    while root[x]!=x: root[x]=root[root[x]]; x=root[x]
    return x
node=lambda z:('c',int(T[z[1]]['comp'])) if z[0]=='t' else z
for t,a,b in L:
    x,y=top(node(a)),top(node(b))
    if x!=y: x,y=sorted((x,y)); root[y]=x        # an old family keeps its number, the lowest wins
size=collections.Counter(top(z) for z in used if z[0]=='n')
news=sorted((z for z in used if z[0]=='n'),key=lambda z:(-size[top(z)],top(z),z)); N={z:p0+i for i,z in enumerate(news)}; n=lambda z:N[z] if z[0]=='n' else z[1]
fam={}; comp={}
for z in news:
    r=top(z); comp[z]=r[1] if r[0]=='c' else fam.setdefault(r,c0+len(fam))
merged={k[1]:top(k)[1] for k in list(root) if k[0]=='c' and top(k)!=k}
esc=lambda v:'\\N' if v in(None,'') else str(v).replace('\\','\\\\').replace('\t',' ').replace('\n',' ').replace('\r',' ')
with open(f'{OUT}/person.tsv','w',encoding='utf8') as f:
    for z in news:
        p=P[z[1]]; kids_=[]
        about=None
        if len(p['name'].split())==1 or p['ext'][0]=='b' and p['k']=='1':
            q=sorted(par.get(z,[]),key=lambda x:(P[x[1]]['sex'] if x[0]=='n' else T[x[1]]['sex'])!='M'); q=[P[x[1]]['name'] if x[0]=='n' else T[x[1]]['name'] for x in q]
            if q: about={'M':'Son','F':'Daughter'}.get(p['sex'],'Child')+' of '+' and '.join(q)
        f.write('\t'.join(map(esc,[N[z],'sweden',p['ext'],p['name'],p['sex'] or 'U',p['by'],p['bd'],p['dy'],p['dd'],p['bp'],p['dp'],p['occ'],about,0,min(int(p['records']),999),est.get(z),'f','f',comp[z],p['cite']]))+'\n')
with open(f'{OUT}/link.tsv','w',encoding='utf8') as f:
    for k,((t,a,b),c) in enumerate(L.items()): f.write('\t'.join(map(esc,[l0+k,t,n(a),n(b),'sweden','probable',c]))+'\n')
for t in('person','link'): open(f'{OUT}/{t}.head','w').write(open(f'{OUT}/{t}.tsv',encoding='utf8').readline())
fill=0
with open(f'{OUT}/matched.tsv','w',encoding='utf8') as f:   # what the registers add to people who were here before
    for a,i in M.items():
        p,h=P[a],T[i]; c=[i]+[None]*7+[p['cite'],None]
        if not h['by'] and not h['bd'] and p['by']: c[1],c[2]=p['bd'],p['by']
        if not h['bp'] and p['bp']: c[3]=p['bp']
        if not h['dy'] and not h['dd'] and p['dy']: c[4],c[5],c[6]=p['dd'],p['dy'],p['dp']
        fill+=any(c[1:8]); f.write('\t'.join(map(esc,c))+'\n')
open(f'{OUT}/moved.csv','w').write(''.join(f'{k},{v}\n' for k,v in merged.items())); open(f'{OUT}/families_joined','w').write(str(len(merged)-len(fam)))
sizes=size.most_common(6); main=sum(1 for z in news if comp[z]==1)
print('new people',len(news),'links',len(L),collections.Counter(k[0] for k in L),'left out',dict(left)); print('old families joined',len(merged),merged if len(merged)<12 else '','new families',len(fam),'in the largest family of the tree',main,'biggest',[s for _,s in sizes],'gaps filled for',fill)
A=np.fromfile(ANG,np.float32); top_=p0+len(news); A=np.concatenate([A,np.full(max(0,top_-len(A)),-1,np.float32)]); np.save(f'{OUT}/angle.npy',A)
pickle.dump((N,comp,list(L),merged),open(f'{OUT}/state.pkl','wb'))
