import { Link, useSearchParams } from 'react-router'
import type { Person } from '../../shared/types.ts'
import { life, useApi, useTitle } from '../lib.ts'
import { CopyLine } from '../ui/AskAI.tsx'
import { Face } from '../ui/bits.tsx'
import { EMAIL } from '../ui/kit.tsx'
/** The one way to reach the project. The address is shown, since a link to it does nothing for people without an email program. */
export default function Contact() {
  useTitle('Contact'); const [q] = useSearchParams(), from = Number(q.get('person')) || null, remove = q.get('for') === 'remove', { data: p } = useApi<Person>(from ? `/person/${from}` : null), { data: a } = useApi<{ id: number | null }>('/admin')
  const page = from && `https://thehumantree.org/person/${from}`, subject = remove ? 'Request for removal' : from ? 'Problem with an entry' : ''
  const to = `mailto:${EMAIL}${subject && `?subject=${encodeURIComponent(subject)}${page ? `&body=${encodeURIComponent(page + '\n\n')}` : ''}`}`
  return <div className="page narrow contact"><h1>Contact</h1>
    <CopyLine text={EMAIL} label="Email address" /><p className="actions"><a className="btn" href={to}>Write an email</a></p>
    {page && <section><h2>Entry</h2><p className="hint">Include this address in the email.</p><CopyLine text={page} label="Address of the entry" />{p && <div className="picked"><Face p={p} size={44} /><span className="row-text"><span className="row-name">{p.name}</span><span className="row-sub">{life(p)}</span></span></div>}</section>}
    <section><h2>What to include</h2><dl className="facts"><div><dt>Removal</dt><dd>The address of the entry, and whether it is about you or a relative. Anyone can ask.</dd></div><div><dt>Personal data</dt><dd>What you would like to see, correct or have deleted.</dd></div><div><dt>Problem</dt><dd>The address of the page and what is wrong with it. Most errors can be corrected on the entry itself.</dd></div><div><dt>Large family</dt><dd>The number of people and the sources, for more than 1,000 people in a day.{a?.id ? ` Your contributor number is ${a.id}.` : ' Save the tree privately first, and your contributor number is shown here.'}</dd></div></dl></section>
    <p className="hint small"><Link to="/privacy">Privacy</Link></p></div>
}
