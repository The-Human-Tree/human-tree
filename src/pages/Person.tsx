import { recordOf, SOURCES } from '../../shared/sources.ts'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { Card, Person, Rel } from '../../shared/types.ts'
import { api, client, date, known, life, n, plural, sourceName, useApi, useTitle } from '../lib.ts'
import { Bone, Err, Face, Modal, Picker, RowBone, times, useSigned, Wait } from '../ui/bits.tsx'
import { Icon } from '../ui/kit.tsx'
import { blank, dateText, Fields, focusProblem, problems, toBody, type Form } from '../ui/form.tsx'
import { ChangeList } from './Changes.tsx'
import { TreeView } from '../ui/TreeView.tsx'
import { Rings } from '../ui/Rings.tsx'
const SHOW = 8
function Kin({ title, list, id }: { title: string; list: Rel[]; id: string }) {
  const [all, setAll] = useState(false); if (!list.length) return null
  return <div className={`kin kin-${id}`}><h3>{title}</h3><div className="kin-list">{(all ? list : list.slice(0, SHOW)).map(p => (
    <Link key={p.id} to={`/person/${p.id}`} className={`kin-card ${p.status === 'probable' ? 'probable' : ''}`}><Face p={p} size={52} /><span className="row-text"><span className="row-name">{p.name}</span><span className="row-sub">{life(p)}</span></span></Link>))}
    {list.length > SHOW && !all && <button className="link" onClick={() => setAll(true)}>Show all {list.length}</button>}</div></div>
}
type Tab = 'page' | 'family' | 'history'
/** The page built in advance knows nobody, so the first drawing must not either. */
const still = () => () => {}
export default function PersonPage() {
  const { id } = useParams(), root = Number(id), { data: got, error } = useApi<Person>(`/person/${id}`, { keep: true }), p = got && (got.id === root || !known(root)) ? got : undefined, quick = useSyncExternalStore(still, () => known(root), () => undefined), nav = useNavigate(), { ask, dialog } = useSigned()
  const [edit, setEdit] = useState(false), [rel, setRel] = useState<null | { kind: 'parent' | 'child' | 'spouse'; id: number; name: string }>(null), [tab, setTab] = useState<Tab>('page'), [shut, setShut] = useState(false); useTitle((p ?? quick)?.name)
  const scroller = useRef<HTMLDivElement>(null); useEffect(() => { setTab('page'); scroller.current?.scrollTo(0, 0) }, [id])
  if (error) return <Err e={error} />
  const add = (pid: number, name: string, kind: 'parent' | 'child' | 'spouse' = 'parent') => ask(() => setRel({ id: pid, name, kind }))
  return (
    <div className={`person ${shut ? 'shut' : ''}`}>
      {dialog}{edit && p && <Edit p={p} onClose={() => setEdit(false)} />}{rel && <AddRelative p={rel} kind={rel.kind} onClose={() => setRel(null)} />}
      <div className="person-tree"><TreeView root={root} onAdd={add} />
        {p && !p.partial && !p.private && p.component === 1 && p.angle != null && p.est != null && <Link to={`/?at=${p.id}`} className="here" title="View position in the full diagram"><Rings spin={false} place={[0.5, 0.5, 0.47]} thread={[{ id: p.id, angle: p.angle, est: p.est, name: '' }]} /><span>{n(p.familySize)} connected people</span></Link>}
        <button className="shut-btn" onClick={() => setShut(!shut)} aria-expanded={!shut} aria-label={shut ? 'Show details' : 'Hide details'} title={shut ? 'Show details' : 'Hide details'}><Icon name={shut ? 'left' : 'right'} /></button></div>
      <article className="sheet" id="details" tabIndex={-1} ref={scroller} aria-label={p?.name}>{!p ? <SheetWait p={quick} /> : <Sheet p={p} tab={tab} setTab={setTab} onEdit={() => ask(() => setEdit(true))} onAdd={k => add(p.id, p.name, k)} onConnect={b => nav(`/connect?a=${p.id}&b=${b.id}`)} />}</article>
    </div>
  )
}
/** The page while its details load. The name and picture are already known when the visitor came from a list, a search or a tree. */
const SheetWait = ({ p }: { p?: Card }) => <Wait>
  <header className="sheet-head"><h1>{p ? p.name : <Bone w="70%" h={30} />}</h1><p>{p ? life(p) : <Bone w={120} />}</p></header>
  {!p?.private && <div className="tabs"><button disabled>Overview</button><button disabled>Family</button><button disabled>History</button></div>}
  {(!p || p.image || p.description) && !p?.private && <div className="lead">{p?.image ? <Face p={p} size={124} /> : !p && <Bone w={124} h={150} />}<div>{p ? p.description && <p>{p.description.charAt(0).toUpperCase() + p.description.slice(1)}.</p> : <p><Bone w={130} /></p>}</div></div>}
  {!p?.private && <section><h2>Details</h2><dl className="facts">{['Born', 'Died', 'Occupation', 'Source'].map((t, i) => <div key={t}><dt>{t}</dt><dd><Bone w={[170, 150, 110, 130][i]} /></dd></div>)}</dl></section>}
  <section><h2>Relationship to another person</h2>{times(3, i => <RowBone key={i} i={i} />)}</section></Wait>
function Sheet({ p, tab, setTab, onEdit, onAdd, onConnect }: { p: Person; tab: Tab; setTab: (t: Tab) => void; onEdit: () => void; onAdd: (k: 'parent' | 'child' | 'spouse') => void; onConnect: (c: Card) => void }) {
  const f = p.family, count = f.parents.length + f.spouses.length + f.children.length + f.siblings.length
  const link = recordOf(p.source, p.extId), also = p.also?.filter(x => SOURCES[x.source]) ?? []
  const probable = [...f.parents, ...f.spouses, ...f.children].some(x => x.status === 'probable')
  const T = ({ k, children }: { k: Tab; children: React.ReactNode }) => <button role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{children}</button>
  return <>
    <header className="sheet-head"><h1>{p.name}</h1><p>{life(p)}</p></header>
    {!p.private && <div className="tabs" role="tablist"><T k="page">Overview</T><T k="family">Family{count ? <small>{count}</small> : null}</T><T k="history">History</T></div>}
    {tab === 'page' && <>
      {(p.image || p.description) && <div className="lead">{p.image && <Face p={p} size={124} />}<div>{p.description && <p>{p.description.charAt(0).toUpperCase() + p.description.slice(1)}.</p>}{p.wikiTitle && <a href={p.wikiTitle.startsWith('http') ? p.wikiTitle : `https://en.wikipedia.org/wiki/${encodeURIComponent(p.wikiTitle)}`} target="_blank" rel="noreferrer">Wikipedia article</a>}</div></div>}
      {p.private && <p>The name and details of this person are visible only to the contributor who added them. This applies to everyone who may be living and to others at the contributor’s request.</p>}
      {!p.private && <section><div className="head-row"><h2>Details</h2><button className="link" onClick={onEdit}>Edit</button></div>
        <dl className="facts"><F t="Born" v={[date(p.born), p.birthPlace].filter(Boolean).join(', ')} /><F t={p.living && !p.died ? 'Status' : 'Died'} v={p.died || p.deathPlace ? [date(p.died), p.deathPlace].filter(Boolean).join(', ') : p.living ? 'Possibly living' : ''} /><F t="Occupation" v={p.occupation ?? ''} />
          <div><dt>{also.length ? 'Sources' : 'Source'}</dt><dd>{p.cite && <>{/^https?:\/\/\S+$/.test(p.cite) ? <a href={p.cite} target="_blank" rel="noreferrer nofollow ugc">{p.cite.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}</a> : p.cite.includes(' | ') ? <ul className="cites">{p.cite.split(' | ').map(x => <li key={x}><Cite text={x} /></li>)}</ul> : <Cite text={p.cite} />}{p.cite.includes(' | ') ? '' : '. '}</>}{link ? <a href={link} target="_blank" rel="noreferrer">{sourceName(p.source)}</a> : `Added by ${sourceName(p.source)}`} ({SOURCES[p.source]?.license}){also.map(x => <span key={x.extId}>, <a href={recordOf(x.source, x.extId)!} target="_blank" rel="noreferrer">{sourceName(x.source)}</a> ({SOURCES[x.source].license})</span>)}</dd></div>
          <div><dt>Connected family</dt><dd>{p.partial ? <Bone w="9em" /> : p.component === 1 ? `${n(p.familySize)} people (the largest family)` : p.familySize > 1 ? `${plural(p.familySize, 'person', 'people')}, not connected to the largest family` : 'No recorded relatives'}{!p.partial && p.component === 1 && p.est != null && <Link className="in-diagram" to={`/?at=${p.id}`}>View position in the diagram</Link>}</dd></div></dl></section>}
      {!!p.flags.length && <section className="notice"><h2>Disputed link</h2>{p.flags.map(x => <p key={x.id}><Link to={`/person/${x.other.id}`}>{x.other.name}</Link> is recorded as a close relative, but the dates conflict. {x.reason}. The link is excluded from the tree until it is reviewed.</p>)}<Link to="/help?show=doubtful">Review disputed links</Link></section>}
      {!!p.matches && <section className="notice"><h2>Possible duplicate</h2><p>Another record may refer to the same person.</p><Link to={`/help?person=${p.id}`}>Compare the records</Link></section>}
      {!p.private && <section><h2>Relationship to another person</h2><Picker label={`Find the relationship between ${p.name} and another person`} placeholder="Search by name" onPick={onConnect} />
        {p.partial && <><p className="hint small">Nearest notable people</p>{[0, 1, 2].map(i => <RowBone key={i} i={i} />)}</>}{!!p.nearest.length && <><p className="hint small">Nearest notable people</p><ul className="near">{p.nearest.map(x => <li key={x.person.id}><Link to={`/connect?a=${p.id}&b=${x.person.id}`} className="row"><Face p={x.person} size={44} /><span className="row-text"><span className="row-name">{x.person.name}</span><span className="row-sub">{plural(x.steps, 'step')}</span></span></Link></li>)}</ul></>}</section>}
    </>}
    {tab === 'page' && <p className="ask-out"><Link to={`/contact?for=remove&person=${p.id}`}>Request removal</Link><Link to={`/contact?for=report&person=${p.id}`}>Report a problem</Link></p>}
    {tab === 'family' && <section>{!count && <p className="hint">No relatives are recorded.</p>}<div className="family"><Kin id="up" title="Parents" list={f.parents} /><Kin id="side" title={f.spouses.length === 1 ? 'Spouse' : 'Spouses'} list={f.spouses} /><Kin id="down" title="Children" list={f.children} /><Kin id="sib" title="Siblings" list={f.siblings} /></div>
      {probable && <p className="hint small">A dashed outline indicates a probable link, produced by automated record matching and not confirmed.</p>}
      <LinkSources list={[...f.parents, ...f.spouses, ...f.children]} />
      <h2 className="mt">Add a relative</h2><div className="add-rel"><button className="btn small quiet" onClick={() => onAdd('parent')}>Parent</button><button className="btn small quiet" onClick={() => onAdd('spouse')}>Spouse</button><button className="btn small quiet" onClick={() => onAdd('child')}>Child</button></div></section>}
    {tab === 'history' && <section><p className="hint small">Changes are listed with the name of the contributor who made them.</p><ChangeList path={`/person/${p.id}/history`} /></section>}
  </>
}
/** A citation, with its address behind the words when the record can be seen at Open Archives. */
function Cite({ text }: { text: string }) { const m = text.match(/^(.+), (https:\/\/(?:www\.openarchieven\.nl|d-nb\.info)\/[\w:\/-]+)$/); return m ? <a href={m[2]} target="_blank" rel="noreferrer">{m[1]}</a> : <>{text}</> }
/** The original record behind each relationship, where the source names it. Relatives in one record are listed together. */
function LinkSources({ list }: { list: Rel[] }) {
  const by = new Map<string, { names: string[]; source?: string }>(); for (const x of list) if (x.linkCite) { const e = by.get(x.linkCite) ?? { names: [], source: x.linkSource }; e.names.push(x.name); by.set(x.linkCite, e) }
  return by.size ? <><h2 className="mt">Sources of these relationships</h2><dl className="facts">{[...by].map(([cite, e]) => <div key={cite}><dt>{e.names.join(', ')}</dt><dd>{cite.split(' | ').map((x, i) => <span key={x}>{i ? '. ' : ''}<Cite text={x} /></span>)}. {SOURCES[e.source ?? ''] && <a href={SOURCES[e.source!].url} target="_blank" rel="noreferrer">{sourceName(e.source!)}</a>}</dd></div>)}</dl></> : null
}
const F = ({ t, v }: { t: string; v: string }) => (v ? <div><dt>{t}</dt><dd>{v}</dd></div> : null)
function Edit({ p, onClose }: { p: Person; onClose: () => void }) {
  const [v, set] = useState<Form>({ name: p.name, sex: p.sex, birthDate: dateText(p.born), deathDate: dateText(p.died), birthPlace: p.birthPlace ?? '', deathPlace: p.deathPlace ?? '', occupation: p.occupation ?? '', description: p.description === p.occupation ? '' : p.description ?? '' }), [note, setNote] = useState(''), [err, setErr] = useState(''), [show, setShow] = useState(false), [first] = useState(v)
  // a date that was already on record and hasn't been touched is never a reason to block the edit
  const wrong = Object.fromEntries(Object.entries(problems(v)).filter(([k]) => k === 'name' || v.birthDate !== first.birthDate || v.deathDate !== first.deathDate))
  return <Modal title={`Edit ${p.name}`} onClose={onClose}><form onSubmit={async e => { e.preventDefault(); setErr(''); if (Object.keys(wrong).length) { setShow(true); return focusProblem() } try { const sent = toBody(v) as any, ch = Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== (first as any)[k]).map(([k]) => [k, sent[k]])); await api(`/person/${p.id}`, { method: 'PATCH', body: { ...ch, note } }); client.invalidateQueries(); onClose() } catch (x) { setErr((x as Error).message) } }}>
    <Fields v={v} set={set} full show={show} wrong={wrong} /><label className="field wide"><span>Source</span><input value={note} onChange={e => setNote(e.target.value)} placeholder="Web address, record number or document" /></label>{err && <p className="error" role="alert">{err}</p>}<div className="actions"><button className="btn">Save</button><button type="button" className="link" onClick={onClose}>Cancel</button></div></form></Modal>
}
type Cand = { person: Card; place: string | null; score: number; why: { ok: boolean; text: string }[] }
export function Candidate({ c, yes, no }: { c: Cand; yes: () => void; no?: () => void }) {
  return <div className="cand"><Face p={c.person} size={48} /><div className="row-text"><Link to={`/person/${c.person.id}`} target="_blank" className="row-name">{c.person.name}</Link><span className="row-sub">{life(c.person)}{c.place ? `, ${c.place}` : ''}</span><ul className="why">{c.why.map(w => <li key={w.text} className={w.ok ? 'ok' : 'off'}>{w.text}</li>)}</ul></div><div className="cand-act"><button type="button" className="btn small" onClick={yes}>Same person</button>{no && <button type="button" className="link" onClick={no}>Different person</button>}</div></div>
}
export type { Cand }
function AddRelative({ p, kind, onClose }: { p: { id: number; name: string }; kind: 'parent' | 'child' | 'spouse'; onClose: () => void }) {
  const [v, set] = useState(blank()), [c, setC] = useState<Cand[] | null>(null), [err, setErr] = useState(''), [show, setShow] = useState(false)
  const save = async (existing?: number) => { setErr(''); try {
    const people = [{ key: 'p', existing: p.id }, existing ? { key: 'n', existing } : { key: 'n', ...toBody(v) }], links = [kind === 'parent' ? { type: 'P', a: 'n', b: 'p' } : kind === 'child' ? { type: 'P', a: 'p', b: 'n' } : { type: 'S', a: 'p', b: 'n' }]
    await api('/family', { body: { people, links } }); client.invalidateQueries(); onClose() } catch (x) { setErr((x as Error).message) } }
  return <Modal title={`Add a ${kind} of ${p.name}`} onClose={onClose}>
    {!c ? <><div className="field wide"><span>Existing entry</span><Picker label="Search existing entries" placeholder="Search by name" onPick={x => save(x.id)} /></div><p className="or">Or create a new entry</p>
      <form onSubmit={async e => { e.preventDefault(); setErr(''); if (Object.keys(problems(v)).length) { setShow(true); return focusProblem() } try { const r = await api<Cand[]>('/candidates', { body: toBody(v) }); r.length ? setC(r) : save() } catch (x) { setErr((x as Error).message) } }}><Fields v={v} set={set} auto={false} show={show} />{err && <p className="error" role="alert">{err}</p>}<div className="actions"><button className="btn">Add {kind}</button><button type="button" className="link" onClick={onClose}>Cancel</button></div></form></>
      : <><p>{v.name} may already have an entry. The following records are similar.</p>{c.map(x => <Candidate key={x.person.id} c={x} yes={() => save(x.person.id)} />)}{err && <p className="error" role="alert">{err}</p>}<div className="actions"><button className="btn quiet" onClick={() => save()}>Add as a new entry</button><button className="link" onClick={() => setC(null)}>Back</button></div></>}
  </Modal>
}
