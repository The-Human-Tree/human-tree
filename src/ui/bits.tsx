import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Card } from '../../shared/types.ts'
import { Icon, IconButton } from './kit.tsx'
import { api, client, life, photo, photoFallback, dropToken, setToken, token, useDebounced, useApi } from '../lib.ts'

/** A person standing as the trunk of a round tree. Same drawing as public/favicon.svg. */
export const Logo = ({ size = 34 }: { size?: number }) => (
  <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><mask id="crown"><path fill="#fff" d="M0 0h32v32H0z"/><circle cx="16" cy="12.800" r="5.400"/><path d="M10.900 23.300a5.100 5.100 0 0 1 10.200 0V32H10.900z"/></mask><circle cx="16" cy="14" r="13.500" fill="#5dab3c" mask="url(#crown)"/><path fill="#17573a" d="M16 8.900a3.900 3.900 0 1 1 0 7.800 3.900 3.900 0 0 1 0-7.800zM12.400 21.800a3.600 3.600 0 0 1 7.200 0v9.700h-7.200z"/></svg>
)
export const initials = (name: string) => { const w = name.replace(/\(.*?\)/g, '').split(/\s+/).filter(x => /^\p{Lu}/u.test(x)); return ((w[0]?.[0] ?? name[0] ?? '') + (w.length > 1 ? w.at(-1)![0] : '')).toUpperCase() }
export function Face({ p, size = 44, now }: { p: Pick<Card, 'image' | 'sex' | 'private' | 'name'>; size?: number; /** Load at once, because it is seen first. */ now?: boolean }) {
  const el = useRef<HTMLImageElement>(null), [step, setStep] = useState(0), [ok, setOk] = useState(false), w = size > 90 ? 500 : 120
  useEffect(() => { setStep(0); setOk(!!el.current?.complete && !!el.current.naturalWidth) }, [p.image])
  return (
    <span className={`face ${ok ? 'has-photo' : ''}`} style={{ width: size, height: size }}>
      {!ok && <span className="init" style={{ fontSize: size * 0.36 }} aria-hidden="true">{p.private ? '?' : initials(p.name)}</span>}
      {p.image && step < 2 && <img ref={el} key={step + p.image} src={(step ? photoFallback : photo)(p.image, w)} alt="" loading={now ? 'eager' : 'lazy'} onLoad={() => setOk(true)} onError={() => setStep(step + 1)} />}
    </span>
  )
}
export function PersonRow({ p, note, to, onClick, right }: { p: Card; note?: ReactNode; to?: string; onClick?: () => void; right?: ReactNode }) {
  const inner = <><Face p={p} /><span className="row-text"><span className="row-name">{p.name}</span><span className="row-sub">{note ?? life(p)}</span></span>{right}</>
  return onClick ? <button type="button" className="row" onClick={onClick}>{inner}</button> : <Link className="row" to={to ?? `/person/${p.id}`}>{inner}</Link>
}
type Hit = Card & { place?: string | null }
export function Picker({ value, onPick, placeholder, label, autoFocus, big, onText }: { onText?: (t: string) => void; value?: Card | null; onPick: (p: Card) => void; placeholder: string; label: string; autoFocus?: boolean; big?: boolean }) {
  const [text, setText] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0), id = useId(), box = useRef<HTMLDivElement>(null), q = useDebounced(text.trim(), 140)
  const { data, isFetching, error } = useApi<Hit[]>(open && q.length > 1 ? `/search?q=${encodeURIComponent(q)}&limit=8` : null, { keep: true })
  const hits = q.length > 1 ? data ?? [] : [], settled = q === text.trim() && !isFetching, [eager, setEager] = useState(false)
  useEffect(() => setAt(0), [q])
  useEffect(() => { const f = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }; document.addEventListener('pointerdown', f); return () => document.removeEventListener('pointerdown', f) }, [])
  const [room, setRoom] = useState(430); useEffect(() => { if (open) setRoom(Math.max(190, Math.min(430, innerHeight - box.current!.getBoundingClientRect().bottom - 18))) }, [open, q])
  const choose = (h: Hit) => { onPick(h); setText(''); setOpen(false); box.current?.querySelector('input')?.blur() }
  useEffect(() => { if (eager && settled && open) { setEager(false); if (hits[0]) choose(hits[0]) } }, [eager, settled]) // Enter was pressed before the results came
  return (
    <div className={`picker ${big ? 'big' : ''}`} ref={box}>
      <Icon name="search" size={big ? 24 : 18} />
      <input role="combobox" aria-expanded={open && q.length > 1} aria-controls={id} aria-autocomplete="list" aria-label={label} aria-activedescendant={hits[at] ? `${id}-${at}` : undefined}
        placeholder={value?.name ?? placeholder} className={value && !open ? 'filled' : ''} value={open ? text : value ? value.name : text} autoFocus={autoFocus} autoComplete="off" spellCheck={false}
        onFocus={() => { setOpen(true); setText(''); onText?.('') }} onChange={e => { setText(e.target.value); onText?.(e.target.value); setOpen(true); setEager(false) }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt(a => Math.min(a + 1, hits.length - 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(a => Math.max(a - 1, 0)) }
          else if (e.key === 'Enter' && text.trim().length > 1) { e.preventDefault(); if (!settled) setEager(true); else if (hits[at]) choose(hits[at]) } else if (e.key === 'Escape') { setOpen(false); (e.target as HTMLElement).blur() } else if (e.key === 'Tab') setOpen(false)
        }} />
      {open && q.length > 1 && (
        <div className="menu" role="listbox" id={id} style={{ maxHeight: room }} onMouseDown={e => e.preventDefault()}>
          {hits.map((h, i) => (
            <button type="button" key={h.id} id={`${id}-${i}`} role="option" aria-selected={i === at} tabIndex={-1} className={`row ${i === at ? 'on' : ''}`} onPointerEnter={() => setAt(i)} onClick={() => choose(h)}>
              <Face p={h} size={38} /><span className="row-text"><span className="row-name">{h.name}</span><span className="row-sub">{[life(h), h.place && `born in ${h.place}`, !h.place && h.description].filter(Boolean).join(', ')}</span></span>
            </button>
          ))}
          {!hits.length && <p className="menu-note">{error ? (error as Error).message : isFetching || q !== text.trim() ? 'Searching…' : 'No results. A different spelling may be recorded.'}</p>}
        </div>
      )}
    </div>
  )
}
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); d.querySelector<HTMLElement>('.modal-in > :not(header) :is(input:not([type=radio]), select, textarea, button)')?.focus(); return () => d.close() }, [])
  return <dialog ref={ref} className="modal" onCancel={e => { e.preventDefault(); onClose() }} onMouseDown={e => { if (e.target === ref.current) onClose() }}><div className="modal-in"><header><h2>{title}</h2><IconButton icon="close" label="Close" tip="none" onClick={onClose} /></header>{children}</div></dialog>
}
/** Gives this browser a contributor record, or a public name if it had none. An unnamed record is enough to keep private trees. */
export async function sign(name?: string) {
  if (token() && !(await api('/me'))) dropToken() // the server no longer knows this browser
  if (!token()) setToken((await api('/contributor', { body: name ? { name } : { unnamed: true } })).token)
  else if (name) { await api('/contributor', { method: 'PATCH', body: { name } }); client.invalidateQueries({ queryKey: ['/me'] }) }
}
/** Runs an action once we know who is contributing, asking for a name the first time. */
export function useSigned(guess = '') {
  const [run, setRun] = useState<null | (() => void)>(null), [typed, setName] = useState<string | null>(null), name = typed ?? guess, [err, setErr] = useState('')
  const { data: me } = useApi<{ name: string } | null>('/me'), ask = (f: () => void) => (token() && (me === undefined || me?.name) ? f() : setRun(() => f))
  const dialog = run && (
    <Modal title="Contributor name" onClose={() => setRun(null)}>
      <form className="stack" onSubmit={async e => { e.preventDefault(); try { await sign(name); const f = run; setRun(null); f() } catch (x) { setErr((x as Error).message) } }}>
        <p>This name is shown publicly beside each edit. A pseudonym may be used.</p>
        <label className="field"><span>Name</span><input value={name} onChange={e => setName(e.target.value)} autoFocus maxLength={60} /></label>
        {err && <p className="error">{err}</p>}<div className="actions"><button className="btn" type="submit">Continue</button></div>
      </form>
    </Modal>
  )
  return { ask, dialog }
}
export const Err = ({ e }: { e: unknown }) => (e as any).status === 404 ? <div className="page narrow"><h1>Not found</h1><p className="intro">{(e as Error).message}.</p><p className="actions"><Link className="btn quiet" to="/">Main page</Link></p></div> : <div className="page narrow"><p className="error" role="alert">{(e as Error).message}</p><p className="actions"><button className="btn small quiet" onClick={() => client.refetchQueries({ type: 'active' })}>Try again</button></p></div>
/** Grey shapes in the places where content will appear, so that nothing moves when it does. */
export const Bone = ({ w, h = 14, round }: { w: number | string; h?: number; round?: boolean }) => <span className="bone" style={{ width: w, height: h, borderRadius: round ? '50%' : undefined }} />
export const RowBone = ({ i = 0 }: { i?: number }) => <span className="row"><Bone w={44} h={44} round /><span className="row-text bones"><Bone w={[150, 118, 172, 134][i % 4]} h={15} /><Bone w={92} h={12} /></span></span>
export const Wait = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`wait ${className}`} role="status" aria-label="Loading">{children}</div>
export const times = <T,>(x: number, f: (i: number) => T) => Array.from({ length: x }, (_, i) => f(i))
export const Busy = ({ what = 'Loading' }: { what?: string }) => <p className="busy" role="status">{what}…</p>
