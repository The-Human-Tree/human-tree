import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Card } from '../../shared/types.ts'
import { life } from '../lib.ts'
import { Face } from './bits.tsx'
import { whose, word } from './Chain.tsx'
const DX = 82, FLAT = 148, DY = 142
/** The route drawn the way it runs through the tree: up to parents, down to children, across for marriages. */
export function Climb({ people, steps, mark }: { people: Card[]; steps: number[]; mark?: number }) {
  const { pts, w, h } = useMemo(() => {
    let x = 0, y = 0; const p = [[0, 0]]
    steps.forEach((s, i) => { const turn = i > 0 && ((s === 1 && steps[i - 1] === 2) || (s === 2 && steps[i - 1] === 1)); x += s > 2 ? FLAT : turn ? FLAT * 0.62 : DX; y += s === 1 ? -DY : s === 2 ? DY : 0; p.push([x, y]) })
    const top = Math.min(...p.map(q => q[1])); return { pts: p.map(q => [q[0] + 80, q[1] - top + 62]), w: x + 160, h: Math.max(...p.map(q => q[1])) - top + 176 }
  }, [steps])
  const box = useRef<HTMLDivElement>(null), [k, setK] = useState(1)
  useLayoutEffect(() => { const f = () => setK(Math.min(1, Math.max(0.68, box.current!.clientWidth / w))); f(); const o = new ResizeObserver(() => box.current && f()); o.observe(box.current!); return () => o.disconnect() }, [w])
  const path = pts.map(([x, y], i) => { if (!i) return `M${x} ${y}`; const [a, b] = pts[i - 1], my = (y + b) / 2; return y === b ? `C${a + 40} ${b - 16} ${x - 40} ${y - 16} ${x} ${y}` : `C${a} ${my} ${x} ${my} ${x} ${y}` }).join('')
  return <div className="climb" ref={box} tabIndex={0} aria-label="Path between the two people. Scrolls horizontally.">
    <div style={{ width: w * k, height: h * k, margin: '0 auto' }}><ol className="climb-in" style={{ width: w, height: h, transform: `scale(${k})` }}>
      <svg width={w} height={h} aria-hidden="true"><path d={path} pathLength={1} /></svg>
      {people.map((p, i) => <li key={i} style={{ left: pts[i][0], top: pts[i][1], animationDelay: `${Math.min(i * 45, 1100)}ms` }} className={`${i === 0 || i === people.length - 1 ? 'end' : ''} ${p.id === mark ? 'mark' : ''}`}>
        <Link to={`/person/${p.id}`}><Face p={p} size={i === 0 || i === people.length - 1 ? 72 : 52} /><span className="tag-label">{i > 0 && <em>{whose(people[i - 1].sex)} {word(steps[i - 1], p.sex)}</em>}<b>{p.name}</b><small>{p.id === mark ? 'Common ancestor, ' : ''}{life(p).replace('Lived around', 'c.').replace('Details hidden', 'Possibly living')}</small></span></Link></li>)}
    </ol></div></div>
}
