import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Card, Person } from '../../shared/types.ts'
import { api, calm, life, plural, year } from '../lib.ts'
import { Busy, Face } from './bits.tsx'
import { blank, Fields, focusProblem, isBlank, problems, toBody, type Form } from './form.tsx'
import type { Draft } from '../../shared/tree.ts'
import { readDate, yearOf } from '../../shared/dates.ts'
import { Candidate, type Cand } from '../pages/Person.tsx'
// Boxes are numbered the way genealogists do it: 1 is you, a person's father is 2n and mother 2n+1.
const NAME = (i: number) => { if (i === 1) return 'You'; const g = Math.floor(Math.log2(i)), s = i % 2 ? 'mother' : 'father'; if (g === 1) return s[0].toUpperCase() + s.slice(1); const side = (i >> (g - 1)) & 1 ? 'Mother’s' : 'Father’s'; return g === 2 ? `${side} ${s}` : `${side} ${(i >> 1) & 1 ? 'mother’s' : 'father’s'} ${s}` }
/** known: already recorded, filled in from the tree. no: the details for which every suggested match was turned down. */
type Slot = { form: Form; existing?: Card; known?: boolean; no?: string }
type Slots = Record<number, Slot>
export const DRAFT = 'human-tree-draft'
const LAST = 15
const fresh = (i: number) => blank(i === 1 ? 'U' : i % 2 ? 'F' : 'M')
const sig = (f: Form) => JSON.stringify([f.name.trim(), f.birthDate.trim(), f.deathDate.trim(), f.birthPlace.trim()])
const label = (s: Slot) => s.existing?.name ?? s.form.name.trim()
const born = (s: Slot) => (s.existing ? yearOf(s.existing.born) : yearOf(readDate(s.form.birthDate).value))
/** Fills in recorded parents above a box, so nobody retypes what the tree already has. */
async function ancestors(i: number, id: number, into: Slots = {}): Promise<Slots> {
  if (i * 2 > LAST) return into
  const p = await api<Person>(`/person/${id}`)
  await Promise.all(p.family.parents.slice(0, 2).map((x, k, all) => { const at = i * 2 + (x.sex === 'F' ? 1 : x.sex === 'M' ? 0 : all[1 - k]?.sex === 'M' || (k && all[0].sex !== 'F') ? 1 : 0); into[at] = { form: fresh(at), existing: x, known: true }; return ancestors(at, x.id, into) }))
  return into
}
const above = (i: number): number[] => (i * 2 > LAST ? [] : [i * 2, i * 2 + 1].flatMap(k => [k, ...above(k)]))
/** Entry by hand, one box at a time. The finished tree goes to the same choice between private and public as any other. */
export function ByHand({ start, onReady }: { start: number | null; onReady: (d: Draft, additions: boolean) => void }) {
  const [slots, setSlots] = useState<Slots>(() => { try { return JSON.parse(localStorage.getItem(DRAFT) ?? '{}') } catch { return {} } })
  const [cur, setCur] = useState(1), [ready, setReady] = useState(!start), [skipped, setSkipped] = useState<number[]>([]), [show, setShow] = useState<number[]>([]), [ask1, setAsk1] = useState(false)
  const [found, setFound] = useState<Record<string, Cand[]>>({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false), panel = useRef<HTMLElement>(null), scroller = useRef<HTMLDivElement>(null)
  const has = (i: number) => !!slots[i] && (!!slots[i].existing || !isBlank(slots[i].form)), can = (i: number) => i === 1 || has(i) || (has(i >> 1) && !!label(slots[i >> 1]))
  const filled = Object.keys(slots).map(Number).filter(has).sort((a, b) => a - b), mine = filled.filter(i => !slots[i].known), added = mine.filter(i => !slots[i].existing)
  const near = (i: number) => { const c = slots[i >> 1]; return { child: i > 1 && has(i >> 1) ? { name: label(c), year: born(c) } : undefined } }
  const wrong = (i: number) => (!has(i) || slots[i].existing ? {} : problems(slots[i].form, near(i)))
  const matches = (i: number) => { const s = slots[i]; return i > 1 && s && !s.existing && s.no !== sig(s.form) ? found[sig(s.form)] ?? [] : [] }
  const next = (s = skipped, from = slots) => Array.from({ length: LAST }, (_, k) => k + 1).find(i => i !== cur && !s.includes(i) && i <= (deep > 3 || i < 8 ? LAST : 7) && !(from[i] && (from[i].existing || !isBlank(from[i].form))) && can(i))
  const deep = Math.max(3, Math.min(4, ...[Math.max(1, ...[...filled, cur].map(i => Math.floor(Math.log2(i)) + (has(i) ? 2 : 1)))]))
  // Saved on every keystroke, so closing the page loses nothing. What the tree already holds is loaded afresh instead.
  const change = (f: (x: Slots) => Slots) => setSlots(x => { const y = f(x), keep = Object.fromEntries(Object.entries(y).filter(([, s]) => !s.known && (s.existing || !isBlank(s.form)))); Object.keys(keep).length ? localStorage.setItem(DRAFT, JSON.stringify(keep)) : localStorage.removeItem(DRAFT); return y })
  useEffect(() => { if (!start) return; let on = true; (async () => { const p = await api<Person>(`/person/${start}`), up = await ancestors(1, start); if (!on) return; const all: Slots = { ...up, 1: { form: fresh(1), existing: p, known: true } }; setSlots(x => ({ ...x, ...all })); setCur(Array.from({ length: LAST - 1 }, (_, k) => k + 2).find(i => !all[i] && all[i >> 1]) ?? 1) })().catch(e => on && setErr((e as Error).message)).finally(() => on && setReady(true)); return () => { on = false } }, [start])
  const look = async (f: Form) => { const k = sig(f); if (found[k]) return found[k]; const r = f.name.trim().includes(' ') ? await api<Cand[]>('/candidates', { body: toBody(f) }) : []; setFound(x => ({ ...x, [k]: r })); return r }
  const typing = slots[cur], key = typing && !typing.existing && cur > 1 && !Object.keys(wrong(cur)).length ? sig(typing.form) : ''
  useEffect(() => { if (!key) return; const t = setTimeout(() => { look(typing!.form).catch(() => {}) }, 450); return () => clearTimeout(t) }, [key])
  const go = (i: number) => { setCur(i); setAsk1(false); if (innerWidth < 1040) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' })) }
  /** Checks one box: true when nothing is left to fix or answer in it. */
  const settled = async (i: number) => { if (Object.keys(wrong(i)).length) { setShow(x => [...x, i]); go(i); focusProblem(); return false } const s = slots[i]; if (i > 1 && s && !s.existing && !isBlank(s.form) && s.no !== sig(s.form) && (await look(s.form)).length) { if (i !== cur) go(i); setAsk1(true); return false } return true }
  const forward = async (e?: React.FormEvent) => { e?.preventDefault(); if (!has(cur)) { setShow(x => [...x, cur]); return focusProblem() } setBusy(true); setErr(''); try { if (await settled(cur)) { const n = next(); if (n) go(n) } } catch (x) { setErr((x as Error).message) } setBusy(false) }
  const accept = async (i: number, p: Card) => { change(x => ({ ...x, [i]: { ...x[i], existing: p } })); setAsk1(false); try { const up = await ancestors(i, p.id); change(x => ({ ...up, ...x })) } catch { /* the match still stands without them */ } }
  const clear = (i: number) => { change(x => { const y = { ...x }; for (const k of [i, ...above(i)]) if (k === i || y[k]?.known || !x[i]?.existing) delete y[k]; return y }); setShow(x => x.filter(k => k !== i)) }
  const submit = async () => { setErr(''); setBusy(true); try { for (const i of mine) if (!(await settled(i))) return } catch (e) { return setErr((e as Error).message) } finally { setBusy(false) }
    const links: Draft['links'] = []; for (const i of filled) if (i > 1 && has(i >> 1)) { if (!slots[i].known || !slots[i >> 1].known) links.push({ type: 'P', a: String(i), b: String(i >> 1) }); if (i % 2 === 0 && has(i + 1) && !(slots[i].existing && slots[i + 1].existing)) links.push({ type: 'S', a: String(i), b: String(i + 1) }) }
    const used = new Set(links.flatMap(l => [l.a, l.b])), people = filled.filter(i => !slots[i].known || used.has(String(i))).map(i => { const { form, existing: e, no } = slots[i]; return { key: String(i), ...(e ? { name: e.name, sex: e.sex, birthDate: e.born ?? '', deathDate: e.died ?? '', existing: e.id, hide: !!e.masked } : { ...form, no: !!no }) } })
    onReady({ title: `${label(slots[1]) || 'My'}${label(slots[1]) ? '’s' : ''} family`, people, links, me: '1' }, !!start) }
  // keep the selected box in view when the tree is wider than the screen
  useEffect(() => { const el = scroller.current, b = el?.querySelector('[aria-pressed=true]')?.getBoundingClientRect(); if (el && b) el.scrollLeft += b.left + b.width / 2 - el.getBoundingClientRect().left - el.clientWidth / 2 }, [cur, deep, ready])
  if (!ready) return <Busy />
  const rows: number[][] = []; for (let g = deep - 1; g >= 0; g--) rows.push(Array.from({ length: 2 ** g }, (_, k) => 2 ** g + k))
  const s = slots[cur], n = next(), list = matches(cur), todo = mine.filter(i => i !== cur && (Object.keys(wrong(i)).length || matches(i).length))
  const box = (i: number) => { const x = has(i) ? slots[i] : undefined, c = x?.existing, w = i !== cur && x ? ({ name: 'Name required', birthDate: 'Check birth date', deathDate: 'Check death date' } as Record<string, string>)[Object.keys(wrong(i))[0]] : undefined, m = matches(i).length
    return <button className={`slot ${x ? 'full' : ''} ${c ? 'joined' : ''} ${w ? 'wrong' : ''}`} aria-pressed={cur === i} disabled={!can(i)} title={can(i) ? undefined : `Requires an entry for: ${NAME(i >> 1)}`} onClick={() => go(i)}>{x ? <><Face p={c ?? { image: null, sex: x.form.sex as any, private: false, name: x.form.name }} size={40} /><span className="row-text"><span className="row-name">{label(x) || NAME(i)}</span><span className="row-sub">{w ?? (m ? plural(m, 'possible match', 'possible matches') : c ? (x.known ? life(c) : 'Matched') : readDate(x.form.birthDate).value ? `Born ${year(readDate(x.form.birthDate).value)}` : NAME(i))}</span></span></> : <span className="slot-name">{NAME(i)}</span>}</button> }
  return <div className="adder"><div className="adder-tree"><div className="ped-scroll" ref={scroller}><div className={`ped d${deep}`}>{rows.map((r, k) => <div className="ped-row" key={k} style={{ gridTemplateColumns: `repeat(${r.length}, minmax(0, 1fr))` }}>{r.map(i => <div className={`ped-cell ${i > 1 ? (i % 2 ? 'r' : 'l') : 'me'} ${has(i) ? 'has' : ''}`} key={i}>{box(i)}</div>)}</div>)}</div></div>
    <div className="add-bar">{mine.length ? <><div><p>{plural(added.length, 'new entry', 'new entries')}{mine.length > added.length ? `, ${mine.length - added.length} matched` : ''}. Nothing is saved or published yet.</p>{todo.map(i => <p key={i}><button className="link" onClick={() => { setShow(x => [...x, i]); go(i) }}>Review {label(slots[i]) || NAME(i).toLowerCase()}</button></p>)}</div><button className="btn" disabled={busy} onClick={submit}>{busy ? 'Working…' : 'Continue'}</button></> : <p>Entries are kept in this browser until they are submitted.</p>}</div>{err && <p className="error" role="alert">{err}</p>}</div>
    <section className="adder-panel" ref={panel} aria-label={NAME(cur)}><header><h2>{NAME(cur)}</h2>{cur > 1 && has(cur >> 1) && <p>{cur % 2 ? 'Mother' : 'Father'} of {label(slots[cur >> 1])}</p>}</header>
      {s?.existing ? <div className="adder-known"><Face p={s.existing} size={72} /><div><b>{s.existing.name}</b><span className="row-sub">{life(s.existing)}</span><Link to={`/person/${s.existing.id}`}>View entry</Link></div>
          <div className="actions">{n && <button className="btn" autoFocus onClick={() => go(n)}>Next: {NAME(n).toLowerCase()}</button>}{!s.known && <button className="link" onClick={() => change(x => { const y: Slots = { ...x, [cur]: { form: x[cur].form, no: sig(x[cur].form) } }; for (const k of above(cur)) if (y[k]?.known) delete y[k]; return y })}>Undo match</button>}</div></div>
        : <form onSubmit={forward} noValidate><Fields key={cur} v={s?.form ?? fresh(cur)} set={f => change(x => ({ ...x, [cur]: { ...x[cur], form: f } }))} self={cur === 1} sex={cur === 1} auto={!matchMedia('(pointer: coarse)').matches} show={show.includes(cur)} wrong={problems(s?.form ?? fresh(cur), near(cur))} />
          {!!list.length && <div className={`adder-match ${ask1 ? 'nudge' : ''}`} role={ask1 ? 'alert' : undefined}><h3>Possible existing {list.length === 1 ? 'entry' : 'entries'}</h3>{ask1 && <p>Select an answer to continue.</p>}{list.slice(0, 3).map(c => <Candidate key={c.person.id} c={c} yes={() => accept(cur, c.person)} />)}<button type="button" className="btn small quiet" onClick={() => { change(x => ({ ...x, [cur]: { ...x[cur], no: sig(x[cur].form) } })); setAsk1(false) }}>None of these</button></div>}
          <div className="actions">{(n || !has(cur)) && <button className="btn quiet" disabled={busy}>{n ? `Next: ${NAME(n).toLowerCase()}` : 'Next'}</button>}{has(cur) ? <button type="button" className="link" onClick={() => clear(cur)}>Clear</button> : cur > 1 && n ? <button type="button" className="link" onClick={() => { setSkipped([...skipped, cur]); go(n) }}>Skip</button> : null}</div></form>}</section></div>
}
