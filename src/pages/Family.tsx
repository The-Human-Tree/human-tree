import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { gedcom, kin, type Draft } from '../../shared/tree.ts'
import { ago, api, client, download, plural, useApi, useTitle } from '../lib.ts'
import { Bone, Err, Modal, times, Wait } from '../ui/bits.tsx'
import { FamilyChart } from '../ui/FamilyChart.tsx'
import { asTyped, keepDraft, shown } from '../ui/draft.ts'
import { stored } from '../../shared/tree.ts'
import { FamilyFinds, useMatches } from '../ui/Finds.tsx'
type Saved = Draft & { id: number; public: boolean; at: string; entry: number | null }
const Badge = ({ open }: { open: boolean }) => <span className={`badge ${open ? 'open' : ''}`}>{open ? 'Public' : 'Private'}</span>
export function Families() {
  useTitle('Your trees'); const { data, error } = useApi<{ id: number; title: string; people: number; public: boolean; at: string }[]>('/trees')
  if (error) return <Err e={error} />; if (!data) return <div className="page narrow"><h1>Your trees</h1><p className="intro">These trees can be opened only in this browser.</p><Wait><ul className="mine">{times(3, i => <li key={i}><Bone w={180} h={17} /><Bone w={64} h={26} /></li>)}</ul></Wait></div>
  return <div className="page narrow"><h1>Your trees</h1><p className="intro">These trees can be opened only in this browser.</p>{data.length ? <ul className="mine">{data.map(t => <li key={t.id}><Link to={`/family/${t.id}`}>{t.title}</Link><small>{plural(t.people, 'person', 'people')}, saved {ago(t.at)}</small><Badge open={t.public} /></li>)}</ul> : <p className="hint">No trees have been saved.</p>}<p className="actions"><Link className="btn" to="/add">Add a family tree</Link></p></div>
}
export default function Family() {
  const { id } = useParams(), { data: t, error } = useApi<Saved>(`/trees/${id}`), nav = useNavigate(), [at, setAt] = useState<string>(), [ask, setAsk] = useState<'' | 'delete' | 'private'>(''), [err, setErr] = useState(''); useTitle(t?.title)
  if (error) return <Err e={error} />; if (!t) return <div className="page add fam-page"><Wait><h1><Bone w="min(60%,420px)" h={44} /></h1><p className="intro"><Bone w={260} /></p><Bone w="100%" h={420} /></Wait></div>
  const d = asTyped(t), p = d.people.find(x => x.key === at), k = p && kin(d, p.key), names = (l: string[]) => l.map(x => d.people.find(y => y.key === x)?.name).join(', ')
  const open = (step: string, way = '') => { keepDraft({ title: d.title, people: d.people, links: d.links, me: d.me }, t.id); nav(`/add?step=${step}&tree=${t.id}${way}`) }
  const act = async (f: () => Promise<unknown>) => { setErr(''); try { await f(); setAsk(''); client.invalidateQueries() } catch (e) { setErr((e as Error).message) } }
  return <div className="page add fam-page"><div className="head-row"><h1>{t.title} <Badge open={t.public} /></h1><div className="fam-acts">{t.public ? <>{t.entry && <Link className="btn small" to={`/person/${t.entry}`}>View public tree</Link>}<button className="btn small quiet" onClick={() => setAsk('private')}>Make private</button></> : <><button className="btn small" onClick={() => open('share', '&way=public')}>Make public</button><button className="btn small quiet" onClick={() => open('check')}>Edit</button></>}<button className="btn small quiet" title="Download as a GEDCOM file" onClick={() => download(`${t.title}.ged`, gedcom(t))}>Download</button>{!t.public && <button className="link danger" onClick={() => setAsk('delete')}>Delete</button>}</div></div>
    <p className="intro">{t.public ? 'This tree is public. Its entries are now edited on their own pages. The version below was saved at publication.' : 'Visible only to you, in this browser.'}</p>
    <FamilyChart tree={d} at={at} onPick={setAt} />
    {p && k && <section className="fam-info" aria-live="polite"><h2>{p.name}</h2><p>{shown({ ...p, hide: false, deceased: true })}</p><dl className="facts">{([['Parents', k.parents], ['Spouses', k.spouses], ['Children', k.children]] as const).map(([l, x]) => (x.length ? <div key={l}><dt>{l}</dt><dd>{names([...x])}</dd></div> : null))}</dl></section>}
    {!t.public && <Found tree={d} id={t.id} onAdd={() => open('check')} />}
    {ask === 'delete' && <Modal title={`Delete ${t.title}?`} onClose={() => setAsk('')}><p>This permanently removes the tree from Human Tree. It cannot be undone. A copy can be downloaded first.</p>{err && <p className="error" role="alert">{err}</p>}<div className="actions"><button className="btn red" onClick={() => act(async () => { await api(`/trees/${t.id}`, { method: 'DELETE' }); keepDraft(null, t.id); nav('/family') })}>Delete</button><button className="link" onClick={() => setAsk('')}>Cancel</button></div></Modal>}
    {ask === 'private' && <Modal title="Make this tree private?" onClose={() => setAsk('')}><p>The entries added from this tree are removed from the public tree, including any later corrections to them. This is not possible once other relatives have been linked to them. The version saved at publication is kept.</p>{err && <p className="error" role="alert">{err}</p>}<div className="actions"><button className="btn" onClick={() => act(() => api(`/trees/${t.id}/withdraw`, { body: {} }))}>Make private</button><button className="link" onClick={() => setAsk('')}>Cancel</button></div></Modal>}</div>
}
/** Answers about matches are saved at once, so the relatives they lead to stay. */
function Found({ tree, id, onAdd }: { tree: Draft; id: number; onAdd: () => void }) {
  const [now, setNow] = useState(tree), [err, setErr] = useState(''), [matches] = useMatches(tree)
  const set = (d: Draft) => { setNow(d); setErr(''); api(`/trees/${id}`, { method: 'PUT', body: stored(d) }).then(() => client.invalidateQueries({ queryKey: [`/trees/${id}`] })).catch(e => setErr((e as Error).message)) }
  return <><FamilyFinds title="What this tree shows" tree={now} set={set} matches={matches} onAdd={onAdd} />{err && <p className="error" role="alert">{err}</p>}</>
}
