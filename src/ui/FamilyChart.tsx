import { useEffect, useMemo, useRef, useState } from 'react'
import { around, CARD, layout } from '../../shared/layout.ts'
import { concealed, type Draft, type TreePerson } from '../../shared/tree.ts'
import { calm, n } from '../lib.ts'
import { Face } from './bits.tsx'
import { when } from './draft.ts'
const MAX = 80, PAD = 26
/** A whole family drawn by generation. With `others`, it is drawn exactly as everyone else would see it. */
export function FamilyChart({ tree, at, onPick, others, flag, small = 0.66 }: { /** The least it may shrink to fit its box. */ small?: number; tree: Draft; at?: string; onPick?: (k: string) => void; others?: boolean; flag?: (p: TreePerson) => string | undefined }) {
  const box = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0), start = at ?? tree.me ?? tree.people[0]?.key
  const big = tree.people.length > MAX, keys = useMemo(() => (big ? around(start, tree.links, MAX) : tree.people.map(p => p.key)), [tree.people.length, tree.links, big ? start : ''])
  const { spots, limbs, w, h } = useMemo(() => layout(keys, tree.links), [keys, tree.links]), by = useMemo(() => new Map(tree.people.map(p => [p.key, p])), [tree.people])
  useEffect(() => { const o = new ResizeObserver(e => setWidth(e[0].contentRect.width)); o.observe(box.current!); return () => o.disconnect() }, [])
  const z = Math.min(1, Math.max(small, (width - PAD * 2) / w)), W = w * z + PAD * 2, inset = Math.max(0, (width - W) / 2)
  useEffect(() => { const s = spots.find(s => s.key === start), el = box.current; if (!s || !el || !width) return; const x = s.x * z + PAD + inset, y = s.y * z + PAD, inX = x - 90 > el.scrollLeft && x + 90 < el.scrollLeft + el.clientWidth, inY = y - 40 > el.scrollTop && y + 40 < el.scrollTop + el.clientHeight; if (!inX || !inY) el.scrollTo({ left: x - el.clientWidth / 2, top: y - el.clientHeight / 2, behavior: calm() ? 'auto' : 'smooth' }) }, [start, width, keys])
  return <div className="fam"><div className="fam-scroll" ref={box} tabIndex={-1}><div style={{ width: Math.max(W, width), height: h * z + PAD * 2, position: 'relative' }}><div className="fam-world" style={{ width: w, height: h, transform: `translate(${PAD + inset}px,${PAD}px) scale(${z})` }}>
    <svg width={w} height={h} aria-hidden="true">{limbs.map(l => <path key={l.key} d={l.d} />)}</svg>
    {spots.map(s => { const p = by.get(s.key); if (!p) return null; const hid = others && concealed(p), f = others ? undefined : flag?.(p), T = onPick ? 'button' : 'div'
      return <T key={s.key} type={onPick ? 'button' : undefined} className={`fam-card ${hid ? 'priv' : ''} ${f ? 'check' : ''} ${p.existing ? 'joined' : ''}`} aria-pressed={onPick ? s.key === at : undefined} onClick={onPick ? () => onPick(s.key) : undefined} style={{ left: s.x - CARD.w / 2, top: s.y - CARD.h / 2, width: CARD.w, height: CARD.h }}>
        <Face p={{ image: null, sex: p.sex as any, private: !!hid, name: p.name || '?' }} size={36} /><span className="row-text"><span className="row-name">{hid ? 'Private person' : p.name || 'No name'}</span><span className="row-sub">{f ?? (hid ? 'Details hidden' : s.key === tree.me && !others ? 'You' : when(p))}</span></span></T> })}
  </div></div></div>{big && <p className="fam-note">The {n(keys.length)} people nearest to {others && concealed(by.get(start)!) ? 'the selected person' : by.get(start)?.name} are shown, of {n(tree.people.length)}.</p>}</div>
}
