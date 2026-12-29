import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { Card, Person } from '../../shared/types.ts'
import { api, life, useApi, useTitle } from '../lib.ts'
import { Face, Picker } from '../ui/bits.tsx'
import { EMAIL } from '../ui/kit.tsx'
type Kind = 'remove' | 'privacy' | 'report' | 'large'
const KINDS: [Kind, string][] = [['remove', 'Remove a person'], ['privacy', 'Personal data'], ['report', 'Report a problem'], ['large', 'Add a large family']]
const SAY: Record<Kind, { intro: string; ask: string }> = {
  remove: { intro: 'Anyone can ask for their own details, or those of a relative, to be removed from public view.', ask: 'Reason' },
  privacy: { intro: 'Anyone can ask to see, correct, delete or receive a copy of the personal data held about them. Requests are answered within a month.', ask: 'Request' },
  report: { intro: 'Vandalism, harmful content and errors that cannot be corrected by editing can be reported here.', ask: 'Description' },
  large: { intro: 'Up to 1,000 people can be added to the public tree in a day. Contributors with a larger family can request a higher limit.', ask: 'Size and sources of the family tree' },
}
export default function Contact() {
  useTitle('Contact'); const [q, setQ] = useSearchParams(), kind = (KINDS.find(k => k[0] === q.get('for'))?.[0] ?? 'remove') as Kind, from = Number(q.get('person')) || null
  const { data: given } = useApi<Person>(from ? `/person/${from}` : null), { data: me } = useApi<{ name: string } | null>('/me'), [other, setOther] = useState<Card | null>(null), who = other ?? given ?? null
  const [relation, setRelation] = useState('self'), [message, setMessage] = useState(''), [email, setEmail] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState<number | null>(null)
  if (sent) return <div className="page narrow"><h1>Request received</h1><p className="intro">The request will be reviewed by an administrator. Its number is {sent}.{email && ' A reply will be sent to the email address given.'}</p><p className="actions"><Link className="btn quiet" to="/">Main page</Link></p></div>
  const send = async (e: React.FormEvent) => { e.preventDefault(); setErr(''); if (kind === 'remove' && !who) return setErr('Select the entry to be removed.'); if (!message.trim()) return setErr('A description is required.'); setBusy(true); try { setSent((await api<{ id: number }>('/requests', { body: { kind, person: kind === 'large' ? null : who?.id, relation: kind === 'remove' ? relation : null, message, email } })).id); window.scrollTo(0, 0) } catch (x) { setErr((x as Error).message) } setBusy(false) }
  return <div className="page narrow contact"><h1>Contact</h1>
    <div className="seg" role="group" aria-label="Kind of request">{KINDS.map(([k, l]) => <button key={k} aria-pressed={kind === k} onClick={() => { setErr(''); setQ(p => { p.set('for', k); return p }, { replace: true }) }}>{l}</button>)}</div>
    <p className="hint">{SAY[kind].intro}</p>
    <form className="stack" onSubmit={send} noValidate>
      {kind !== 'large' && <div className="field"><label htmlFor="entry">{kind === 'remove' ? 'Entry' : kind === 'privacy' ? 'Entry, if the request concerns one' : 'Entry, if the problem concerns one'}</label>
        {who ? <div className="picked"><Face p={who} size={44} /><span className="row-text"><span className="row-name">{who.name}</span><span className="row-sub">{life(who)}</span></span><button type="button" className="link" onClick={() => { setOther(null); setQ(p => { p.delete('person'); return p }, { replace: true }) }}>Change</button></div> : <Picker label="Entry" placeholder="Search by name" onPick={setOther} />}</div>}
      {kind === 'remove' && <label className="field"><span>Relationship to this person</span><select value={relation} onChange={e => setRelation(e.target.value)}><option value="self">I am this person</option><option value="family">I am a relative</option><option value="other">Other</option></select></label>}
      {kind === 'large' && me === null && <p className="notice">A limit can be raised only for an existing contributor. Save the family tree privately first, then return to this page in the same browser.</p>}
      <label className="field"><span>{SAY[kind].ask}</span><textarea rows={4} maxLength={2000} value={message} onChange={e => setMessage(e.target.value)} /></label>
      <label className="field"><span>{kind === 'privacy' ? 'Email address, for a reply' : 'Email address (optional)'}</span><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
      <p className="hint small">The address is used only to reply and is deleted when the request is closed. Requests are not public. <Link to="/privacy">Privacy</Link></p>
      {err && <p className="error" role="alert">{err}</p>}<div className="actions"><button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button></div>
    </form><p className="hint">Messages can also be sent to <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.</p></div>
}
