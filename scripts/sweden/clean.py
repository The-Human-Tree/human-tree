"""Shared cleaning of the Swedish registers: broken letters, standard names, dates and ages."""
import re,unicodedata,datetime
_fix=re.compile(r'A([\u00a0-\u00bf])')
def fix(s):
    if s is None: return None
    s=s.replace('&#x0B;',' '); s=re.sub('\u00c3([\u0080-\u00bf])',lambda m:chr(0xC0+ord(m[1])-0x80),s); s=re.sub('\u00c2(?=[\u00a0-\u00bf])','',s); s=_fix.sub(lambda m:chr(0xC0+ord(m[1])-0x80),s)
    return re.sub(r'\s+',' ',s).strip(' "\'') or None
JUNK=re.compile(r'^(n\.?\s*n\.?|okänd( moder| fader| man| kvinna| mor| far)?|ej angiv.*|saknas|null|\?+|-+|x+|barn|odöpt.*|namnlös|oläsligt?|obekant|gossebarn|flickebarn|dödfö.*|nn.*|son|dotter)$',re.I)
def name(s):
    s=fix(s)
    if not s: return None
    s=re.sub(r'[\[(].*?[\])]|[?*"=]','',s); s=re.sub(r'\s+',' ',s).strip(' .,;-/')
    if not s or JUNK.match(s) or re.search(r'\d',s) or not re.search(r'[a-zåäöéü]',s,re.I): return None
    return s
DOTTER=re.compile(r'(?<=[a-zåäöéü])s(d|d-?r|dr|d:r|d:o|dt|dtr|dott|dot|doter|dottr|dotr|dtter|dåtter|datter|dåtr|d-tr|d-r|dtt|dr:|s?dotter)\.?(?=\s|$)',re.I)
def nice(s):
    """as people write it: abbreviations of dotter written out, capitals only at the start of a word"""
    s=name(s)
    if not s: return None
    if s.isupper(): s=s.title()
    s=DOTTER.sub('sdotter',s)
    s=re.sub(r'\b(Von|Af|Zu|Van)\b(?=\s)',lambda m:m[1].lower(),s)
    return s if re.match(r'(von|af|zu|van)\s',s) else s[0].upper()+s[1:]
def fold(s):
    s=s.lower().replace('ö','oe').replace('ä','ae').replace('å','aa')
    s=unicodedata.normalize('NFD',s); s=''.join(c for c in s if unicodedata.category(c)!='Mn')
    return re.sub(r'[^a-z ]','',s)
def snkey(mod,raw):
    """surname as a set of tokens; a patronymic loses its ending, so Nilsson and Nilsdotter are the same"""
    for src in (mod,raw):
        n=nice(src); out=set()
        for t in fold(n).split() if n else ():
            m=re.match(r'^(.{2,}?)s*(son|sen|dotter)$',t); t=m[1] if m else '='+t
            if len(t)>1: out.add(SPELL.get(t,t))
        if out: return frozenset(out)
    return frozenset()
def gnkey(mod,raw):
    for src in (mod,raw):
        n=name(src)
        if n: return ' '.join(SPELL.get(t,t) for t in fold(n).split())
SPELL={'pehr':'per','paer':'per','peter':'per','petter':'per','pett':'per','ol':'olof','ola':'olof','oluf':'olof','olov':'olof','erich':'erik','eric':'erik','ericks':'erik','er':'erik','carl':'karl','swen':'sven','nil':'nil','thoma':'toma','jan':'johan','john':'johan','joha':'johan','magnu':'maan','magnus':'maans','jacob':'jakob','isac':'isak','isaac':'isak'}
def date(s):
    m=re.match(r'^(\d{4})-(\d\d)-(\d\d)$',s or '')
    if not m: return None
    try: return datetime.date(*map(int,m.groups()))
    except ValueError: return None
def year(s):
    m=re.match(r'^(1[5-9]\d\d)',s or ''); return int(m[1]) if m else None
def born(s,y):
    """(year, exact date) of birth from an age or a date in the register"""
    if not s or not y: return None,None
    s=s.strip(); d=date(s)
    if d: return (d.year,d) if 12<=y-d.year<=100 else (None,None)
    m=re.match(r'^(1[6-9]\d\d)',s)
    if m: v=int(m[1]); return (v,None) if 12<=y-v<=100 else (None,None)
    m=re.match(r'^(\d\d)(?!\d)(\s*(år|\.|$|\d+/\d+|½|Â½|,5))',s)
    if m and 14<=int(m[1])<=99: return y-int(m[1]),None
    return None,None
