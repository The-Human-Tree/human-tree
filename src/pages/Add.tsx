import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import type { Draft } from '../../shared/tree.ts'
import type { Card } from '../../shared/types.ts'
import { gedText, parseGedcom } from '../../shared/gedcom.ts'
import { readFamily } from '../../shared/incoming.ts'
import { ADD } from '../../shared/prompts.ts'
import { CopyButton } from '../ui/AskAI.tsx'
import { Mark } from '../ui/brands.tsx'
import { lines, plural, useApi, useTitle } from '../lib.ts'
import { Bone, Face, Wait } from '../ui/bits.tsx'
import { Icon, IconButton } from '../ui/kit.tsx'
import { ByHand, DRAFT } from '../ui/ByHand.tsx'
import { Done, Share, type Out } from '../ui/Share.tsx'
import { Review, type Doc } from '../ui/Review.tsx'
import { arrived, asTyped, codeOf, keepDraft, loadDraft, received } from '../ui/draft.ts'
import { HOME } from '../start/paths.ts'
import { SAMPLE, SAMPLE_DOC } from '../sample.ts'
type Picked = Doc & { id: number; data: string; send: string }
// The steps are kept in the address, so the browser's Back button moves between them.
export default function Add() {
  const [q, setQ] = useSearchParams(), nav = useNavigate(), step = q.get('step'), id = Number(q.get('tree')) || undefined, sample = q.has('sample'), additions = q.has('more')
  const [tree, setTree] = useState<Draft | null>(() => (sample ? structuredClone(SAMPLE) : loadDraft(id))), [docs, setDocs] = useState<Doc[]>(sample ? [SAMPLE_DOC] : []), [out, setOut] = useState<Out | null>(null), { data: me, isPending } = useApi<{ name: string; mePerson: number | null } | null>('/me')
  const title = step === 'share' ? (additions ? 'Add to your public tree' : 'What this tree shows') : step === 'check' ? 'Check the tree' : step === 'hand' ? 'Enter a family by hand' : step === 'paste' ? 'Paste a family tree' : 'Add a family tree'; useTitle(title)
  useEffect(() => { if (sample && !tree?.sample) { setTree(structuredClone(SAMPLE)); setDocs([SAMPLE_DOC]) } else if (!sample && tree?.sample) { setTree(loadDraft(id)); setDocs([]) } }, [sample])
  useEffect(() => { window.scrollTo(0, 0) }, [step])
  const to = (s: string, extra: Record<string, string> = {}) => setQ({ step: s, ...(sample ? { sample: '1' } : {}), ...(id ? { tree: String(id) } : {}), ...extra })
  const change = (d: Draft) => { setTree(d); if (!d.sample) keepDraft(d, id) }
  const begin = (d: Draft, from: Doc[]) => { setTree(d); setDocs(from); keepDraft(d); setQ({ step: 'check' }) }
  const [notes, setNotes] = useState<string[]>([]), sent = codeOf(useLocation().hash)
  const forget = (d: Draft | null) => { if (d?.sent) received(d.sent, 'DELETE').catch(() => {}) } // it also expires by itself
  const finish = () => { if (tree?.sample) return; forget(tree); keepDraft(null, id); if (q.get('from') === 'hand') localStorage.removeItem(DRAFT) }
  if (out) return <div className="page add"><Done {...out} again={out.tree && q.get('from') === 'hand' ? () => { setOut(null); setTree(null); setQ({ step: 'hand' }) } : undefined} /></div>
  if (sent) return <div className="page add"><Arrival key={sent} code={sent} onOpen={d => { setNotes([]); begin(d, []) }} /></div>
  const working = tree && (step === 'check' || step === 'share')
  return <div className="page add">
    {(working || step === 'hand') && <ol className="trail" aria-label="Progress">{['Add', 'Check', 'Find relatives'].map((t, i) => { const now = step === 'share' ? 2 : step === 'check' ? 1 : 0; return <li key={t} className={i < now ? 'past' : ''} aria-current={i === now ? 'step' : undefined}>{t}</li> })}</ol>}
    <h1>{title}</h1>
    {step === 'hand' ? <><p className="intro">Begin with yourself.</p>{isPending ? <Wait><Bone w="100%" h={360} /></Wait> : <ByHand start={me?.mePerson ?? null} onReady={(d, a) => { setTree(d); setDocs([]); keepDraft(d); setQ({ step: 'share', from: 'hand', ...(a ? { more: '1' } : {}) }) }} />}</>
      : working && step === 'check' ? <>{tree.sample ? <p className="intro">A fictional family, read from one handwritten page.</p> : <p className="intro">{tree.sent ? 'This tree was prepared by an AI assistant. ' : ''}Nothing has been saved or published.</p>}{!!notes.length && <details className="left-out"><summary>{plural(notes.length, 'detail')} could not be read</summary><ul>{notes.map(x => <li key={x}>{x}</li>)}</ul></details>}<Review tree={tree} set={change} docs={docs} onNext={() => to('share')} /></>
      : working ? <><Share key={String(tree.sample)} onAdd={() => to('check')} tree={tree} set={change} id={id} additions={additions} start={q.get('way') === 'public' ? 'public' : undefined} onSaved={k => { finish(); nav(`/family/${k}`) }} onPublished={o => { finish(); setOut(o); window.scrollTo(0, 0) }} /></>
      : step === 'paste' ? <Paste onTree={(d, left) => { setNotes(left); begin(d, []) }} />
      : <><Gives /><Start draft={tree && !tree.sample ? tree : null} onResume={() => to('check')} onDrop={() => { forget(tree); keepDraft(null, id); setTree(null) }} onTree={(d, f) => { setNotes([]); begin(d, f) }} /></>}</div>
}
/** Shrinks a photograph and leaves behind everything but the picture, including the place it was taken. */
async function photo(f: Blob & { name?: string }, side = 2400, quality = 0.88): Promise<string> {
  const b = await createImageBitmap(f).catch(() => { throw new Error(`${f.name ?? 'A photograph'} could not be opened by this browser. Save it as a JPEG or PNG file and try again.`) }), z = Math.min(1, side / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * z); c.height = Math.round(b.height * z)
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); b.close(); return c.toDataURL('image/jpeg', quality)
}
/** Makes photographs smaller, a step at a time, until everything can be sent together. */
async function fit(files: Picked[], max: number) {
  const total = (l: Picked[]) => l.reduce((s, f) => s + f.data.length, 0)
  for (const [side, quality] of [[2000, 0.82], [1700, 0.78], [1450, 0.72]]) { if (total(files) <= max) break; files = await Promise.all(files.map(async f => (f.type.startsWith('image/') ? { ...f, data: (await photo(await (await fetch(f.url!)).blob(), side, quality)).split(',')[1] } : f))) }
  if (total(files) > max) throw new Error('These documents are too large to read together. Remove some and read them separately.')
  return files
}
const base64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(new Error(`${f.name} could not be opened.`)); r.readAsDataURL(f) })
/** Opens the link that a person's AI gave them. */
function Arrival({ code, onOpen }: { code: string; onOpen: (d: Draft) => void }) {
  const [state, set] = useState<{ tree?: Draft; mine?: Draft; err?: string }>({}), nav = useNavigate()
  useEffect(() => { let on = true; received(code).then((d: Draft) => { if (!on) return; const tree = arrived(d, code), mine = loadDraft(), same = JSON.stringify(mine && [mine.title, mine.people, mine.links]) === JSON.stringify([tree.title, tree.people, tree.links]); if (!mine || same) onOpen(tree); else set({ tree, mine }) }, e => { if (!on) return; const mine = loadDraft(); if (mine?.sent === code) onOpen(mine); else set({ err: (e as Error).message }) }); return () => { on = false } }, [code])
  const { tree, mine, err } = state, count = (d: Draft) => plural(d.people.length, 'person', 'people')
  if (err) return <><h1>This link can’t be opened</h1><p className="intro">{err}</p><p className="actions"><button className="btn" onClick={() => nav('/add')}>Add a family tree</button></p></>
  if (!tree || !mine) return <Wait><h1>Opening the tree</h1><p className="intro"><Bone w={280} /></p><div className="arrival-bone"><Bone w="100%" h={340} /></div></Wait>
  const again = mine.sent === code
  return <><h1>{again ? 'Which version should be used?' : 'Another tree is not saved yet'}</h1><p className="intro">{again ? 'This tree was opened here before and changed, and the assistant’s version is different.' : 'Opening the new tree replaces the unsaved one in this browser.'}</p>
    <div className="which-tree">{[{ d: tree, t: again ? 'From the assistant' : 'New tree' }, { d: mine, t: again ? 'With your changes' : 'Unsaved tree' }].map(({ d, t }, i) => <div key={t}><small>{t}</small><b>{d.title}</b><span>{count(d)}</span><button className={`btn ${i ? 'quiet' : ''}`} onClick={() => onOpen(d)}>{i ? 'Continue with this one' : 'Open this tree'}</button></div>)}</div></>
}
/** For an assistant that can't send the tree itself. */
function Paste({ onTree }: { onTree: (d: Draft, notes: string[]) => void }) {
  const [text, setText] = useState(''), [err, setErr] = useState('')
  return <form className="paste" onSubmit={e => { e.preventDefault(); try { const { tree, notes } = readFamily(text); onTree(arrived(tree), notes) } catch (x) { setErr((x as Error).message) } }}>
    <p className="intro">Paste the block of text that the assistant wrote.</p>
    <label className="field told"><span>Family data</span><textarea autoFocus rows={12} value={text} spellCheck={false} onChange={e => { setText(e.target.value); setErr('') }} placeholder={'{ "title": "Berg family", "people": [ … ] }'} /></label>
    {err && <p className="error" role="alert">{err}</p>}
    <div className="actions"><button className="btn" disabled={!text.trim()}>Continue</button><Link to="/ai">Get the prompt</Link></div></form>
}
/** What a family gets for being added, with people it could turn out to be related to. */
function Gives() {
  const { data } = useApi<(Card & { ext: string })[]>(HOME.known), faces = ['Q692', 'Q9682', 'Q5582', 'Q1035', 'Q36153'].map(x => data?.find(p => p.ext === x)).filter(p => !!p)
  return <div className="gives"><div aria-hidden="true">{faces.map(p => <Face key={p.id} p={p} size={52} />)}</div><p>Find notable relatives, earlier ancestors and shared birthdays.</p></div>
}
let made = 0
function Start({ draft, onResume, onDrop, onTree }: { draft: Draft | null; onResume: () => void; onDrop: () => void; onTree: (d: Draft, docs: Doc[]) => void }) {
  const { data: set } = useApi<{ ready: boolean; max: number }>('/read'), { data: trees } = useApi<{ id: number }[]>('/trees'), [files, setFiles] = useState<Picked[]>([]), [text, setText] = useState(''), [err, setErr] = useState(''), [over, setOver] = useState(false), [found, setFound] = useState<string[] | null>(null), [opening, setOpening] = useState(false), [telling, setTelling] = useState(false), stop = useRef<AbortController>(null), pick = useRef<HTMLInputElement>(null)
  const off = set?.ready === false
  useEffect(() => () => stop.current?.abort(), [])
  const take = async (list: Iterable<File>) => { setErr(''); setOpening(true); try { for (const f of list) {
    if (/\.(ged|gedcom)$/i.test(f.name)) { const g = parseGedcom(gedText(await f.arrayBuffer())); return onTree(asTyped({ title: f.name.replace(/\.\w+$/, ''), people: g.people.map(({ birthYear, deathYear, ...p }: any) => ({ ...p, deceased: p.deceased || undefined })), links: g.links }), []) }
    if (/\.json$/i.test(f.name)) return onTree(arrived(readFamily(await f.text()).tree), [])
    if (off) throw new Error(`${f.name} is not a GEDCOM file.`)
    const base = { id: ++made, name: f.name }
    if (f.type === 'application/pdf') { const data = await base64(f); setFiles(x => [...x, { ...base, type: f.type, send: f.type, data, url: URL.createObjectURL(f) }]) }
    else if (f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name)) { const url = await photo(f); setFiles(x => [...x, { ...base, type: 'image/jpeg', send: 'image/jpeg', data: url.split(',')[1], url }]) }
    else if (f.type.startsWith('text/') || /\.(txt|md|csv)$/i.test(f.name)) { const t = await f.text(); setFiles(x => [...x, { ...base, type: 'text/plain', send: 'text/plain', data: t, text: t }]) }
    else throw new Error(`${f.name} is not a supported type. ${/\.docx?$/i.test(f.name) ? 'Save the document as a PDF and try again.' : 'Photographs, PDF, text and GEDCOM files can be read.'}`) } } catch (e) { setErr((e as Error).message) } finally { setOpening(false); if (pick.current) pick.current.value = '' } }
  const read = async () => { setErr(''); setFound([]); stop.current = new AbortController(); let tree: Draft | null = null
    try { await lines('/read', { files: (await fit(files, set?.max ?? 4e6)).map(f => ({ name: f.name, type: f.send, data: f.data })), text }, x => (x.tree ? (tree = x.tree) : setFound(l => [...(l ?? []), x.found])), stop.current.signal); if (!tree) throw new Error('Reading stopped before it was finished. Try again.'); onTree(tree, [...files, ...(text.trim() ? [{ name: 'Your text', type: 'text/plain', text }] : [])]) }
    catch (e) { if ((e as Error).name !== 'AbortError') setErr((e as Error).message) } setFound(null) }
  if (found) return <div className="reading" role="status"><div className="reading-docs">{files.slice(0, 3).map(f => (f.type.startsWith('image/') ? <img key={f.id} src={f.url} alt="" /> : <span key={f.id} className="sheet-icon">{f.name}</span>))}{!files.length && <span className="sheet-icon">{text.slice(0, 160)}</span>}</div>
    <div><h2>{found.length ? `${plural(found.length, 'person', 'people')} found` : 'Reading'}</h2><p className="hint">This can take up to a minute.</p><ul className="names">{found.map((x, i) => <li key={i}>{x}</li>)}</ul><button className="link" onClick={() => stop.current?.abort()}>Cancel</button></div></div>
  const go = files.length > 0 || !!text.trim()
  return <>
    {draft && <p className="resume"><span><b>{draft.title}</b>, {plural(draft.people.length, 'person', 'people')}, not saved</span><button className="btn small" onClick={onResume}>Continue</button><button className="link" onClick={onDrop}>Discard</button></p>}
    <div className="start">
      {telling ? <label className="field told"><span>Describe the family</span><textarea autoFocus rows={7} value={text} onChange={e => setText(e.target.value)} placeholder="My father, Erik Berg, was born in Bergen in 1931. His parents were Olav Berg and Marit Dahl, who married in 1928." /></label>
        : <div className={`drop ${over ? 'over' : ''} ${files.length ? 'has' : 'pick-way'}`} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); take(e.dataTransfer.files) }}>
          <input ref={pick} id="files" type="file" multiple={!off} accept={(off ? '' : 'image/*,.heic,.heif,application/pdf,text/plain,.txt,.md,.csv,') + '.ged,.gedcom,.json'} onChange={e => e.target.files && take([...e.target.files])} />
          {files.length ? <ul className="picked">{files.map(f => <li key={f.id}>{f.type.startsWith('image/') ? <img src={f.url} alt="" /> : <span className="sheet-icon">{f.type === 'application/pdf' ? 'PDF' : f.text?.slice(0, 90)}</span>}<small>{f.name}</small><IconButton icon="close" size={16} look="raised" tip="none" className="x" label={`Remove ${f.name}`} onClick={() => setFiles(files.filter(x => x.id !== f.id))} /></li>)}<li><label htmlFor="files" className="more-files"><span><Icon name="plus" size={18} />Add</span></label></li></ul>
            : <ul className="three">
              <li><div className="pic"><Mark of="claude" size={46} /><Mark of="chatgpt" size={46} /></div><h2>Use Claude or ChatGPT</h2><p>From your notes and documents</p><CopyButton text={ADD} label="Copy prompt" className="btn" /><span className="links"><Link to="/add?step=paste">Paste result</Link><Link to="/ai">How it works</Link></span></li>
              <li><div className="pic"><Start4 /></div><h2>Enter by hand</h2><p>Begin with yourself</p><Link className="btn" to="/add?step=hand">Begin</Link><Link to="/add?sample=1&step=check">View a sample</Link></li>
              <li><div className="pic"><Papers /></div><h2>{off ? 'Open a GEDCOM file' : 'Add documents'}</h2><p>{off ? 'From a family tree program' : 'Photos, PDF, text or GEDCOM'}</p><label htmlFor="files" className="btn">{opening ? 'Opening…' : off ? 'Select file' : 'Select files'}</label>{!off && <button className="link" onClick={() => setTelling(true)}>Describe in words</button>}</li></ul>}</div>}
      {err && <p className="error" role="alert">{err}</p>}
      {go && <button className="btn create" disabled={off || opening} onClick={read}>Create tree</button>}
      {off ? <p className="handled">Nothing is published until you choose to.</p>
        : <details className="handled"><summary>{telling ? 'Text is' : 'Documents are'} read by Anthropic’s AI and not kept by Human Tree. <u>Details</u></summary><ul><li>Anthropic normally deletes documents within 30 days and does not train its models on them.</li><li>Photo location and camera details are removed before sending.</li><li>GEDCOM files are not sent.</li><li>Nothing is published until you choose to.</li></ul></details>}
      {telling && <p className="yours"><button className="link" onClick={() => { setTelling(false); setText('') }}>Use another way</button></p>}
      {!!trees?.length && <p className="yours"><Link to="/family">Your saved trees ({trees.length})</Link></p>}
    </div></>
}
/** The first people in a tree: someone and their parents. */
const Start4 = () => <svg className="papers" width="132" height="92" viewBox="0 0 132 92" aria-hidden="true"><path d="M36 30v14h60V30M66 44v14" fill="none" stroke="#5dab3c" strokeWidth="2.500" strokeLinecap="round" strokeLinejoin="round" /><g fill="#fff" stroke="#17573a" strokeWidth="2.500"><rect x="12" y="8" width="48" height="22" rx="6" /><rect x="72" y="8" width="48" height="22" rx="6" /></g><rect x="38" y="58" width="56" height="26" rx="6" fill="#17573a" /><path d="M22 19h28M82 19h28" stroke="#9dc09c" strokeWidth="2.500" strokeLinecap="round" /><path d="M50 71h32" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" /></svg>
const Papers = () => <svg className="papers" width="132" height="92" viewBox="0 0 132 92" aria-hidden="true"><g fill="#fff" stroke="#17573a" strokeWidth="2.500"><path d="M25 20l40-9 14 62-40 9z" /><path d="M67 12l42 6-9 63-42-6z" /></g><g fill="none" stroke="#5dab3c" strokeWidth="2.500" strokeLinecap="round"><path d="M87 44v-9M87 44c-9 0-11 3-11 10M86 44c9 0 10 3 9 12" /></g><g fill="#5dab3c"><circle cx="88" cy="31" r="5" /><circle cx="76" cy="58" r="5" /><circle cx="94" cy="61" r="5" /></g><path d="M34 32l24-5M36 41l20-4.500M38 50l16-3.500" stroke="#9dc09c" strokeWidth="2.500" strokeLinecap="round" /></svg>
