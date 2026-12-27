/** Pieces of the pages made in advance. They are drawn once, when the site is built, so they hold no state. */
import type { ReactNode } from 'react'
import { CARD, layout } from '../../shared/layout.ts'
import { life, photo, year } from '../lib.ts'
import { initials } from '../ui/bits.tsx'
import type { Branch, Kinsman, Link, PersonPage, Route, Who } from './types.ts'
export const to = (p: Who) => p.page ?? `/person/${p.id}`
export const lived = (p: Who) => life({ ...p, living: false, private: false })
export const whose = (name: string) => `${name}’s`
export const Portrait = ({ p, size = 44, now }: { p: Who; size?: number; now?: boolean }) => <span className={`face ${p.image ? 'has-photo' : ''}`} style={{ width: size, height: size }}><span className="init" style={{ fontSize: size * 0.36 }} aria-hidden="true">{initials(p.name)}</span>{p.image && <img src={photo(p.image, size > 90 ? 500 : 120)} alt="" width={size} height={size} loading={now ? 'eager' : 'lazy'} />}</span>
export const Row = ({ p, note, size = 44 }: { p: Who; note?: ReactNode; size?: number }) => <a className="row" href={to(p)}><Portrait p={p} size={size} /><span className="row-text"><span className="row-name">{p.name}</span><span className="row-sub">{note ?? lived(p)}</span></span></a>
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
export const People = ({ list }: { list: Who[] }) => <ul className="kin">{list.map(p => <li key={p.id}><Row p={p} /></li>)}</ul>
export const Relatives = ({ list }: { list: Kinsman[] }) => <ul className="kin">{list.map(({ p, words }) => <li key={p.id}><Row p={p} note={<>{cap(words)}<br />{lived(p)}</>} /></li>)}</ul>
export const Links = ({ list, wide }: { list: Link[]; wide?: boolean }) => <ul className={`see-also ${wide ? 'wide' : ''}`}>{list.map(l => <li key={l.to}><a href={l.to}>{l.text}</a>{l.note && <span> {cap(l.note)}</span>}</li>)}</ul>
/** Grandparents, parents, marriages and children, drawn by generation. */
export function Chart({ chart, at }: { chart: PersonPage['chart']; at: number }) {
  const { spots, limbs, w, h } = layout(chart.people.map(p => String(p.id)), chart.links), by = new Map(chart.people.map(p => [String(p.id), p])), PAD = 20
  return <div className="fam static"><div className="fam-scroll" tabIndex={0} role="group" aria-label="Family tree. Scrolls horizontally."><div style={{ width: w + PAD * 2, height: h + PAD * 2, position: 'relative', margin: '0 auto' }}><div className="fam-world" style={{ width: w, height: h, transform: `translate(${PAD}px,${PAD}px)` }}>
    <svg width={w} height={h} aria-hidden="true">{limbs.map((l, i) => <path key={i} d={l.d} />)}</svg>
    {spots.map(s => { const p = by.get(s.key)!, me = p.id === at, T = me ? 'div' : 'a'; return <T key={s.key} href={me ? undefined : to(p)} className={`fam-card ${me ? 'me' : ''}`} style={{ left: s.x - CARD.w / 2, top: s.y - CARD.h / 2, width: CARD.w, height: CARD.h }}><Portrait p={p} size={36} /><span className="row-text"><span className="row-name">{p.name}</span><span className="row-sub">{lived(p)}</span></span></T> })}
  </div></div></div></div>
}
const LEVEL = ['Siblings', '1st cousins', '2nd cousins', '3rd cousins'], level = (i: number) => LEVEL[i] ?? `${i}${i % 100 > 10 && i % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][i % 10] ?? 'th'} cousins`
/** Two lines of descent side by side, from the shared ancestors at the top. */
export function Descent({ route: r, open = true }: { route: Route; open?: boolean }) {
  const straight = !r.left.length || !r.right.length, rows = Math.max(r.left.length, r.right.length), one = r.left.length ? r.left : r.right, end = straight ? one.length - 1 : -1
  const cell = (p: Who | undefined, last: boolean) => (p ? <a className={`step ${last ? 'end' : ''}`} href={to(p)}><Portrait p={p} size={last ? 56 : 40} /><span className="row-text"><span className="row-name">{p.name}</span><span className="row-sub">{lived(p)}</span></span></a> : null)
  return <div className={`descent ${straight ? 'one' : ''}`} data-open={open}>
    <div className="tops">{r.top.map(p => <a key={p.id} className="step top" href={to(p)}><Portrait p={p} size={56} /><span className="row-text"><span className="row-name">{p.name}</span><span className="row-sub">{lived(p)}</span></span></a>)}</div>
    <ol>{Array.from({ length: rows }, (_, i) => straight ? <li key={i} className="line">{cell(one[i], i === end)}</li> : <li key={i} className="line two"><span className={r.left[i] ? 'on' : ''}>{cell(r.left[i], i === r.left.length - 1)}</span><em>{r.left[i] && r.right[i] ? (/^half/.test(r.words) ? (i ? `Half ${level(i)}` : 'Half-siblings') : level(i)) : ''}</em><span className={r.right[i] ? 'on' : ''}>{cell(r.right[i], i === r.right.length - 1)}</span></li>)}</ol>
  </div>
}
/** A house or family, each generation set in from the one before. */
export const House = ({ b, top }: { b: Branch; top?: boolean }) => <li><div className="mem"><Portrait p={b.p} size={top ? 56 : 38} /><span className="row-text"><a className="row-name" href={to(b.p)}>{b.p.name}</a><span className="row-sub">{[lived(b.p), b.p.description].filter(Boolean).join(', ')}</span>{!!b.spouses.length && <span className="row-sub">Married {b.spouses.join('; ')}</span>}</span></div>{!!b.children.length && <ul>{b.children.map(c => <House key={c.p.id} b={c} />)}</ul>}</li>
export const span = (p: Who) => [year(p.born), year(p.died)].filter(Boolean).join('–')
