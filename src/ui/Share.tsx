import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { PathResult, Person } from '../../shared/types.ts'
import { concealed, living, stored, type Draft } from '../../shared/tree.ts'
import { api, client, n, plural, token, useApi } from '../lib.ts'
import { Candidate, type Cand } from '../pages/Person.tsx'
import { Chain } from './Chain.tsx'
import { Busy, Face, sign } from './bits.tsx'
import { FamilyChart } from './FamilyChart.tsx'
import { shown } from './draft.ts'
export type Gain = { checked: number; matches: number; family: number; notable: number | null }
/** What publishing would connect to, in numbers only. */
export function GainNote({ tree, children }: { tree: Draft; children?: React.ReactNode }) {
  const [g, setG] = useState<Gain | null>(null), [err, setErr] = useState(false)
  useEffect(() => { let on = true; api<Gain>('/gain', { body: { people: stored(tree).people } }).then(x => on && setG(x)).catch(() => on && setErr(true)); return () => { on = false } }, [])
  if (err) return null
  return <div className={`gain ${g?.matches ? 'some' : ''}`} aria-live="polite">{!g ? <p>Comparing this tree with existing records…</p> : g.matches ? <><b>{n(g.matches)}</b><div><h3>{g.matches === 1 ? 'person may already have a public entry' : 'people may already have public entries'}</h3><p>{g.family > 1 ? `${g.matches === 1 ? 'That entry belongs' : 'Those entries belong'} to a connected family of ${n(g.family)} people. ` : ''}{g.notable ? `The nearest notable person is ${plural(g.notable, 'step')} from ${g.matches === 1 ? 'it' : 'them'}. ` : ''}A public tree shows who.</p>{children}</div></>
    : <div><h3>No matching public entries yet</h3><p>{g.checked ? `${plural(g.checked, 'person was', 'people were')} compared. Earlier generations are more likely to match.` : 'Adding grandparents or great-grandparents makes a match more likely.'}</p>{children}</div>}</div>
}
type Way = 'private' | 'public'
/** The choice between a private and a public tree, made after the tree can be seen. `additions`: people being added to a tree that is already public. */
export function Share({ tree, set, id, additions, onSaved, onPublished, start }: { tree: Draft; set: (d: Draft) => void; id?: number; additions?: boolean; start?: Way; onSaved: (id: number) => void; onPublished: (x: Out) => void }) {
  const [way, setWay] = useState<Way | null>(additions ? 'public' : start ?? null), [others, setOthers] = useState(true), [cands, setCands] = useState<Record<string, Cand[]> | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [row, setRow] = useState(id), [all, setAll] = useState(false), { data: me } = useApi<{ name: string } | null>('/me')
  const mine = tree.people.find(p => p.key === tree.me), [typed, setName] = useState<string | null>(null), name = typed ?? '', signed = !!token() && !!me?.name
  useEffect(() => { if (way !== 'public' || cands) return; api<{ matches: Record<string, Cand[]> }>('/compare', { body: { people: stored(tree).people } }).then(r => setCands(r.matches)).catch(e => { setCands({}); setErr((e as Error).message) }) }, [way])
  const hidden = tree.people.filter(p => concealed(p) && !p.existing), open = tree.people.filter(p => !concealed(p) && !p.existing), joined = tree.people.filter(p => p.existing), ask = tree.people.filter(p => !p.existing && !p.no && cands?.[p.key]), fresh = tree.people.length - joined.length
  const put = (k: string, x: object) => set({ ...tree, people: tree.people.map(p => (p.key === k ? { ...p, ...x } : p)) })
  const save = async () => { if (row) { await api(`/trees/${row}`, { method: 'PUT', body: stored(tree) }); return row } const r = await api<{ id: number }>('/trees', { body: stored(tree) }); setRow(r.id); return r.id }
  const done = async (f: () => Promise<void>, what: string) => { setErr(''); setBusy(what); try { await f() } catch (e) { setErr((e as Error).message) } setBusy('') }
  const keep = () => done(async () => { await sign(); const k = await save(); client.invalidateQueries(); onSaved(k) }, 'Saving')
  const publish = () => { if (!signed && !name.trim()) { setErr('Enter a contributor name. A pseudonym may be used.'); return document.querySelector<HTMLElement>('#who')?.focus() } done(async () => { if (!signed) await sign(name.trim()); const k = await save(), r = await api<{ ids: Record<string, number>; added: number }>(`/trees/${k}/publish`, { body: {} }), key = tree.me ?? tree.people.at(-1)!.key; client.invalidateQueries(); onPublished({ me: r.ids[key], added: r.added, far: r.ids[key], tree: k }) }, 'Publishing') }
  const W = ({ k, title, points }: { k: Way; title: string; points: string[] }) => <label className={`way ${way === k ? 'on' : ''}`}><input type="radio" name="way" checked={way === k} onChange={() => { setWay(k); setErr('') }} /><span><b>{title}</b><ul>{points.map(p => <li key={p}>{p}</li>)}</ul></span></label>
  return <div className="share">
    {!additions && <><GainNote tree={tree} /><div className="ways" role="radiogroup" aria-label="Who can see this tree">
      <W k="private" title="Private" points={['Only you can see it, in this browser', 'Connections are counted, not shown']} />
      <W k="public" title="Public" points={['Shows how your family connects to others', 'Living people appear as “Private person”']} /></div></>}
    {tree.sample && way && <p className="notice">This is a sample. It cannot be saved or published. <Link to="/add">Add your own documents</Link></p>}
    {way === 'private' && !tree.sample && <div className="add-bar"><p>Opens only in this browser. Clearing browser data deletes access to it.</p><button className="btn" disabled={!!busy} onClick={keep}>{busy ? `${busy}…` : 'Save privately'}</button></div>}
    {way === 'public' && <>
      <section className="see"><div className="head-row"><h2>{others ? 'What others will see' : 'What you will see'}</h2><div className="seg" role="group" aria-label="View as"><button aria-pressed={others} onClick={() => setOthers(true)}>Others</button><button aria-pressed={!others} onClick={() => setOthers(false)}>You</button></div></div>
        <p className="hint">{[open.length && `${plural(open.length, 'person', 'people')} shown with details`, hidden.length && `${hidden.length} shown as “Private person”`, joined.length && `${joined.length} matched to existing entries`].filter(Boolean).join(', ')}. Documents are never published.</p>
        <FamilyChart tree={tree} others={others} />
        <table className="who"><thead><tr><th>Person</th><th>Shown to others</th><th><span className="sr">Visibility</span></th></tr></thead><tbody>{(all ? tree.people : tree.people.slice(0, 12)).map(p => <tr key={p.key} className={concealed(p) ? 'hid' : ''}><th scope="row">{p.name}</th><td>{p.existing ? (p.hide ? <><b>Private person.</b> Existing entry, unchanged</> : 'Existing public entry, unchanged') : concealed(p) ? <><b>Private person.</b> {shown(p)}</> : shown(p)}</td><td>{!p.existing && !living(p) && <button className="link" aria-label={`${p.hide ? 'Show' : 'Hide'} details of ${p.name}`} onClick={() => put(p.key, { hide: !p.hide })}>{p.hide ? 'Show' : 'Hide'}</button>}</td></tr>)}</tbody></table>
        {!all && tree.people.length > 12 && <button className="link" onClick={() => setAll(true)}>Show all {n(tree.people.length)}</button>}</section>
      {(!cands || ask.length > 0 || joined.some(p => cands[p.key])) && <section className="see"><h2>Possible existing entries</h2>{!cands ? <Busy what="Comparing records" /> : <><p className="hint">Unanswered entries are added as new.</p>
        {ask.slice(0, 5).map(p => <div className="ged-q" key={p.key}><h3>{p.name}, {shown({ ...p, hide: false, occupation: '', description: '' }).toLowerCase().startsWith('born') ? shown({ ...p, hide: false, occupation: '', description: '' }).replace(/^Born/, 'born') : 'dates unknown'}</h3>{cands[p.key].map((c, i, l) => <Candidate key={c.person.id} c={c} yes={() => put(p.key, { existing: c.person.id, hide: !!c.person.masked })} no={i === l.length - 1 ? () => put(p.key, { no: true }) : undefined} />)}</div>)}{ask.length > 5 && <p className="hint">{ask.length - 5} more to review.</p>}
        {tree.people.filter(p => cands[p.key] && (p.existing || p.no)).map(p => <p className="answered" key={p.key}>{p.name}: {p.existing ? 'matched' : 'not matched'} <button className="link" onClick={() => put(p.key, { existing: undefined, no: undefined, hide: undefined })}>Undo</button></p>)}</>}</section>}
      {!tree.sample && <section className="see end">{!signed && <label className="field"><span>Contributor name</span><input id="who" value={name} maxLength={60} autoComplete="off" placeholder={mine ? 'Your name or a pseudonym' : 'Name or pseudonym'} onChange={e => { setName(e.target.value); setErr('') }} /><span className="note">Shown publicly beside this change.</span></label>}
        <div className="add-bar"><p>{signed ? `The contributor name ${me!.name} is shown beside this change. ` : ''}Public entries can be corrected and extended by others, under the CC BY-SA 4.0 license.</p><button className="btn" disabled={!!busy || !cands} onClick={publish}>{busy ? `${busy}…` : fresh ? `Publish ${plural(fresh, 'person', 'people')}` : 'Publish matches'}</button></div></section>}</>}
    {err && <p className="error" role="alert">{err}</p>}</div>
}
export type Out = { me: number; added: number; far: number; tree?: number }
export function Done({ me, added, far, tree, again }: Out & { again?: () => void }) {
  const { data: p } = useApi<Person>(`/person/${me}`), { data: q } = useApi<Person>(p && !p.nearest.length && far !== me ? `/person/${far}` : null), best = p?.nearest[0], { data: path } = useApi<PathResult>(best ? `/path?a=${me}&b=${best.person.id}` : null)
  if (!p) return <Busy what="Loading" />
  const back = tree && <Link to={`/family/${tree}`}>Manage this tree</Link>
  return <div className="done">{best ? <><h2 className="verdict">{plural(best.steps, 'step')} from {best.person.name}</h2><p>{added ? `${plural(added, 'person', 'people')} added. ` : ''}Your family is now part of a connected family of {n(p.familySize)} people.</p><div className="done-cols"><div>{path?.found ? <Chain people={path.chain!.people} steps={path.chain!.steps} /> : <Busy />}</div><div><h3>Other notable people nearby</h3>{p.nearest.slice(1).map(x => <Link className="row" key={x.person.id} to={`/connect?a=${me}&b=${x.person.id}`}><Face p={x.person} /><span className="row-text"><span className="row-name">{x.person.name}</span><span className="row-sub">{plural(x.steps, 'step')}</span></span></Link>)}<p className="actions"><Link className="btn" to={`/person/${me}`}>View your tree</Link>{again && <button className="link" onClick={again}>Add earlier generations</button>}{back}</p></div></div></>
    : <><h2 className="verdict">{plural(added, 'person', 'people')} added</h2><p>These entries are not connected to the largest family. Adding earlier generations, particularly people born before 1900, makes a match more likely.</p><p className="actions"><Link className="btn" to={`/person/${me}`}>View your tree</Link>{again ? <button className="link" onClick={again}>Add earlier generations</button> : q && <Link to={`/person/${far}`}>Add parents for {q.name}</Link>}{back}</p></>}</div>
}
