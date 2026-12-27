/** The pages made in advance: family trees, relationships, houses and lists. scripts/pages/render.ts turns each into finished HTML. */
import { n, plural } from '../lib.ts'
import { word, whose as his } from '../ui/Chain.tsx'
import { Chart, Descent, House, Links, lived, People, Portrait, Relatives, Row, to, whose } from './parts.tsx'
import type { HousePage, IndexPage, Link, ListPage, Page, PairPage, PersonPage, Who } from './types.ts'

const HUB: Record<string, [string, string]> = { person: ['/family-trees', 'Family trees'], house: ['/family-trees', 'Family trees'], pair: ['/related', 'Relationships'], list: ['/lists', 'Lists'] }
const Crumbs = ({ kind }: { kind: string }) => HUB[kind] ? <nav className="crumbs" aria-label="Breadcrumb"><a href={HUB[kind][0]}>{HUB[kind][1]}</a></nav> : null
const Related = ({ list, title = 'See also' }: { list: Link[]; title?: string }) => list.length ? <section><h2>{title}</h2><Links list={list} /></section> : null
/** Dates in the middle of a sentence. */
const within = (p: Who) => lived(p).replace(/^(Lived|Born|Died|Dates)/, w => w.toLowerCase())
const is = (p: Who) => (p.living ? 'is' : 'was')
const anyone = (x: any): boolean => !!x && typeof x === 'object' && (x.living === true || Object.values(x).some(anyone))
/** Shown wherever a living person is named. */
const Living = () => <p className="hint small doubt">Living people are named only if they are public figures. Anyone can <a href="/contact">ask for a person to be removed</a>.</p>
const WD = (q: string) => `https://www.wikidata.org/wiki/${q}`
const generation = (i: number) => ['Children', 'Grandchildren', 'Great-grandchildren'][i] ?? `${i === 3 ? 'Great-great-' : `${i - 1}× great-`}grandchildren`
const Caveat = ({ early, adopted }: { early?: boolean; adopted?: boolean }) => <p className="hint small caveat">Family links are from Wikidata and may be incomplete or contain errors.{adopted && ' In records of antiquity, adopted children are often given as children by birth.'}{early && ' Genealogies from before about 800 are often legendary.'} Anyone can <a href="/help">review or correct them</a>.</p>

function Person({ d }: { d: PersonPage }) {
  const p = d.p, total = d.generations.reduce((a, b) => a + b, 0), kids = d.marriages.flatMap(m => m.children).length
  const facts: [string, string][] = [['Parents', String(d.parents.length)], ['Siblings', String(d.siblings.length)], ['Children', n(d.generations[0] ?? 0)], ['Grandchildren', n(d.generations[1] ?? 0)], ['Descendants', n(total)], ['Ancestors', n(d.ancestors)]]
  return <>
    <header className="who-top"><Portrait p={p} size={104} now /><div><h1>{p.name} family tree</h1><p className="intro">{p.description && `${p.description[0].toUpperCase()}${p.description.slice(1)}, `}<span className="dates">{p.description ? within(p) : lived(p)}</span></p></div></header>
    <dl className="tally">{facts.filter(f => f[1] !== '0').map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <p className="hint small">Numbers of relatives recorded in Human Tree.{p.living && ' Living relatives are counted only if they are public figures.'}</p>
    <p className="actions"><a className="btn" href={`/person/${p.id}`}>Open the full tree</a><a className="btn quiet" href={`/connect?a=${p.id}`}>Find a relationship</a></p>
    <Chart chart={d.chart} at={p.id} />
    <div className="cols">
      {!!d.parents.length && <section><h2>Parents</h2><People list={d.parents} />{d.unsure && <p className="hint small">More than two parents are recorded. This can mean an adoption, doubt about who the parents were, or a duplicate entry.</p>}</section>}
      {!!d.siblings.length && <section><h2>Siblings</h2><Relatives list={d.siblings} /></section>}
    </div>
    {!!d.marriages.length && <section><h2>{kids ? 'Marriages and children' : 'Marriages'}</h2>{d.marriages.map((m, i) => <div className="marriage" key={i}>{m.spouse ? <Row p={m.spouse} note={m.wed && (p.living || m.spouse.living) ? lived(m.spouse) : `${(m.wed ? { M: 'Husband', F: 'Wife', U: 'Spouse' } : { M: 'Father', F: 'Mother', U: 'Parent' })[m.spouse.sex]}, ${within(m.spouse)}`} /> : d.marriages.length > 1 || !m.children.length ? <h3>{m.children.length > 1 ? 'Other children' : 'Other child'}</h3> : null}{!!m.children.length && <People list={m.children} />}</div>)}</section>}
    {!!d.grandchildren.length && <section><h2>Grandchildren</h2><People list={d.grandchildren} />{(d.generations[1] ?? 0) > d.grandchildren.length && <p className="hint small">{n(d.grandchildren.length)} of {n(d.generations[1])} are listed.</p>}</section>}
    {!!d.omitted && <p className="hint small">{plural(d.omitted, 'close relative')} who may be living {d.omitted === 1 ? 'is' : 'are'} not listed.</p>}
    {total > (p.living ? d.generations[0] : 0) && <section><h2>Descendants of {p.name}</h2>
      <p>{plural(total, 'descendant')} of {p.name} {total === 1 ? 'is' : 'are'} recorded{d.generations.length > 1 ? `, across ${d.generations.length} generations` : ''}. {d.living >= 3 ? `${n(d.living)} of them may be living and are not named here.` : d.living ? 'A few may be living and are not named here.' : ''}</p>
      {d.generations.length > 1 && <table className="gens"><thead><tr><th scope="col">Generation</th><th scope="col">Recorded</th></tr></thead><tbody>{d.generations.slice(0, 8).map((x, i) => <tr key={i}><th scope="row">{generation(i)}</th><td><span className="bar" style={{ width: `${Math.max(1, (x / Math.max(...d.generations.slice(0, 8))) * 100)}%` }} />{n(x)}</td></tr>)}</tbody></table>}
      {d.generations.length > 8 && <p className="hint small">{d.generations.length - 8} later generations are not shown.</p>}
      {!!d.heirs.length && <><h3>Notable descendants</h3><Relatives list={d.heirs} /></>}</section>}
    {!!d.notable.length && <section><h2>Notable relatives</h2><p className="hint">Relatives by blood, beyond the immediate family.</p><Relatives list={d.notable} /></section>}
    {d.charlemagne && <section><h2>Descent from Charlemagne</h2><p>One recorded line leads from {p.name} back to <a href="/family-trees/charlemagne">Charlemagne</a>, {whose(p.name)} {d.charlemagne.words}.</p></section>}
    <Related list={d.related} title="Relationships" />
    <section><h2>Sources</h2><p><a href={WD(d.qid)}>{p.name} on Wikidata</a>, <a href={`https://en.wikipedia.org/wiki/${d.wiki}`}>{p.name} on Wikipedia</a>. Photographs are from Wikimedia Commons.</p><Caveat early={(p.est ?? 2000) < 900} adopted={(p.est ?? 2000) < 500} /></section>
  </>
}

function Pair({ d }: { d: PairPage }) {
  const [r, ...more] = d.routes, { a, b } = d
  const shared = r && r.left.length && r.right.length
  return <>
    <header className="pair-top"><span className="two"><Portrait p={a} size={84} now /><Portrait p={b} size={84} now /></span><h1>{d.title}</h1></header>
    {r ? <p className="answer">{b.name} {is(b)} {whose(a.name)} <b>{r.words}</b>.{shared ? ` ${a.living || b.living ? 'Both descend' : 'They both descended'} from ${r.top.map(t => t.name).join(' and ')}.` : ''}{r.words !== r.back && !shared ? ` ${a.name} ${is(a)} ${whose(b.name)} ${r.back}.` : ''}</p>
      : <p className="answer">No common ancestor of {a.name} and {b.name} is recorded. {d.chain && <>They are connected <b>by marriage</b>, through {plural(d.chain.steps.length, 'step')}.</>}</p>}
    {r && <Descent route={r} />}
    {r && !!r.unsure.length && <p className="hint small doubt">{r.unsure.map(p => p.name).join(' and ')} {r.unsure.length > 1 ? 'have' : 'has'} more than two recorded parents, so this line is less certain.</p>}
    {!!more.length && <section><h2>Other lines of descent</h2><p className="hint">They {a.living || b.living ? 'are' : 'were'} also related in {more.length === 1 ? 'another way' : 'other ways'}.</p>{more.map((x, i) => <details key={i}><summary><b>{x.words[0].toUpperCase() + x.words.slice(1)}</b>, through {x.top.map(t => t.name).join(' and ')}</summary><Descent route={x} /></details>)}</section>}
    {d.chain && <section><h2>{r ? 'Connection by marriage' : 'Shortest connection'}</h2>{r && <p className="hint">This path is shorter and includes at least one marriage.</p>}
      <ol className="chain">{d.chain.people.map((p, i) => <li key={i} className={`${i === 0 || i === d.chain!.people.length - 1 ? 'end' : ''} k${d.chain!.steps[i - 1] ?? 0}`}>{i > 0 && <span className="step-word">{d.chain!.steps[i - 1] === 3 && (p.living || d.chain!.people[i - 1].living) ? 'Marriage' : `${his(d.chain!.people[i - 1].sex)} ${word(d.chain!.steps[i - 1], p.sex)}`}</span>}<a className="chain-person" href={to(p)}><Portrait p={p} size={i === 0 || i === d.chain!.people.length - 1 ? 68 : 48} /><span className="row-text"><span className="row-name">{p.name}</span><span className="row-sub">{[lived(p), p.description].filter(Boolean).join(', ')}</span></span></a></li>)}</ol></section>}
    <p className="actions"><a className="btn" href={`/connect?a=${a.id}&b=${b.id}`}>Open in the tree</a><a className="btn quiet" href="/connect">Compare two other people</a></p>
    <Caveat early={d.routes.some(x => x.early)} adopted={d.routes.some(x => x.adopted)} />
    <Related list={d.related} />
  </>
}
const Dynasty = ({ d }: { d: HousePage }) => <>
  <h1>{d.name} family tree</h1><p className="intro">{d.note}</p>
  <p className="actions"><a className="btn" href={`/person/${d.root.p.id}`}>Open the full tree</a></p>
  <ul className="house"><House b={d.root} top /></ul>
  <p className="hint small">{d.shown < d.people && `${n(d.shown)} of the ${n(d.people)} recorded descendants${d.whole ? '' : ' in the male line'} are listed: the better-known members and the line leading to each. `}Living people are listed only if they are public figures.</p><Caveat early={(d.root.p.est ?? 2000) < 900} /><Related list={d.related} />
</>
const Listing = ({ d }: { d: ListPage }) => <>
  <h1>{d.title}</h1><p className="intro">{d.intro}</p>
  {d.sections.map(s => <section key={s.heading}><h2>{s.heading}</h2>{s.note && <p className="hint">{s.note}</p>}
    {s.pairs && <ul className="pairs">{s.pairs.map((x, i) => <li key={i}><span className="two"><Portrait p={x.a} size={46} /><Portrait p={x.b} size={46} /></span><span className="row-text"><span><a href={to(x.a)}>{x.a.name}</a> and <a href={to(x.b)}>{x.b.name}</a></span><span className="row-sub">{x.to ? <a href={x.to}>{x.words}</a> : x.words}{x.via && `, through ${x.via}`}</span></span></li>)}</ul>}
    {s.people && <Relatives list={s.people} />}</section>)}
  <Caveat early /><Related list={d.related} />
</>
const Index = ({ d }: { d: IndexPage }) => <>
  <h1>{d.title}</h1><p className="intro">{d.intro}</p>
  {!!d.faces.length && <div className="faces">{d.faces.map(p => <a key={p.id} className="face-card" href={to(p)}><Portrait p={p} size={104} /><b>{p.name}</b><span>{lived(p)}</span></a>)}</div>}
  {d.groups.map(g => <section key={g.heading}><h2>{g.heading}</h2><Links list={g.links} wide /></section>)}
</>
export function View({ d }: { d: Page }) {
  return <article className={`page made of-${d.kind}`}><Crumbs kind={d.kind} />{d.kind === 'person' ? <Person d={d} /> : d.kind === 'pair' ? <Pair d={d} /> : d.kind === 'house' ? <Dynasty d={d} /> : d.kind === 'list' ? <Listing d={d} /> : <Index d={d} />}{d.kind !== 'index' && anyone(d) && <Living />}</article>
}
