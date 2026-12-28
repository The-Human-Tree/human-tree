"""Whether two names are one name in two spellings: Dirk Melgers and Dirk Melchers are, Josina and Clasina Polhuizen are not.
The surname has to sound the same, or differ by a letter or two. A given name has to be shared or spelled alike; one record may give more of them than the other."""
import functools, os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'archives'))
from parse import fold, gnorm, snorm
BEFORE = {'van', 'de', 'den', 'der', 'het', 'ten', 'ter', 'te', 'la', 'le', 'du', 'von', 'in', 'op', "'t", 't', 'vande', 'vander', 'vanden', 'd', "d'", 'des'}
def steps(a, b):
    p = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        q = [i]
        for j, y in enumerate(b, 1): q.append(min(p[j] + 1, q[-1] + 1, p[j - 1] + (x != y)))
        p = q
    return p[-1]
letters = lambda s: re.sub('[^a-z]', '', fold(s))
@functools.lru_cache(None)
def parts(name):
    """Given names and surname. A stroke stands between two readings of one name: Quak/Quack."""
    t = re.sub(r'[()]', ' ', name).split(); cut = next((i for i, x in enumerate(t) if i and x.lower() in BEFORE), max(len(t) - 1, 1))
    given = [[letters(y) for y in x.split('/') if letters(y)] for x in t[:cut] if not re.search(r'(sz|sdr|szoon|sdochter|dr)\.?$', x.lower())]
    last = ' '.join(x for x in t[cut:] if x.lower() not in BEFORE)
    return [g for g in given if g], [x for x in last.split('/') if letters(x)]
def close(x, y, least): return x[:1] == y[:1] and min(len(x), len(y)) >= least and steps(x, y) <= (1 if max(len(x), len(y)) < 8 else 2)
def one_given(a, b): return any(gnorm(x) == gnorm(y) or close(x, y, 5) or (min(len(x), len(y)) >= 5 and (x.startswith(y) or y.startswith(x))) for x in a for y in b)
def spelled_alike(a, b):
    if letters(a) == letters(b): return True
    (ga, sa), (gb, sb) = parts(a), parts(b)
    if not ga or not gb or not any(snorm(x) == snorm(y) or close(letters(x), letters(y), 5) for x in sa for y in sb): return False
    few, many = sorted((ga, gb), key=len)
    return one_given(ga[0], gb[0]) or all(any(one_given(x, y) for y in many) for x in few)
