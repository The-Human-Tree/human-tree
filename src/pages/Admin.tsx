import { useState } from 'react'
import { Link } from 'react-router'
import { ago, api, client, n, plural, useApi, useTitle } from '../lib.ts'
import { Err, Modal, useSigned, Wait } from '../ui/bits.tsx'
type Who = { id: number; name: string; role: string; blocked: boolean; last: string; changes: number; undone: number; people: number; origin: string | null }
type Entry = { id: number; name: string; birth_year: number | null; death_year: number | null; hidden: boolean; withheld: boolean }
type Sure = { title: string; text: string; go: string; run: () => Promise<unknown> }
export default function Admin() {
  useTitle('Administration'); const { data: a, error } = useApi<{ id: number | null; admin: boolean; paused?: boolean}>('/admin'), [tab, setTab] = useState<'entry' | 'people' | 'upkeep'>('entry'), [sure, setSure] = useState<Sure | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false), { ask, dialog } = useSigned()
  const [typed, setTyped] = useState(''), [who, setWho] = useState(''), number = Number(typed.trim().match(/(?:\/person\/)?(\d+)\/?$/)?.[1]) || null
  const { data: e, error: none } = useApi<Entry>(a?.admin && number ? `/admin/person/${number}` : null), { data: people } = useApi<Who[]>(a?.admin ? '/admin/contributors' : null)
  const act = async (f: () => Promise<unknown>) => { setNote(''); setBusy(true); try { const r = await f() as any; if (r?.undone != null) setNote(`${plural(r.undone, 'change was', 'changes were')} undone${r.left ? `. ${plural(r.left, 'change')} could not be undone. Try again or check them individually` : ''}.`); await client.invalidateQueries() } catch (e) { setNote((e as Error).message) } setBusy(false); setSure(null) }
  const post = (p: string, body: object) => api(`/admin/${p}`, { method: 'POST', body })
  if (error) return <Err e={error} />
  if (!a) return <div className="page narrow"><h1>Administration</h1><Wait><p className="hint">Loading…</p></Wait></div>
  if (!a.admin) return <div className="page narrow"><h1>Administration</h1><p className="intro">This page is for administrators.</p><p>{a.id ? <>The number of this contributor is <b>{a.id}</b>.</> : 'No contributor name has been set in this browser.'}</p>{!a.id && <button className="btn small quiet" onClick={() => ask(() => client.invalidateQueries())}>Set a name</button>}{dialog}</div>
  return <div className="page admin"><div className="head-row"><h1>Administration</h1><button className="btn small quiet" disabled={busy} onClick={() => setSure(a.paused ? { title: 'Resume public changes', text: 'Everyone will be able to change the public tree again.', go: 'Resume', run: () => post('pause', { on: false }) } : { title: 'Pause public changes', text: 'Nobody except administrators will be able to change the public tree. Private trees are not affected.', go: 'Pause', run: () => post('pause', { on: true }) })}>{a.paused ? 'Resume public changes' : 'Pause public changes'}</button></div>
    {a.paused && <p className="notice">Public changes are paused.</p>}{note && <p className="notice" role="status">{note}</p>}
    <div className="seg" role="group" aria-label="List"><button aria-pressed={tab === 'entry'} onClick={() => setTab('entry')}>Hide or erase</button><button aria-pressed={tab === 'people'} onClick={() => setTab('people')}>Contributors</button><button aria-pressed={tab === 'upkeep'} onClick={() => setTab('upkeep')}>Upkeep</button></div>
    {tab === 'upkeep' && <Upkeep busy={busy} act={act} />}
    {tab === 'entry' && <><label className="field"><span>Address or number of the entry</span><input value={typed} autoComplete="off" onChange={x => setTyped(x.target.value)} /></label>
      {number && none && <p className="hint">{(none as Error).message}</p>}{number && e && <ul className="asks"><li>
        <div className="head-row"><h2><Link to={`/person/${e.id}`}>{e.name}</Link></h2><small>{e.birth_year ?? '?'} – {e.death_year ?? (e.hidden ? '' : '?')}{e.withheld ? ', hidden by an administrator' : e.hidden ? ', hidden' : ''}</small></div>
        <div className="actions">{e.withheld ? <button className="btn small quiet" disabled={busy} onClick={() => act(() => post(`person/${e.id}`, { how: 'show' }))}>Show entry again</button> : <button className="btn small" disabled={busy} onClick={() => act(() => post(`person/${e.id}`, { how: 'hide' }))}>Hide entry</button>}
          <button className="btn small danger" disabled={busy} onClick={() => setSure({ title: 'Erase details', text: `The name, dates and other details of ${e.name} will be deleted permanently. The position in the tree is kept without them.`, go: 'Erase details', run: () => post(`person/${e.id}`, { how: 'erase' }) })}>Erase details</button></div></li></ul>}</>}
    {tab === 'people' && <form className="add-bar" onSubmit={x => { x.preventDefault(); act(async () => { await post(`contributors/${Number(who)}`, { role: 'trusted' }); setNote(`The limit of contributor ${Number(who)} was raised.`); setWho('') }) }}><label className="field"><span>Raise the limit for contributor number</span><input inputMode="numeric" value={who} onChange={x => setWho(x.target.value)} /></label><button className="btn small" disabled={busy || !Number(who)}>Raise the limit</button></form>}
    {tab === 'people' && (!people ? <Wait><p className="hint">Loading…</p></Wait> : !people.length ? <p className="hint">Nobody has changed the public tree.</p> : <><p className="hint">Contributors with the same origin used the same internet address.</p><ul className="asks">{people.map(c => <li key={c.id}>
      <div className="head-row"><h2>{c.name || 'Unnamed'}{c.role !== 'new' && <small className="mark">{c.role === 'admin' ? 'Administrator' : 'Higher limit'}</small>}{c.blocked && <small className="mark bad">Blocked</small>}</h2><small>Number {c.id}, last change {ago(c.last)}</small></div>
      <p>{plural(c.people, 'person', 'people')} added, {plural(c.changes, 'change')} in effect, {n(c.undone)} reverted{c.origin && <span className="hint small"> · Origin {c.origin}</span>}</p>
      {c.role !== 'admin' && <div className="actions"><button className="btn small danger" disabled={busy || !c.changes} onClick={() => setSure({ title: `Undo all changes by ${c.name || 'this contributor'}`, text: `${plural(c.changes, 'change')} will be undone, and ${plural(c.people, 'person', 'people')} added by this contributor will be removed from the public tree, with any links later made to them.`, go: 'Undo all changes', run: () => post(`contributors/${c.id}/undo`, {}) })}>Undo all changes</button>
        <button className="btn small quiet" disabled={busy} onClick={() => act(() => post(`contributors/${c.id}`, { blocked: !c.blocked }))}>{c.blocked ? 'Unblock' : 'Block'}</button><button className="link" disabled={busy} onClick={() => act(() => post(`contributors/${c.id}`, { role: c.role === 'trusted' ? 'new' : 'trusted' }))}>{c.role === 'trusted' ? 'Return to the normal limit' : 'Raise the limit'}</button></div>}</li>)}</ul></>)}
    {sure && <Modal title={sure.title} onClose={() => setSure(null)}><p>{sure.text}</p><div className="actions"><button className="btn" disabled={busy} onClick={() => act(sure.run)}>{busy ? 'Working…' : sure.go}</button><button className="link" onClick={() => setSure(null)}>Cancel</button></div></Modal>}
  </div>
}
type Status = { on: boolean; ready: boolean; limit: number; spent: number; may: Record<'match' | 'link' | 'edit', boolean>; last: { at: string; looked: number; merged: number; links: number; changed: number; wikidata: { seen: number; changed: number } | null } | null }
/** What the programs that look after the tree are allowed to do, and what they have cost. */
function Upkeep({ busy, act }: { busy: boolean; act: (f: () => Promise<unknown>) => void }) {
  const { data: u, error } = useApi<Status>('/admin/upkeep'); if (error) return <Err e={error} />; if (!u) return <Wait><p className="hint">Loading…</p></Wait>
  const KINDS = [['match', 'Merge duplicates'], ['link', 'Remove wrong dates'], ['edit', 'Undo vandalism']] as const
  return <ul className="asks"><li><div className="head-row"><h2>Automatic checks</h2><small>{u.last ? `Last run ${ago(u.last.at)}` : 'Not run yet'}</small></div>
    {u.last && <p>{plural(u.last.merged, 'duplicate')} merged, {plural(u.last.looked, 'new change')} checked, {n(u.last.wikidata?.seen ?? 0)} entries compared with Wikidata, {n(u.last.wikidata?.changed ?? 0)} updated</p>}
    <div className="actions"><button className="btn small quiet" disabled={busy} onClick={() => act(() => api('/admin/upkeep', { method: 'POST', body: { on: !u.on } }))}>{u.on ? 'Turn off' : 'Turn on'}</button></div></li>
    <li><div className="head-row"><h2>AI checks</h2><small>{u.ready ? `$${u.spent.toFixed(2)} of $${u.limit} spent this month` : 'Not set up'}</small></div>
      <p>{u.ready ? KINDS.map(([k, l]) => `${l}: ${u.may[k] ? 'allowed' : 'suggestions only'}`).join(' · ') : 'An API key and a monthly limit are needed.'}</p></li></ul>
}
