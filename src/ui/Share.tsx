import { useState } from 'react'
import { Link } from 'react-router'
import type { Finds, PathResult, Person } from '../../shared/types.ts'
import { concealed, living, stored, type Draft } from '../../shared/tree.ts'
import { api, client, n, plural, token, useApi } from '../lib.ts'
import { Chain } from './Chain.tsx'
import { Busy, Face, sign } from './bits.tsx'
import { FamilyChart } from './FamilyChart.tsx'
import { shown } from './draft.ts'
import { FamilyFinds, LineTile, relation, useMatches } from './Finds.tsx'
type Way = 'private' | 'public'
/** The choice between a private and a public tree, made after the tree can be seen. `additions`: people being added to a tree that is already public. */
export function Share({ tree, set, id, additions, onSaved, onPublished, onAdd, start }: { onAdd?: () => void; tree: Draft; set: (d: Draft) => void; id?: number; additions?: boolean; start?: Way; onSaved: (id: number) => void; onPublished: (x: Out) => void }) {
  const [way, setWay] = useState<Way | null>(additions ? 'public' : start ?? null), [others, setOthers] = useState(true), [cands, unread] = useMatches(tree), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [row, setRow] = useState(id), [all, setAll] = useState(false), { data: me } = useApi<{ name: string } | null>('/me')
  const mine = tree.people.find(p => p.key === tree.me), [typed, setName] = useState<string | null>(null), name = typed ?? '', signed = !!token() && !!me?.name
  const hidden = tree.people.filter(p => concealed(p) && !p.existing), open = tree.people.filter(p => !concealed(p) && !p.existing), joined = tree.people.filter(p => p.existing), ask = tree.people.filter(p => !p.existing && !p.no && cands?.[p.key]).length, fresh = tree.people.length - joined.length
  const put = (k: string, x: object) => set({ ...tree, people: tree.people.map(p => (p.key === k ? { ...p, ...x } : p)) })
  const save = async () => { if (row) { await api(`/trees/${row}`, { method: 'PUT', body: stored(tree) }); return row } const r = await api<{ id: number }>('/trees', { body: stored(tree) }); setRow(r.id); return r.id }
  const done = async (f: () => Promise<void>, what: string) => { setErr(''); setBusy(what); try { await f() } catch (e) { setErr((e as Error).message) } setBusy('') }
  const keep = () => done(async () => { await sign(); const k = await save(); client.invalidateQueries(); onSaved(k) }, 'Saving')
  const publish = () => { if (!signed && !name.trim()) { setErr('Enter a contributor name. A pseudonym may be used.'); return document.querySelector<HTMLElement>('#who')?.focus() } done(async () => { if (!signed) await sign(name.trim()); const k = await save(), r = await api<{ ids: Record<string, number>; added: number }>(`/trees/${k}/publish`, { body: {} }), key = tree.me ?? tree.people.at(-1)!.key; client.invalidateQueries(); onPublished({ me: r.ids[key], added: r.added, far: r.ids[key], tree: k }) }, 'Publishing') }
  const W = ({ k, title, points }: { k: Way; title: string; points: string[] }) => <label className={`way ${way === k ? 'on' : ''}`}><input type="radio" name="way" checked={way === k} onChange={() => { setWay(k); setErr('') }} /><span><b>{title}</b><ul>{points.map(p => <li key={p}>{p}</li>)}</ul></span></label>
  return <div className="share">
    <FamilyFinds tree={tree} set={set} matches={cands} onAdd={onAdd} />{!additions && <><div className="who-sees"><h2>Who can see this tree?</h2><p className="hint">This can be changed later.</p></div><div className="ways" role="radiogroup" aria-label="Who can see this tree">
      <W k="private" title="Private" points={['Only you can see it, in this browser', 'Shows the closest notable relatives']} />
      <W k="public" title="Public" points={['Shows every connection to other families', 'Living people appear as “Private person”']} /></div></>}
    {tree.sample && way && <p className="notice">This is a sample. It cannot be saved or published. <Link to="/add">Add your own documents</Link></p>}
    {way === 'private' && !tree.sample && <div className="add-bar"><p>Encrypted, and opens only in this browser. If its data is cleared, the tree cannot be recovered.</p><button className="btn" disabled={!!busy} onClick={keep}>{busy ? `${busy}…` : 'Save privately'}</button></div>}
    {way === 'public' && <>
      <section className="see"><div className="head-row"><h2>{others ? 'What others will see' : 'What you will see'}</h2><div className="seg" role="group" aria-label="View as"><button aria-pressed={others} onClick={() => setOthers(true)}>Others</button><button aria-pressed={!others} onClick={() => setOthers(false)}>You</button></div></div>
        <p className="hint">{[open.length && `${plural(open.length, 'person', 'people')} shown with details`, hidden.length && `${hidden.length} shown as “Private person”`, joined.length && `${joined.length} matched to existing entries`].filter(Boolean).join(', ')}. Documents are never published.{ask > 0 && ' Possible matches that were not answered are added as new people.'}</p>
        <FamilyChart tree={tree} others={others} />
        <table className="who"><thead><tr><th>Person</th><th>Shown to others</th><th><span className="sr">Visibility</span></th></tr></thead><tbody>{(all ? tree.people : tree.people.slice(0, 12)).map(p => <tr key={p.key} className={concealed(p) ? 'hid' : ''}><th scope="row">{p.name}</th><td>{p.existing ? (p.hide ? <><b>Private person.</b> Existing entry, unchanged</> : 'Existing public entry, unchanged') : concealed(p) ? <><b>Private person.</b> {shown(p)}</> : shown(p)}</td><td>{!p.existing && !living(p) && <button className="link" aria-label={`${p.hide ? 'Show' : 'Hide'} details of ${p.name}`} onClick={() => put(p.key, { hide: !p.hide })}>{p.hide ? 'Show' : 'Hide'}</button>}</td></tr>)}</tbody></table>
        {!all && tree.people.length > 12 && <button className="link" onClick={() => setAll(true)}>Show all {n(tree.people.length)}</button>}</section>
      {!tree.sample && <section className="see end">{!signed && <label className="field"><span>Contributor name</span><input id="who" value={name} maxLength={60} autoComplete="off" placeholder={mine ? 'Your name or a pseudonym' : 'Name or pseudonym'} onChange={e => { setName(e.target.value); setErr('') }} /><span className="note">Shown publicly beside this change.</span></label>}
        <div className="add-bar"><p>{signed ? `The contributor name ${me!.name} is shown beside this change. ` : ''}Public entries can be corrected and extended by others, under the CC BY-SA 4.0 license. Publishing means accepting the <Link to="/terms" target="_blank">terms of use</Link>.</p><button className="btn" disabled={!!busy || !cands} onClick={publish}>{busy ? `${busy}…` : fresh ? `Publish ${plural(fresh, 'person', 'people')}` : 'Publish matches'}</button></div></section>}</>}
    {(err || unread) && <p className="error" role="alert">{err || unread}</p>}</div>
}
export type Out = { me: number; added: number; far: number; tree?: number }
export function Done({ me, added, far, tree, again }: Out & { again?: () => void }) {
  const { data: p } = useApi<Person>(`/person/${me}`), { data: f, error } = useApi<Finds>(`/finds/${me}`), best = f?.relatives[0], { data: path } = useApi<PathResult>(best ? `/path?a=${me}&b=${best.person.id}` : null)
  if (!p || (!f && !error)) return <Busy what="Looking for relatives" />
  const back = tree && <Link to={`/family/${tree}`}>Manage this tree</Link>, acts = <p className="actions"><Link className="btn" to={`/person/${me}`}>View your tree</Link>{again && <button className="link" onClick={again}>Add earlier generations</button>}{!best && !again && <Link to={`/person/${far}`}>Add parents</Link>}{back}</p>
  const said = best && relation(best)
  return <div className="done">{best ? <><h2 className="verdict">{best.words ? `${best.person.name} is ${said![0].toLowerCase() + said!.slice(1)}` : `${plural(best.steps, 'step')} from ${best.person.name}`}</h2><p>{added ? `${plural(added, 'person', 'people')} added. ` : ''}Your family is now part of a connected family of {n(p.familySize)} people.</p><div className="done-cols"><div>{path?.found ? <Chain people={path.chain!.people} steps={path.chain!.steps} /> : <Busy />}</div><div>
      {f!.line && <ul className="tiles one"><LineTile line={f!.line} /></ul>}
      {f!.relatives.length > 1 && <><h3>{best.blood ? 'More notable relatives' : 'Other notable people nearby'}</h3>{f!.relatives.slice(1, 7).map(x => <Link className="row" key={x.person.id} to={`/connect?a=${me}&b=${x.person.id}`}><Face p={x.person} /><span className="row-text"><span className="row-name">{x.person.name}</span><span className="row-sub">{relation(x)}</span></span></Link>)}</>}{acts}</div></div></>
    : <><h2 className="verdict">{plural(added, 'person', 'people')} added</h2><p>No relatives in other families are recorded yet. Each earlier generation makes a match more likely.</p>{acts}</>}</div>
}
