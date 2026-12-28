import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { facts } from '../../shared/facts.ts'
import { lookup, stored, years, type Draft } from '../../shared/tree.ts'
import type { Card, Finds } from '../../shared/types.ts'
import { api, life, n, plural } from '../lib.ts'
import { Candidate, type Cand } from '../pages/Person.tsx'
import { Bone, Face } from './bits.tsx'
export type Matches = Record<string, Cand[]> | null
/** Public entries that may be the same people. */
export function useMatches(tree: Draft | undefined) {
  const [m, set] = useState<Matches>(null), [err, setErr] = useState(''), ready = !!tree
  useEffect(() => { if (!tree) return; let on = true; api<{ matches: Record<string, Cand[]> }>('/compare', { body: { people: stored(tree).people } }).then(r => on && set(r.matches)).catch(e => { if (on) { set({}); setErr((e as Error).message) } }); return () => { on = false } }, [ready])
  return [m, err] as const
}
type Rel = Finds['relatives'][number]
/** "Your 5th cousin", or how far away someone is when there is no short name for it. `whose`: the name of the relative it goes through, if not the visitor. */
export const relation = (r: Rel, whose?: string) => { const t = r.words ? `${whose ? `${whose}’s` : 'your'} ${r.words}` : `${plural(r.steps, 'step')} ${whose ? `from ${whose}` : 'away'}${r.blood ? '' : ', through marriages'}`; const x = r.probable ? `probably ${t}` : t; return x[0].toUpperCase() + x.slice(1) }
const Tile = ({ p, value, children }: { p?: Card; value: ReactNode; children: ReactNode }) => <li className={p ? 'with-face' : ''}>{p && <Face p={p} size={64} />}<div><b>{value}</b><span>{children}</span></div></li>
export const LineTile = ({ line, whose }: { line: NonNullable<Finds['line']>; whose?: string }) => <Tile value={`${n(line.ancestors)} earlier ${line.ancestors === 1 ? 'ancestor' : 'ancestors'}`}>back to <Link to={`/person/${line.oldest.id}`} target="_blank">{line.oldest.name}</Link>, {life(line.oldest).replace(/^[A-Z]/, c => c.toLowerCase())}{line.words && `, ${whose ? `${whose}’s` : 'your'} ${line.words}`}</Tile>
/** What a family learns from its tree before it is saved: relatives in the public tree, and facts from its own details. */
export function FamilyFinds({ tree, set, matches, onAdd, title }: { title?: string; tree: Draft; set?: (d: Draft) => void; matches: Matches; onAdd?: () => void }) {
  const [f, setF] = useState<Finds | null>(null), [bad, setBad] = useState(false), joined = tree.people.filter(p => p.existing), key = `${joined.map(p => p.key + p.existing)}|${tree.me}|${tree.people.map(p => p.birthDate).join()}`
  useEffect(() => { let on = true; setBad(false); api<Finds>('/finds', { body: stored(tree) }).then(x => on && setF(x)).catch(() => on && setBad(true)); return () => { on = false } }, [key])
  const at = lookup(tree), name = (k?: string) => (k ? at.get(k)?.name : undefined), put = (k: string, x: object) => set?.({ ...tree, people: tree.people.map(p => (p.key === k ? { ...p, ...x } : p)) })
  const ask = tree.people.filter(p => !p.existing && !p.no && matches?.[p.key]), settled = tree.people.filter(p => matches?.[p.key] && (p.existing || p.no)), waiting = !matches || (!f && !bad), p = ask[0]
  const y = p && years(p), best = p && matches![p.key], likely = best?.filter(c => c.score > best[0].score - 0.12)
  return <section className="finds" aria-live="polite">
    {title && <h2>{title}</h2>}
    {p && set && <div className="find-ask"><h3>Is this your {p.name}{y!.birthYear ? `, ${y!.birthYear}${y!.deathYear ? `–${y!.deathYear}` : ''}` : ''}?</h3><p className="hint">A match can reveal earlier ancestors and notable relatives.{ask.length > 1 && ` ${ask.length} to answer.`}</p>{likely!.map((c, i, l) => <Candidate key={c.person.id} c={c} yes={() => put(p.key, { existing: c.person.id, hide: !!c.person.masked })} no={i === l.length - 1 ? () => put(p.key, { no: true }) : undefined} />)}</div>}
    <ul className="tiles">
      {f?.relatives.map(r => <Tile key={r.person.id} p={r.person} value={<Link to={`/person/${r.person.id}`} target="_blank">{r.person.name}</Link>}>{relation(r, name(r.of))}</Tile>)}
      {f?.line && <LineTile line={f.line} whose={name(f.line.of)} />}
      {f?.birthdays.map(b => <Tile key={b.key} p={b.person} value={<Link to={`/person/${b.person.id}`} target="_blank">{b.person.name}</Link>}>Born on the same day as {name(b.key)}</Tile>)}
      {facts(tree).map(x => <Tile key={x.text} value={x.value}>{x.text}</Tile>)}
      {waiting && <li className="with-face" aria-label="Comparing with public records"><Bone w={64} h={64} /><div><b><Bone w={130} /></b><span><Bone w={170} /></span></div></li>}
    </ul>
    {!!f?.more && <p className="hint">{plural(f.more, 'more notable person', 'more notable people')} can be seen in a public tree.</p>}
    {!waiting && !p && !joined.length && <p className="hint">No relatives were found in the public tree yet. People born before 1900 are the most likely to match. {onAdd && <button className="link" onClick={onAdd}>Add earlier generations</button>}</p>}
    {!!settled.length && set && <p className="answered">{settled.map(x => <span key={x.key}>{x.name}: {x.existing ? 'matched' : 'not matched'} <button className="link" onClick={() => put(x.key, { existing: undefined, no: undefined, hide: undefined })}>Undo</button></span>)}</p>}
  </section>
}
