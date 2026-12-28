import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { Card, PathResult, Person, Stats } from '../../shared/types.ts'
import { api, n, SAVED, useApi, useTitle } from '../lib.ts'
import { HOME } from '../start/paths.ts'
import type { Dot } from '../ui/Rings.tsx'
import { Explorer } from '../ui/Explorer.tsx'
import { Scale } from '../ui/Scale.tsx'
import { Face, Picker } from '../ui/bits.tsx'
import { AddToClaude, AskAI } from '../ui/AskAI.tsx'
import { Mark } from '../ui/brands.tsx'
import { GitHub, Icon, REPO } from '../ui/kit.tsx'
import { FamilyChart } from '../ui/FamilyChart.tsx'
import { SAMPLE } from '../sample.ts'
import { TreeView } from '../ui/TreeView.tsx'
// the first two generations of the sample page
const SMALL = { ...SAMPLE, me: undefined, people: SAMPLE.people.slice(0, 5), links: SAMPLE.links.filter(l => ['p1', 'p2'].includes(l.a) && ['p2', 'p3', 'p4', 'p5'].includes(l.b)) }
// the path shown first is saved with the page, and the others are requested as they are needed
const FIRST = Object.entries(SAVED).find(([k]) => k.startsWith('/path'))?.[1] as PathResult
type X = Card & { ext: string; connected: boolean }
export default function Home() {
  useTitle(); const nav = useNavigate(), [q] = useSearchParams(), here = q.get('at')
  const { data: s } = useApi<Stats>('/stats'), { data: known } = useApi<X[]>(HOME.known), { data: solo } = useApi<X[]>(HOME.lonely), lost = solo?.filter(p => !p.connected).slice(0, 7), { data: spot } = useApi<Person>(here ? `/person/${here}` : null)
  const [shown, setShown] = useState<PathResult | null>(here ? null : FIRST), thread = shown?.chain?.people ?? null, turn = useRef(1), timer = useRef(0)
  const play = useCallback(async () => {
    if (!known?.length || here) return
    for (let k = 0; k < HOME.pairs.length; k++) {
      const [x, y] = HOME.pairs[turn.current++ % HOME.pairs.length], p = known.find(c => c.ext === x), q = known.find(c => c.ext === y); if (!p || !q) continue
      const r = await api<PathResult>(`/path?a=${p.id}&b=${q.id}`).catch(() => null)
      if (r?.found) { setShown(r); return }
    }
  }, [known, here])
  useEffect(() => { if (!shown) play(); return () => clearTimeout(timer.current) }, [play])
  const dots = useMemo<Dot[] | null>(() => (here && spot && spot.est != null ? [{ id: spot.id, angle: spot.angle, est: spot.est, name: spot.name }] : here ? null : thread), [here, spot, thread])
  const drawn = useCallback(() => { clearTimeout(timer.current); timer.current = window.setTimeout(play, 7000) }, [play])
  const [typed, setTyped] = useState(''), first = HOME.start.map(x => known?.find(c => c.ext === x)).filter(Boolean) as X[], darwin = first[0]
  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <h1>The family tree of all humanity</h1>
          <p className="lede">Human Tree is a free, open project to map everyone who has ever lived. Anyone can contribute.{s && ` So far, ${n(s.people)} people have been recorded.`}</p>
          <div className="hero-find"><Picker big label="Search Human Tree" placeholder="Search Human Tree" onText={setTyped} onPick={p => nav(`/person/${p.id}`)} /></div>
          <p className="hero-add"><Link className="btn" to="/add">Add your family</Link><a className="btn quiet" href="#ai"><Mark of="claude" /><Mark of="chatgpt" />Use with AI</a></p>
          {!!first.length && <div className="starts"><span>Selected people</span>{first.map(p => <Link key={p.id} to={`/person/${p.id}`} title={p.name}><Face p={p} size={46} now /><b>{p.name.replace(/^.*? (?=(van |von )?\S+$)/i, '')}</b></Link>)}</div>}
          {here && spot ? <p className="now"><Link to={`/person/${spot.id}`}>{spot.name}</Link> is one of {n(spot.familySize)} people in the largest connected family. <Link to="/">Clear</Link></p>
            : shown && <p className="now"><Link to={`/connect?a=${shown.a.id}&b=${shown.b.id}`}>{shown.a.name} and {shown.b.name}</Link> are {shown.chain!.steps.length} steps apart</p>}
        </div>
        <Explorer thread={dots} total={s?.people ?? 0} find={typed} onDrawn={drawn} />
      </section>
      {s && <Scale people={s.people} />}
      <section className="band with-ai" id="ai"><div className="with-ai-main"><div><h2>Use Human Tree with Claude or ChatGPT</h2><p className="intro">An AI assistant can prepare your family tree from documents, notes and memories, or look up people here. Copy the prompt into a new conversation or an existing project.</p><p className="hint">The assistant gives you a private link. Nothing is saved or published until you open it and check the tree.</p></div><AskAI /></div>
        <ul className="with-ai-more"><li><h3>Connector</h3><p>Assistants can search the tree and send families in any conversation.</p><div className="actions"><AddToClaude /><Link to="/ai">ChatGPT and other apps</Link></div></li><li><h3>Open API</h3><p>Programs can read people, family trees and relationships without a key.</p><div className="actions"><Link className="btn quiet" to="/developers">View the API</Link></div></li></ul></section>
      <section className="band part"><h2>Taking part</h2><p className="intro">Anyone can contribute family records, knowledge and ideas. Most of the software is built by artificial intelligence, and its code is public.</p><ul>
        <li><h3>Add a family</h3><p>A family tree can be entered by hand or read from a document, and kept private or made public.</p><Link className="btn quiet" to="/add">Add your family</Link></li>
        <li><h3>Review records</h3><p>{s ? `${n(s.openMatches)} pairs of records may describe the same person, and ${n(s.flagged)} family links are disputed.` : 'Some records may describe the same person, and some family links are disputed.'}</p><Link className="btn quiet" to="/help">Review records</Link></li>
        <li><h3>Suggest an improvement</h3><p>Problems, ideas and new sources of records can be posted on GitHub. No programming is needed.</p><div className="actions"><a className="btn quiet" href={REPO}><GitHub size={20} />View on GitHub</a><a href={`${REPO}/issues/new/choose`}>Post an idea</a></div></li></ul></section>
      {darwin && <section className="band live"><div className="head-row"><h2>Example: Charles Darwin</h2><Link to={`/person/${darwin.id}`}>View full page</Link></div><p className="intro">Ancestors are shown above and descendants below. The thickness of a branch indicates the number of recorded ancestors.</p><div className="live-tree"><TreeView root={darwin.id} embedded /></div></section>}
      <section className="band join"><Link className="join-art" to="/add?sample=1&step=check" aria-label="View a sample"><img src="/sample-page.jpg" alt="A handwritten page listing the members of a family" /><Icon name="arrow" size={30} /><FamilyChart tree={SMALL} small={0.4} /></Link>
        <div><h2>Family trees from documents</h2><p>A photograph of a family Bible, a certificate or a letter can be read and drawn as a tree. The tree is shown before anything is saved. It can be kept private or made public.</p><p>In a public tree, people who may be living are hidden from everyone except the contributor. Public trees are matched with existing records, which shows how the family is related to others.</p><p className="actions"><Link className="btn big" to="/add">Add family documents</Link><Link to="/add?sample=1&step=check">View a sample</Link></p></div></section>
      {!!lost?.length && <section className="band"><div className="head-row"><h2>Unconnected people</h2><Link to="/help?show=missing">View all</Link></div><p className="intro">The following people have no recorded connection to the largest family.</p>
        <div className="faces">{lost.map(p => <Link key={p.id} to={`/person/${p.id}`} className="face-card"><Face p={p} size={112} /><b>{p.name}</b></Link>)}</div></section>}
      {s && <section className="band figures"><h2>Statistics</h2><dl><div><dt>People</dt><dd>{n(s.people)}</dd></div><div><dt>Family links</dt><dd>{n(s.links)}</dd></div><div><dt>People in the largest connected family</dt><dd>{n(s.largest)}</dd></div><div><dt>Possible duplicates</dt><dd><Link to="/help">{n(s.openMatches)}</Link></dd></div><div><dt>Disputed links</dt><dd><Link to="/help?show=doubtful">{n(s.flagged)}</Link></dd></div></dl></section>}
    </>
  )
}
