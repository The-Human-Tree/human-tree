import { useEffect, useRef, useState } from 'react'
import { calm, plural } from '../lib.ts'
import { kin, loops, type Draft, type TreePerson } from '../../shared/tree.ts'
import { Icon, IconButton } from './kit.tsx'
import { FamilyChart } from './FamilyChart.tsx'
import { Fields, focusProblem, type Form } from './form.tsx'
import { FIELD, form, SHORT, wrongs } from './draft.ts'
/** A document held in this browser while the tree is being checked. */
export type Doc = { name: string; type: string; url?: string; text?: string }
const need = (d: Draft, p: TreePerson) => Object.keys(wrongs(d, p))[0] ?? p.unsure?.[0]?.field
export function Review({ tree, set, docs, onNext, next = 'Continue' }: { tree: Draft; set: (d: Draft) => void; docs: Doc[]; onNext: () => void; next?: string }) {
  const todo = tree.people.filter(p => need(tree, p)), [at, setAt] = useState(() => (todo[0] ?? tree.people.find(p => p.key === tree.me) ?? tree.people[0]).key), [show, setShow] = useState(false), panel = useRef<HTMLElement>(null)
  const p = tree.people.find(x => x.key === at) ?? tree.people[0], k = kin(tree, p.key), name = (x: string) => tree.people.find(y => y.key === x)?.name || 'No name', wrong = wrongs(tree, p), rest = todo.filter(x => x.key !== p.key)
  const go = (x: string, bad = false) => { setAt(x); setShow(bad); if (innerWidth < 1040) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' })) }
  const put = (f: Form) => { set({ ...tree, people: tree.people.map(x => (x.key === p.key ? { ...x, ...f } : x)) }) }
  const doubts = p.unsure?.map(u => u.field as string).filter(f => f !== 'relatives') ?? []
  const settle = () => { const t = { ...tree, people: tree.people.map(x => (x.key === p.key ? { ...x, unsure: [] } : x)) }; if (Object.keys(wrong).length) { setShow(true); return focusProblem() } set(t); if (rest[0]) go(rest[0].key) }
  const link = (kind: 'parent' | 'spouse' | 'child', to: string, people = tree.people) => { const l = kind === 'parent' ? { type: 'P' as const, a: to, b: p.key } : kind === 'child' ? { type: 'P' as const, a: p.key, b: to } : { type: 'S' as const, a: p.key, b: to }; set({ ...tree, people, links: [...tree.links, l] }) }
  const add = (kind: 'parent' | 'spouse' | 'child') => { const key = 'n' + Math.random().toString(36).slice(2, 9), first = k.parents[0] ? tree.people.find(x => x.key === k.parents[0])?.sex : ''; const sex = kind === 'parent' ? (first === 'M' ? 'F' : first === 'F' ? 'M' : 'U') : kind === 'spouse' ? (p.sex === 'M' ? 'F' : p.sex === 'F' ? 'M' : 'U') : 'U'; link(kind, key, [...tree.people, { key, name: '', sex }]); go(key) }
  const remove = () => { const people = tree.people.filter(x => x.key !== p.key); set({ ...tree, people, links: tree.links.filter(l => l.a !== p.key && l.b !== p.key), me: tree.me === p.key ? undefined : tree.me }); go(k.children[0] ?? k.spouses[0] ?? k.parents[0] ?? people[0].key) }
  const forward = () => { const bad = tree.people.find(x => Object.keys(wrongs(tree, x)).length); if (bad) { go(bad.key, true); return focusProblem() } onNext() }
  const free = (kind: string) => (tree.people.length > 300 ? [] : tree.people).filter(x => x.key !== p.key && !k.parents.includes(x.key) && !k.children.includes(x.key) && !k.spouses.includes(x.key) && (kind === 'parent' ? k.parents.length < 2 && !loops(tree.links, x.key, p.key) : kind === 'child' ? kin(tree, x.key).parents.length < 2 && !loops(tree.links, p.key, x.key) : true))
  return <div className="adder review"><div className="adder-tree">
      <FamilyChart tree={tree} at={p.key} onPick={x => go(x)} flag={x => { const f = need(tree, x); return f && SHORT[f] }} />
      <div className="add-bar"><div><p>{plural(tree.people.length, 'person', 'people')}. {todo.length ? `${plural(todo.length, 'entry has', 'entries have')} details to check.` : 'All details have been checked.'}</p>{tree.unread && <p>Not read: {tree.unread}</p>}</div><button className="btn" onClick={forward}>{next}</button></div></div>
    <section className="adder-panel" ref={panel} aria-label={p.name || 'New person'}>
      <header className="head-row"><h2>{p.name || 'New person'}</h2>{rest.length > 0 && <button className="link" onClick={() => go(rest[0].key)}>Next to check ({rest.length})</button>}</header>
      {(!!p.unsure?.length || p.source) && <Origin p={p} docs={docs} onChecked={settle} next={rest.length > 0}>{doubts.length > 0 && <Fields key={p.key} v={form(p)} set={put} only={doubts} auto={false} show wrong={wrong} />}</Origin>}
      <Fields key={p.key} v={form(p)} set={put} more auto={false} show={show} wrong={wrong} skip={doubts} />
      <div className="kinship"><h3>Relatives</h3><ul>{([['parent', k.parents], ['spouse', k.spouses], ['child', k.children]] as const).flatMap(([t, l]) => l.map(x => <li key={t + x}><span>{t[0].toUpperCase() + t.slice(1)}</span><button className="link" onClick={() => go(x)}>{name(x)}</button><IconButton icon="close" size={16} tip="none" className="x" label={`Unlink ${name(x)}`} onClick={() => set({ ...tree, links: tree.links.filter(l => !(t === 'spouse' ? l.type === 'S' && ((l.a === p.key && l.b === x) || (l.b === p.key && l.a === x)) : l.type === 'P' && (t === 'parent' ? l.a === x && l.b === p.key : l.a === p.key && l.b === x))) })} /></li>))}</ul>
        <div className="add-rel">{(['parent', 'spouse', 'child'] as const).map(t => (t === 'parent' && k.parents.length > 1 ? null : <Adder key={t} kind={t} list={free(t)} onNew={() => add(t)} onOld={x => link(t, x)} />))}</div></div>
      <div className="actions"><label className="check"><input type="checkbox" checked={tree.me === p.key} onChange={e => set({ ...tree, me: e.target.checked ? p.key : undefined })} />This is me</label>{tree.people.length > 1 && <button className="link danger" onClick={remove}>Remove</button>}</div>
    </section></div>
}
function Adder({ kind, list, onNew, onOld }: { kind: string; list: TreePerson[]; onNew: () => void; onOld: (k: string) => void }) {
  const Name = kind[0].toUpperCase() + kind.slice(1), some = list.filter(x => x.name).slice(0, 300)
  if (!some.length) return <button className="btn small quiet" onClick={onNew}><Icon name="plus" size={16} />{Name}</button>
  return <label className="btn small quiet pick"><Icon name="plus" size={16} />{Name}<select aria-label={`Add a ${kind}`} value="" onChange={e => (e.target.value === '+' ? onNew() : onOld(e.target.value))}><option value="" disabled>Add a {kind}</option><option value="+">New person</option><optgroup label="Already in this tree">{some.map(x => <option key={x.key} value={x.key}>{x.name}{x.birthDate ? `, born ${x.birthDate}` : ''}</option>)}</optgroup></select></label>
}
/** The words in the document beside the details read from them. */
function Origin({ p, docs, onChecked, next, children }: { children?: React.ReactNode; p: TreePerson; docs: Doc[]; onChecked: () => void; next: boolean }) {
  const doc = p.source && docs[p.source.file], [open, setOpen] = useState(!!p.unsure?.length), [large, setLarge] = useState(false), q = p.source?.quote
  useEffect(() => setOpen(!!p.unsure?.length), [p.key])
  const mark = (t: string) => { const i = q ? t.toLowerCase().indexOf(q.toLowerCase().replace(/…$/, '')) : -1; return i < 0 ? t : <>{t.slice(0, i)}<mark ref={e => { if (e?.parentElement) e.parentElement.scrollTop = e.offsetTop - e.parentElement.offsetTop - 30 }}>{t.slice(i, i + q!.length)}</mark>{t.slice(i + q!.length)}</> }
  return <div className={`origin ${p.unsure?.length ? 'doubt' : ''}`}>
    {!!p.unsure?.length && <ul>{p.unsure.map(u => <li key={u.field + u.why}><b>{FIELD[u.field]}.</b> {u.why}.</li>)}</ul>}
    {q && <blockquote>“{q}”</blockquote>}
    {doc && open && (doc.url && doc.type.startsWith('image/') ? <button type="button" className={`origin-img ${large ? 'large' : ''}`} onClick={() => setLarge(!large)} title={large ? 'Fit to width' : 'Enlarge'}><img src={doc.url} alt={`Document: ${doc.name}`} /></button> : doc.url ? <iframe title={doc.name} src={`${doc.url}#page=${p.source?.page ?? 1}&toolbar=0`} /> : <pre>{mark(doc.text ?? '')}</pre>)}
    {children}<div className="actions">{!!p.unsure?.length && <button type="button" className="btn small" onClick={onChecked}>{next ? 'Correct, next' : 'Correct'}</button>}{doc && <button type="button" className="link" onClick={() => setOpen(!open)}>{open ? 'Hide document' : 'Show document'}</button>}</div></div>
}
