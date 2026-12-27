import { useEffect, useRef, useState } from 'react'
import { calm, n } from '../lib.ts'
import { yearAt } from '../ring/gl.ts'
import scale from '../start/scale.json'
import { IconButton } from './kit.tsx'
import { Rings, type Dial, type Dot } from './Rings.tsx'
const FROM = 0.25, TO = 1.02, PLACE: [number, number, number] = [0.5, 0.5, 0.475], years = scale.years as [number, number][]
/** People recorded as born by a year. Those without any date are counted only in the total. */
const born = (y: number) => { for (let i = 1; i < years.length; i++) if (y <= years[i][0]) { const [a, p] = years[i - 1], [b, q] = years[i]; return Math.round(p + ((y - a) / (b - a)) * (q - p)) } return years.at(-1)![1] }
/** The diagram on the main page, with controls to zoom it and to watch it grow. */
export function Explorer({ thread, total, find, onDrawn }: { thread: Dot[] | null; total: number; find: string; onDrawn: () => void }) {
  const dial = useRef<Dial>(null), [r, setR] = useState(TO), [on, setOn] = useState(false), [near, setNear] = useState(false), [hits, setHits] = useState<number | null>(null), all = r >= TO, y = Math.round(yearAt(r))
  const go = (v: number) => { setR(v); dial.current?.upto(v >= TO ? 1.1 : v) }
  useEffect(() => { if (!on) return; let raf = 0, last = performance.now(), v = r >= TO ? FROM : r; const f = (t: number) => { v = Math.min(TO, v + ((t - last) / 9000) * (TO - FROM)); last = t; go(v); if (v >= TO) setOn(false); else raf = requestAnimationFrame(f) }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf) }, [on])
  useEffect(() => { let live = true; const t = setTimeout(() => dial.current?.find(find).then(c => live && setHits(find.trim().length > 1 ? c : null)), find ? 180 : 0); return () => { live = false; clearTimeout(t) } }, [find])
  return <figure className="explorer">
    <div className="stage"><Rings explore thread={thread} place={PLACE} onDrawn={onDrawn} onZoom={setNear} dial={dial} />
      <div className="tools"><IconButton look="raised" tip="left" icon="plus" label="Zoom in" onClick={() => dial.current?.zoom(1.8)} /><IconButton look="raised" tip="left" icon="minus" label="Zoom out" disabled={!near} onClick={() => dial.current?.zoom(1 / 1.8)} />{near && <IconButton look="raised" tip="left" icon="fit" size={18} label="Show the whole tree" onClick={() => dial.current?.whole()} />}</div></div>
    <div className="years"><IconButton look="solid" tip="above" className="play" fill size={18} icon={on ? 'pause' : 'play'} label={on ? 'Pause' : 'Show growth by year of birth'} onClick={() => (calm() ? go(all ? FROM : TO) : setOn(!on))} />
      <input type="range" min={FROM} max={TO} step="0.001" value={r} onChange={e => { setOn(false); go(+e.target.value) }} aria-label="Year of birth" aria-valuetext={all ? 'All years' : `Up to ${y}`} style={{ '--at': `${((r - FROM) / (TO - FROM)) * 100}%` } as React.CSSProperties} />
      <output><b>{n(all ? total : born(y))}</b> {all ? 'people recorded so far' : `born by ${y}`}</output></div>
    <figcaption>{hits != null ? <>{n(hits)} of the {n(scale.shown)} people shown {hits === 1 ? 'matches' : 'match'} “{find.trim()}”.</> : <>Each point is one person, from a sample of {n(scale.shown)}. The earliest are at the center, and the lines lead to Charlemagne.</>}</figcaption>
  </figure>
}
