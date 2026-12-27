import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { n } from '../lib.ts'
export const EVER = 117e9, PRB = 'https://www.prb.org/articles/how-many-people-have-ever-lived-on-earth/'
const EACH = 1e7, ALL = EVER / EACH, EDGE = 14
/** Row lengths that leave no row unfinished. */
const WHOLE = Array.from({ length: ALL }, (_, i) => i + 1).filter(c => ALL % c === 0)
/** Everyone who has ever been born, at 10 million people to a dot. Dots fill in from the first as people are recorded. */
export function Scale({ people }: { people: number }) {
  const cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), full = people / EACH
  useEffect(() => {
    const draw = () => {
      const c = cv.current!, w = box.current!.clientWidth, h = box.current!.clientHeight, d = devicePixelRatio, g = c.getContext('2d')!, W = w - EDGE * 2, H = h - EDGE * 2,
        best = Math.sqrt((ALL * W) / H), cols = WHOLE.reduce((a, b) => (Math.abs(b - best) < Math.abs(a - best) ? b : a)), rows = ALL / cols, sx = W / cols, sy = H / rows, r = Math.min(sx, sy) * 0.32; c.width = w * d; c.height = h * d; g.scale(d, d)
      g.strokeStyle = '#9cc489'; g.fillStyle = '#b9d7a9'; g.lineWidth = 0.8
      for (let i = 0; i < ALL; i++) { const x = EDGE + ((i % cols) + 0.5) * sx, y = EDGE + (Math.floor(i / cols) + 0.5) * sy; g.beginPath(); g.arc(x, y, r, 0, 7); if (i < Math.floor(full)) { g.save(); g.fillStyle = '#2b35f5'; g.fill(); g.restore() } else if (r > 1.6) g.stroke(); else g.fill() }
    }
    const o = new ResizeObserver(draw); o.observe(box.current!); return () => o.disconnect()
  }, [full])
  // the first nine dots, seen through a lens
  const near = Array.from({ length: 9 }, (_, i) => ({ x: 46 + (i % 3) * 38, y: 46 + Math.floor(i / 3) * 38, part: i < 3 ? Math.max(0, Math.min(1, full - i)) : 0 }))
  return <section className="band scale"><div className="scale-words"><h2>Mapping all of humanity</h2><div><p>The goal of Human Tree is to map everyone who has ever lived, an estimated 117 billion people. So far, {n(people)} have been recorded, or about 1 in {n(Math.round(EVER / people / 100) * 100)}.</p><p className="actions"><Link className="btn" to="/add">Add your family</Link></p></div></div>
    <div className="scale-field" ref={box}><canvas ref={cv} role="img" aria-label={`A field of ${n(ALL)} dots, one for every 10 million people ever born. ${n(Math.floor(full))} ${Math.floor(full) === 1 ? 'is' : 'are'} filled in.`} />
      <svg className="scale-lens" viewBox="0 0 210 210" aria-hidden="true"><defs><clipPath id="lens"><circle cx="118" cy="118" r="80" /></clipPath></defs>
        <path d="M18 5 146 43M5 18 43 146" stroke="#2b35f5" strokeWidth="1.5" /><circle cx="11" cy="11" r="9.500" fill="none" stroke="#2b35f5" strokeWidth="1.5" />
        <circle cx="118" cy="118" r="80" fill="#fff" stroke="#2b35f5" strokeWidth="2" />
        <g clipPath="url(#lens)" transform="translate(0 0)">{near.map((p, i) => { const x = p.x + 34, y = p.y + 34, r = 13.5; return <g key={i}><circle cx={x} cy={y} r={r} fill="#fff" stroke={p.part ? '#2b35f5' : '#9cc489'} strokeWidth="2" />{p.part > 0 && <><clipPath id={`dot${i}`}><rect x={x - r} y={y + r - 2 * r * p.part} width={2 * r} height={2 * r} /></clipPath><circle cx={x} cy={y} r={r} fill="#2b35f5" clipPath={`url(#dot${i})`} /></>}</g> })}</g></svg>
      <span className="scale-tag so-far">{n(people)} recorded</span><span className="scale-tag goal">Goal: 117 billion</span></div>
    <p className="hint small">Each dot represents 10 million people. Estimate: <a href={PRB}>Population Reference Bureau</a>, 2022.</p></section>
}
