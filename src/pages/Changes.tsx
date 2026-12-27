import { Link } from 'react-router'
import type { Change } from '../../shared/types.ts'
import { ago, api, client, useApi, useTitle } from '../lib.ts'
import { Bone, Err, times, useSigned, Wait } from '../ui/bits.tsx'
import { useState } from 'react'
export function ChangeList({ path }: { path: string }) {
  const { data, error } = useApi<Change[]>(path), { ask, dialog } = useSigned(), [msg, setMsg] = useState('')
  if (error) return <Err e={error} />; if (!data) return <Wait><ul className="changes">{times(8, i => <li key={i}><div className="bones"><Bone w={[260, 210, 300, 180][i % 4]} h={15} /><Bone w={130} h={12} /></div></li>)}</ul></Wait>
  if (!data.length) return <p className="hint">No changes have been recorded.</p>
  const undo = (c: Change) => ask(async () => { setMsg(''); try { await api(`/revert/${c.id}`, { method: 'POST', body: {} }); client.invalidateQueries() } catch (e) { setMsg((e as Error).message) } })
  return <>{dialog}{msg && <p className="error" role="alert">{msg}</p>}<ul className="changes">{data.map(c => <li key={c.id} className={c.reverted ? 'undone' : ''}><div><span>{c.summary}</span>{c.person && path.startsWith('/changes') && <> (<Link to={`/person/${c.person.id}`}>{c.summary.includes(c.person.name) ? 'view entry' : c.person.name}</Link>)</>}<small>{c.who}, {ago(c.at)}{c.reverted ? ', reverted' : ''}</small></div>{c.canRevert && <button className="link" onClick={() => undo(c)}>Revert</button>}</li>)}</ul></>
}
export default function Changes() {
  useTitle('Recent changes'); const [auto, setAuto] = useState(false)
  return <div className="page narrow"><h1>Recent changes</h1><p className="intro">This page lists the most recent edits. Any edit can be reverted, except that added people can be removed only by the contributor who added them or by an administrator.</p>
    <div className="seg" role="group" aria-label="Made by"><button aria-pressed={!auto} onClick={() => setAuto(false)}>By contributors</button><button aria-pressed={auto} onClick={() => setAuto(true)}>Automatic</button></div>
    {auto && <p className="hint">Programs check new entries, merge certain duplicates and remove impossible dates. A change that a contributor reverts is not made again.</p>}<ChangeList path={auto ? '/changes?by=auto' : '/changes'} /></div>
}
