import { useId, useState } from 'react'
import { readDate, yearOf } from '../../shared/dates.ts'
import { date } from '../lib.ts'
export type Form = { name: string; sex: string; birthDate: string; deathDate: string; birthPlace: string; deathPlace?: string; occupation?: string; description?: string; cite?: string; deceased?: boolean }
export const blank = (sex = 'U'): Form => ({ name: '', sex, birthDate: '', deathDate: '', birthPlace: '' })
export const isBlank = (v: Form) => !v.name.trim() && !v.birthDate.trim() && !v.deathDate.trim() && !v.birthPlace.trim()
/** A stored date as text that readDate() can read back. */
export const dateText = (v: string | null | undefined) => (v ? (/^\d{1,2}$/.test(v) ? `AD ${v}` : date(v)!) : '')
export type Problems = Partial<Record<'name' | 'birthDate' | 'deathDate', string>>
type Near = { name: string; year: number | null }
/** Everything wrong with a form, by field, so it can be shown where it was typed. */
export function problems(v: Form, near: { child?: Near; parents?: Near[] } = {}): Problems {
  const p: Problems = {}; if (!v.name.trim()) p.name = 'A full or partial name is required.'
  for (const k of ['birthDate', 'deathDate'] as const) { const r = readDate(v[k]); if (r.error) p[k] = r.error; else if (r.choices) p[k] = 'Select the intended date.' }
  const b = yearOf(readDate(v.birthDate).value), d = yearOf(readDate(v.deathDate).value)
  if (b != null && d != null && d < b) p.deathDate ??= 'The death date is before the birth date.'
  if (b != null && near.child?.year != null && near.child.year - b < 11) p.birthDate ??= `${b} is too late for a parent of ${near.child.name}, born ${near.child.year}.`
  if (b != null && near.child?.year != null && near.child.year - b > 100) p.birthDate ??= `${b} is too early for a parent of ${near.child.name}, born ${near.child.year}.`
  for (const x of near.parents ?? []) if (b != null && x.year != null && b - x.year < 11) p.birthDate ??= `${b} is too early for a child of ${x.name}, born ${x.year}.`
  return p
}
/** The form with its dates in stored form, ready to send. */
export const toBody = (v: Form) => ({ ...v, name: v.name.trim(), birthDate: readDate(v.birthDate).value ?? null, deathDate: readDate(v.deathDate).value ?? null })
export const focusProblem = () => requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
function DateField({ label, value, onChange, problem, show }: { label: string; value: string; onChange: (s: string) => void; problem?: string; show?: boolean }) {
  const [left, setLeft] = useState(!!value), id = useId(), r = readDate(value), wrong = problem && (show || left) ? problem : '', nice = r.value ? dateText(r.value) : ''
  return <div className={`field ${wrong ? 'wrong' : ''}`}><label htmlFor={id}>{label}</label>
    <input id={id} value={value} placeholder="Date or year" autoComplete="off" aria-invalid={!!wrong} aria-describedby={id + 'n'} onChange={e => { onChange(e.target.value); setLeft(false) }} onBlur={() => { setLeft(true); if (nice && nice !== value) onChange(nice) }} />
    <div id={id + 'n'} className="note" aria-live="polite">{r.choices ? <div className="which" role="group" aria-label="Select the intended date"><span>Day or month first?</span>{r.choices.map(c => <button type="button" key={c} onMouseDown={e => e.preventDefault()} onClick={() => { onChange(dateText(c)); setLeft(true) }}>{dateText(c)}</button>)}</div> : wrong ? wrong : nice && nice !== value ? nice : null}</div></div>
}
export function Fields({ v, set, full, more, self, sex = true, auto = true, show, wrong = problems(v), only, skip }: { /** Show just these fields, or all but these. */ only?: string[]; skip?: string[]; v: Form; set: (f: Form) => void; full?: boolean; /** Also place of death and occupation. */ more?: boolean; self?: boolean; sex?: boolean; auto?: boolean; show?: boolean; wrong?: Problems }) {
  const T = (k: keyof Form, label: string, hint?: string, wide?: boolean) => <label className={`field ${wide ? 'wide' : ''}`}><span>{label}</span><input value={(v[k] as string) ?? ''} placeholder={hint} onChange={e => set({ ...v, [k]: e.target.value })} /></label>
  const D = (k: 'birthDate' | 'deathDate', label: string) => <DateField label={label} value={v[k]} onChange={x => set({ ...v, [k]: x })} problem={wrong[k]} show={show} />, dead = !!v.deceased || !!v.deathDate, on = (k: string) => (only ? only.includes(k) : !skip?.includes(k))
  return <div className="fields">
    {on('name') && <div className={`field wide ${show && wrong.name ? 'wrong' : ''}`}><label><span>Full name</span><input value={v.name} placeholder="Name at birth, if known" autoComplete="off" autoFocus={auto} aria-invalid={!!(show && wrong.name)} onChange={e => set({ ...v, name: e.target.value })} /></label>{show && wrong.name && <div className="note">{wrong.name}</div>}</div>}
    {sex && on('sex') && <Choice label="Sex" value={v.sex} options={[['F', 'Female'], ['M', 'Male'], ['U', 'Unknown']]} onPick={x => set({ ...v, sex: x })} />}
    {on('birthDate') && D('birthDate', 'Born')}{on('birthPlace') && T('birthPlace', 'Birthplace', 'Town')}
    {!self && !full && !only && <Choice label="Status" value={dead ? 'D' : v.deceased === false ? 'L' : 'U'} options={[['L', 'Living'], ['D', 'Deceased'], ['U', 'Unknown']]} onPick={x => set({ ...v, deceased: x === 'D' ? true : x === 'L' ? false : undefined, deathDate: x === 'D' ? v.deathDate : '' })} />}
    {!self && (only || full || dead) && on('deathDate') && D('deathDate', 'Died')}{(only || full || (more && dead)) && on('deathPlace') && T('deathPlace', 'Place of death', 'Town')}
    {(only || full || more) && on('occupation') && T('occupation', 'Occupation', '', true)}{more && T('cite', 'Source', 'Document, web address or family knowledge', true)}{full && <label className="field wide"><span>Description</span><textarea rows={2} value={v.description ?? ''} onChange={e => set({ ...v, description: e.target.value })} /></label>}</div>
}
function Choice({ label, value, options, onPick }: { label: string; value: string; options: [string, string][]; onPick: (v: string) => void }) {
  const id = useId(); return <fieldset className="field wide choice"><legend>{label}</legend><div>{options.map(([k, l]) => <label key={k}><input type="radio" name={id} checked={value === k} onChange={() => onPick(k)} /><span>{l}</span></label>)}</div></fieldset>
}
