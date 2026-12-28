import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { Card, MatchItem, Person, Stats } from '../../shared/types.ts'
import { api, client, date, life, n, sourceName, useApi, useTitle } from '../lib.ts'
import { Bone, Err, Face, RowBone, times, useSigned, Wait } from '../ui/bits.tsx'
export default function Help() {
  useTitle('Review records'); const [q, setQ] = useSearchParams(), show = q.get('show') ?? 'same', { data: s } = useApi<Stats>('/stats')
  const T = ({ k, l, c }: { k: string; l: string; c?: number }) => <button aria-pressed={show === k} onClick={() => setQ({ show: k })}>{l}{c ? <small>{n(c)}</small> : null}</button>
  return <div className="page help"><h1>Review records</h1><p className="intro">Most records were matched automatically, and some matches are uncertain. The lists below need review by a contributor.</p>
    <div className="seg" role="group" aria-label="List"><T k="same" l="Possible duplicates" c={s?.openMatches} /><T k="doubtful" l="Disputed links" c={s?.flagged} /><T k="missing" l="Unconnected people" /></div>
    {show === 'doubtful' ? <Doubt /> : show === 'missing' ? <Missing /> : <Same person={q.get('person')} />}</div>
}
function Same({ person }: { person: string | null }) {
  const path = `/matches?limit=8${person ? `&person=${person}` : ''}`, { data, error } = useApi<MatchItem[]>(path), [gone, setGone] = useState<number[]>([]), [err, setErr] = useState(''), { ask, dialog } = useSigned()
  if (error) return <Err e={error} />; if (!data) return <SameWait />
  const m = data.find(x => !gone.includes(x.id)); if (!m) { if (gone.length && data.length >= 8) { client.invalidateQueries({ queryKey: [path] }); return <SameWait /> } return <p className="hint">No records remain to be compared. {person && <Link to="/help">View other pairs</Link>}</p> }
  const say = (same: boolean) => ask(async () => { setErr(''); try { await api(`/matches/${m.id}`, { body: { same } }); setGone([...gone, m.id]); client.invalidateQueries({ queryKey: ['/stats'] }) } catch (e) { setErr((e as Error).message); setGone([...gone, m.id]) } })
  const R = ({ t, f }: { t: string; f: (p: Person) => string | null }) => { const a = f(m.a), b = f(m.b); return a || b ? <tr className={a && b && a.toLowerCase() === b.toLowerCase() ? 'eq' : ''}><th scope="row">{t}</th><td>{a ?? <i>Not recorded</i>}</td><td>{b ?? <i>Not recorded</i>}</td></tr> : null }
  const names = (l: Card[]) => l.slice(0, 6).map(x => x.name).join(', ') || null
  return <>{dialog}<div className="compare" key={m.id}><table><thead><tr><td />{[m.a, m.b].map(p => <th key={p.id} scope="col"><Face p={p} size={84} /><Link to={`/person/${p.id}`} target="_blank">{p.name}</Link><span>From {sourceName(p.source)}</span></th>)}</tr></thead>
    <tbody><R t="Born" f={p => date(p.born)} /><R t="Birthplace" f={p => p.birthPlace} /><R t="Died" f={p => date(p.died)} /><R t="Place of death" f={p => p.deathPlace} /><R t="Known as" f={p => p.description} /><R t="Parents" f={p => names(p.family.parents)} /><R t="Married" f={p => names(p.family.spouses)} /><R t="Children" f={p => names(p.family.children)} /></tbody></table>
    {m.joins && Math.min(...m.joins) > 1000 && <p className="joins">Merging these records would connect two families, of <b>{n(m.joins[0])}</b> and <b>{n(m.joins[1])}</b> people.</p>}
    {m.note && <p className="hint">{m.note}</p>}<p className="ask-q">Do these records describe the same person?</p>{err && <p className="error" role="alert">{err}</p>}<div className="actions mid"><button className="btn" onClick={() => say(true)}>Merge</button><button className="btn ghost dark" onClick={() => say(false)}>Keep separate</button><button className="link" onClick={() => setGone([...gone, m.id])}>Skip</button></div></div><p className="hint small mid">Decisions can be reverted from Recent changes.</p></>
}
function Doubt() {
  const { data, error } = useApi<{ id: number; reason: string; note: string | null; parent: Card; child: Card }[]>('/flagged?limit=30'), [gone, setGone] = useState<number[]>([]), [err, setErr] = useState(''), { ask, dialog } = useSigned()
  if (error) return <Err e={error} />
  const say = (id: number, correct: boolean) => ask(async () => { setErr(''); try { await api(`/flagged/${id}`, { body: { correct } }); setGone(g => [...g, id]); client.invalidateQueries({ queryKey: ['/stats'] }) } catch (e) { setErr((e as Error).message) } })
  return <>{dialog}<p className="hint">The following parent links conflict with the recorded dates. They are excluded from the tree until reviewed.</p>{err && <p className="error" role="alert">{err}</p>}<ul className="doubts">{!data ? times(5, i => <li key={i}><Wait><div className="duo"><RowBone i={i} /><span className="of">parent of</span><RowBone i={i + 1} /><p><Bone w="min(100%,360px)" /></p></div><div className="actions"><Bone w={118} h={40} /><Bone w={86} /></div></Wait></li>) : data.filter(d => !gone.includes(d.id)).map(d => <li key={d.id}><div className="duo"><Link to={`/person/${d.parent.id}`} className="row"><Face p={d.parent} /><span className="row-text"><span className="row-name">{d.parent.name}</span><span className="row-sub">{life(d.parent)}</span></span></Link><span className="of">parent of</span><Link to={`/person/${d.child.id}`} className="row"><Face p={d.child} /><span className="row-text"><span className="row-name">{d.child.name}</span><span className="row-sub">{life(d.child)}</span></span></Link><p>{d.reason}.{d.note && ` ${d.note}`}</p></div><div className="actions"><button className="btn small ghost dark" onClick={() => say(d.id, false)}>Remove link</button><button className="link" onClick={() => say(d.id, true)}>Confirm link</button></div></li>)}</ul></>
}
function Missing() {
  const { data, error } = useApi<Card[]>('/islands?limit=48'); if (error) return <Err e={error} />
  return <><p className="hint">The following notable people have no recorded connection to the largest family.</p><div className="faces">{!data ? times(18, i => <span key={i} className="face-card wait"><Bone w={104} h={104} round /><b><Bone w={[96, 78, 108][i % 3]} /></b><Bone w={74} h={12} /></span>) : data.map(p => <Link key={p.id} to={`/person/${p.id}`} className="face-card"><Face p={p} size={132} /><b>{p.name}</b><span>{life(p)}</span></Link>)}</div></>
}
const SameWait = () => <><Wait className="compare"><table><thead><tr><td />{times(2, i => <th key={i}><Bone w={84} h={84} round /><Bone w={150} h={18} /><Bone w={96} h={12} /></th>)}</tr></thead><tbody>{['Born', 'Birthplace', 'Died', 'Known as', 'Parents'].map((t, i) => <tr key={t}><th scope="row">{t}</th><td><Bone w={[110, 140, 90, 160, 130][i]} /></td><td><Bone w={[96, 120, 104, 130, 150][i]} /></td></tr>)}</tbody></table></Wait></>
