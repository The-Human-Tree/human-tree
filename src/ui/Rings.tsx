import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { Link, useNavigate } from 'react-router'
import type { Card } from '../../shared/types.ts'
import { api, calm, life, plural } from '../lib.ts'
import { painter, radius, turn } from '../ring/gl.ts'
import { loadShape, loadWho, type Shape, type Who } from '../ring/load.ts'
import scale from '../start/scale.json'
import poster from '../ring/poster.webp'
import { Face } from './bits.tsx'
import { IconButton } from './kit.tsx'

export type Dot = { id: number; angle: number; est: number | null; name: string; private?: boolean }
export type Dial = { zoom: (by: number) => void; whole: () => void; upto: (r: number) => void; find: (text: string) => Promise<number> }
type Pt = readonly [number, number]
type At = { a: number; r: number }
const MARKS = [1000, 1500, 1700, 1800, 1900, 2000], FONT = '"Atkinson Hyperlegible Next Variable", sans-serif', FULL = 1.1, NOTABLE = scale.notable as [number, string][]
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const ease = (k: number) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3

/**
 * The tree from above. Every point is a person, and following the lines inward leads to Charlemagne.
 * With `explore`, the diagram can be turned, zoomed and pointed at. Without `spin`, it is only a picture with a mark on it.
 */
export function Rings({ thread, place = [0.5, 0.5, 0.46], className = '', spin = true, explore, onDrawn, onZoom, dial }: { thread?: Dot[] | null; place?: [number, number, number]; className?: string; spin?: boolean; explore?: boolean; onDrawn?: () => void; onZoom?: (near: boolean) => void; dial?: Ref<Dial> }) {
  const wrap = useRef<HTMLDivElement>(null), gl = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null), nav = useNavigate()
  const [data, setData] = useState<Shape | null>(null), [ready, setReady] = useState(false), [tip, setTip] = useState<{ x: number; y: number; i: number } | null>(null), [pin, setPin] = useState<number | null>(null), [cards, setCards] = useState(new Map<number, Card>()), [who, setWho] = useState<Who | null>(null)
  const live = useRef({ w: 0, h: 0, rot: 0, k: 1, x: 0, y: 0, to: { k: 1, x: 0, y: 0 }, upto: FULL, wave: 9, waveAt: 0, thread: null as Dot[] | null, start: 0, done: false, hover: -1, hoverAt: 0, pin: -1, found: null as number[] | null, dirty: true, near: false }).current
  const now = useRef({ data, who, onDrawn, onZoom, place }); now.current = { data, who, onDrawn, onZoom, place }
  const names = async () => { const w = now.current.who ?? (await loadWho()); if (w) setWho(w); return w }
  useEffect(() => { let on = true; if (spin) loadShape().then(d => on && setData(d)); return () => { on = false } }, [spin])
  useEffect(() => { if (!explore || !data || !matchMedia('(hover:hover)').matches) return; const t = setTimeout(names, 1200); return () => clearTimeout(t) }, [explore, data])
  useEffect(() => { live.thread = thread?.filter(d => d.angle >= 0 && d.est != null) ?? null; live.start = performance.now(); live.done = false; live.dirty = true }, [thread])
  useEffect(() => { live.pin = pin ?? -1; live.dirty = true }, [pin])

  // where things are on the screen
  const lens = () => { const [cx, cy, r] = now.current.place, R = Math.min(live.w, live.h) * r; return { cx: cx * live.w, cy: cy * live.h, R } }
  const xy = (a: number, r: number): Pt => { const { cx, cy, R } = lens(), t = (a + live.rot) * Math.PI * 2; return [cx + (r * Math.cos(t) - live.x) * R * live.k, cy + (r * Math.sin(t) - live.y) * R * live.k] }
  const inside = ([x, y]: Pt, edge = 0) => { const { cx, cy, R } = lens(); return Math.hypot(x - cx, y - cy) < R * 1.03 - edge }
  const aim = (k: number, x = live.to.x, y = live.to.y) => { k = Math.min(40, Math.max(1, k)); const m = Math.max(0, 1 - 0.75 / k), d = Math.hypot(x, y) || 1, s = k === 1 ? 0 : Math.min(1, m / d); live.to = { k, x: x * s, y: y * s }; live.dirty = true; if (live.near !== k > 1) { live.near = k > 1; now.current.onZoom?.(k > 1) } }
  const goTo = (i: number, k = 7) => { const s = now.current.data!, t = (s.angle[i] + live.rot) * Math.PI * 2, r = radius(s.est[i]); aim(Math.max(k, live.to.k), r * Math.cos(t), r * Math.sin(t)) }
  const card = async (i: number) => { const w = await names(), id = w?.ids[i]; if (!id || cards.has(i)) return; const [p] = await api<Card[]>(`/cards?ids=${id}`).catch(() => []); if (p) setCards(m => new Map(m).set(i, p)) }
  useImperativeHandle(dial, () => ({
    zoom: by => aim(live.to.k * by), whole: () => { setPin(null); aim(1, 0, 0) }, upto: r => { live.upto = r; live.dirty = true },
    find: async text => { const q = plain(text.trim()); if (q.length < 2) { live.found = null; live.dirty = true; return 0 } const w = await names(); if (!w) return 0; const l: number[] = []; low ??= w.names.map(x => ' ' + plain(x).replace(/[^\p{L}\p{N}]+/gu, ' ')); low.forEach((x, i) => { if (x.includes(' ' + q)) l.push(i) }); live.found = l; live.dirty = true; return l.length },
  }), [])

  useEffect(() => {
    const cv = gl.current, ov = over.current!, x = ov.getContext('2d')!, l = live, quiet = calm(), draw = cv && data ? painter(cv, data) : null
    let raf = 0, last = performance.now(), seen = true, labels: { i: number; name: string }[] = [], labelled = 0
    if (draw && explore && !quiet) l.waveAt = last + 250
    /** Short steps follow the branch. A step to a distant branch bends in toward the middle, never around the rim. */
    const steer = (a: At, b: At, f: number): Pt => {
      const d = turn(a.a, b.a), far = Math.abs(d); if (far < 0.03) return xy(a.a + d * f, a.r + (b.r - a.r) * f)
      const pull = 1 - Math.min(0.72, 0.25 + far * 1.5), p = xy(a.a, a.r), q = xy(a.a + d * 0.12, a.r * pull), r = xy(b.a - d * 0.12, b.r * pull), s = xy(b.a, b.r), g = 1 - f, m = (k: 0 | 1) => g ** 3 * p[k] + 3 * g * g * f * q[k] + 3 * g * f * f * r[k] + f ** 3 * s[k]
      return [m(0), m(1)]
    }
    const route = (t: At[], upto: number) => {
      const path = () => { x.beginPath(); for (let i = 0; i < t.length - 1 && i < upto; i++) { const end = Math.min(1, upto - i), S = Math.abs(turn(t[i].a, t[i + 1].a)) < 0.03 ? 4 : 40; for (let s = 0; s <= S; s++) { const q = steer(t[i], t[i + 1], (s / S) * end); i + s ? x.lineTo(...q) : x.moveTo(...q) } } x.stroke() }
      x.lineJoin = 'round'; x.lineCap = 'round'; x.lineWidth = 5.5; x.strokeStyle = 'rgba(255,255,255,.85)'; path(); x.lineWidth = 2.2; x.strokeStyle = '#2b35f5'; path()
      let px = -99, py = -99
      for (let i = 0; i <= Math.floor(upto + 0.001) && i < t.length; i++) { const [a, b] = xy(t[i].a, t[i].r), end = i === 0 || i === t.length - 1; if (!end && Math.hypot(a - px, b - py) < 9) continue; px = a; py = b; x.beginPath(); x.arc(a, b, end ? 6.5 : 2.8, 0, 7); x.fillStyle = end ? '#2b35f5' : '#fff'; x.fill(); x.lineWidth = end ? 2.5 : 1.6; x.strokeStyle = end ? '#fff' : '#2b35f5'; x.stroke() }
    }
    type Box = [number, number, number, number]
    const tag = (name: string, p: Pt, other?: Pt): Box | null => { if (!name || !inside(p, -4)) return null; x.font = `600 15px ${FONT}`; const w = x.measureText(name).width + 18, below = !!other && Math.abs(other[0] - p[0]) < (w + 200) / 2 && Math.abs(other[1] - p[1]) < 60 && p[1] > other[1], bx = Math.max(6, Math.min(l.w - w - 6, p[0] - w / 2)), by = Math.max(4, below ? p[1] + 14 : p[1] - 42); x.fillStyle = '#2b35f5'; x.beginPath(); x.roundRect(bx, by, w, 28, 5); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'left'; x.fillText(name, bx + 9, by + 19); return [bx, by, w, 28] }
    const chain = (i: number) => { const s = data!, t: At[] = []; for (let j = i, c = 0; c < 200; c++) { t.push({ a: s.angle[j], r: radius(s.est[j]) }); if (!j) break; j = s.up[j] } return t }
    const overlay = (t: number) => {
      const { cx, cy, R } = lens(), small = R < 150, zoomed = l.k > 1.02
      x.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); x.clearRect(0, 0, l.w, l.h); x.save()
      if (zoomed) { x.beginPath(); x.arc(cx, cy, R * 1.04, 0, 7); x.lineWidth = 1.5; x.strokeStyle = '#a9cf98'; x.stroke(); x.clip() }
      const [mx, my] = xy(0, 0); x.lineWidth = 1
      for (const y of MARKS) { x.strokeStyle = 'rgba(20,80,45,.13)'; x.beginPath(); x.arc(mx, my, radius(y) * R * l.k, 0, 7); x.stroke() }
      if (l.upto < 1.03) { x.strokeStyle = '#17573a'; x.lineWidth = 1.6; x.beginPath(); x.arc(mx, my, l.upto * R * l.k, 0, 7); x.stroke() }
      const boxes: Box[] = [], hit = (b: Box) => boxes.some(o => b[0] < o[0] + o[2] + 6 && o[0] < b[0] + b[2] + 6 && b[1] < o[1] + o[3] + 3 && o[1] < b[1] + b[3] + 3)
      const years = () => { if (small) return; x.font = `500 12px ${FONT}`; x.textAlign = 'center'; for (const y of MARKS) { const p: Pt = [mx, my - radius(y) * R * l.k]; if (p[1] < 8 || !inside(p, zoomed ? 14 : -20)) continue; const w = x.measureText(String(y)).width + 10; x.fillStyle = '#e9f5e0'; x.fillRect(p[0] - w / 2, p[1] - 7, w, 14); x.fillStyle = '#3f6a50'; x.fillText(String(y), p[0], p[1] + 4); boxes.push([p[0] - w / 2, p[1] - 7, w, 14]) } }
      if (explore && R < 230) boxes.push([l.w - 48, 0, 48, zoomed ? 150 : 98])
      if (l.found && data) { x.fillStyle = '#2b35f5'; x.strokeStyle = '#fff'; x.lineWidth = 1.2; for (const i of l.found) { const r = radius(data.est[i]); if (r > l.upto) continue; const p = xy(data.angle[i], r); x.beginPath(); x.arc(p[0], p[1], l.found.length > 400 ? 2.8 : 4, 0, 7); x.stroke(); x.fill() } }
      const at = l.hover >= 0 ? l.hover : l.pin, tagged = at < 0 && !!l.thread?.length && !l.found && !zoomed && l.upto >= 1.03
      if (at >= 0 && data) {
        const c = chain(at), k = quiet ? 1 : ease((t - l.hoverAt) / 650); route(c, k * (c.length - 1)); years(); const end = xy(c[c.length - 1].a, c[c.length - 1].r), from = xy(c[0].a, c[0].r); boxes.push([from[0] - 80, from[1] - 60, 160, 72])
        if (at && k > 0.9) { const b = tag('Charlemagne', end, from); b && boxes.push(b) }
      } else if (tagged && l.thread) {
        const r = l.thread.map(d => ({ a: d.angle, r: radius(d.est!) })), steps = r.length - 1, k = quiet ? 1 : Math.min(1, (t - l.start) / Math.min(5200, 900 + steps * 170)); route(r, (1 - (1 - k) ** 2) * steps); years()
        const a = xy(r[0].a, r[0].r), b = xy(r[steps].a, r[steps].r); for (const q of [tag(l.thread[0].name, a, k === 1 && steps ? b : undefined), k === 1 && steps ? tag(l.thread[steps].name, b, a) : null]) q && boxes.push(q); boxes.push([a[0] - 12, a[1] - 12, 24, 24], [b[0] - 12, b[1] - 12, 24, 24])
        if (k === 1 && !l.done) { l.done = true; now.current.onDrawn?.() }
      } else { years(); l.done = true }
      if (explore && data) { // names of the best-known people in view, as many as there is room for
        x.font = `600 13px ${FONT}`; x.textAlign = 'left'
        const fit = (i: number, name: string) => { const r = radius(data.est[i]); if (r > l.upto || i === at || (tagged && (name === l.thread![0].name || name === l.thread!.at(-1)!.name))) return false; const p = xy(data.angle[i], r), w = x.measureText(name).width, b: Box = [p[0] + 7, p[1] - 8, w, 16]; if (!inside(p, 6) || !inside([b[0] + w, p[1]], zoomed ? 4 : -40) || b[0] + w > l.w - 4 || hit(b)) return false; boxes.push(b); x.lineWidth = 4; x.lineJoin = 'round'; x.strokeStyle = 'rgba(239,248,232,.92)'; x.strokeText(name, b[0], p[1] + 4.5); x.fillStyle = '#0f3f28'; x.fillText(name, b[0], p[1] + 4.5); x.beginPath(); x.arc(p[0], p[1], 3.4, 0, 7); x.fill(); return true }
        const max = zoomed ? 16 : R < 230 ? 5 : 9; labels = labels.filter(b => fit(b.i, b.name)).slice(0, max)
        if (labels.length < max && t - labelled > 200) {
          labelled = t; const has = new Set(labels.map(b => b.i)), more = (i: number, name: string) => { if (labels.length < max && name && !has.has(i) && fit(i, name)) labels.push({ i, name }) }
          for (const [i, name] of NOTABLE) more(i, name)
          const w = now.current.who; if (zoomed && w && labels.length < max) { const near: number[] = []; for (let i = 0; i < data.n; i++) if (w.names[i] && inside(xy(data.angle[i], radius(data.est[i])), 8)) near.push(i); near.sort((a, b) => data.fame[b] - data.fame[a]).slice(0, 80).forEach(i => more(i, w.names[i])) }
        }
      }
      x.restore()
    }
    const paint = (t: number) => { const { cx, cy, R } = lens(); draw?.({ x: cx - live.x * R * l.k, y: cy - live.y * R * l.k, R: R * l.k, rot: l.rot, w: l.w, h: l.h, zoom: l.k, dim: l.hover >= 0 || l.pin >= 0 || l.found ? 0.42 : l.thread && l.thread.length > 1 && !explore ? 0.62 : 0.85, upto: l.upto, wave: l.wave }); overlay(t) }
    const size = () => { if (!wrap.current) return; const r = wrap.current.getBoundingClientRect(); l.w = r.width; l.h = r.height; for (const c of [cv, ov]) if (c) { c.width = Math.round(l.w * devicePixelRatio); c.height = Math.round(l.h * devicePixelRatio) } if (cv) { const { cx, cy, R } = lens(); cv.style.clipPath = `circle(${R * 1.04}px at ${cx}px ${cy}px)` } }
    const ro = new ResizeObserver(() => { size(); paint(performance.now()) }); ro.observe(wrap.current!)
    const io = new IntersectionObserver(e => { seen = e[0].isIntersecting }); io.observe(wrap.current!)
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min(60, t - last); last = t; if (!seen) return
      const s = quiet ? 1 : 1 - Math.exp(-dt / 130), moving = Math.abs(l.to.k - l.k) > 0.002 || Math.abs(l.to.x - l.x) + Math.abs(l.to.y - l.y) > 0.0002
      if (moving) { l.k *= (l.to.k / l.k) ** s; l.x += (l.to.x - l.x) * s; l.y += (l.to.y - l.y) * s } else { l.k = l.to.k; l.x = l.to.x; l.y = l.to.y }
      const turning = spin && !!data && !quiet && l.hover < 0 && l.pin < 0 && !l.found && l.to.k === 1 && !drag.current; if (turning) l.rot += dt / 1000 / 300
      if (l.waveAt) { const v = (t - l.waveAt) / 2600; l.wave = v < 0 ? 9 : v * 1.35; if (v > 1) { l.waveAt = 0; l.wave = 9 } }
      if (moving || turning || l.waveAt || l.dirty || !l.done || t - l.hoverAt < 800) { l.dirty = false; paint(t) }
    }
    raf = requestAnimationFrame(loop); if (draw) setReady(true)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect() }
  }, [data, spin, explore])
  useEffect(() => { live.dirty = true }, [who])

  // pointing, turning and zooming
  const fingers = useRef(new Map<number, Pt>()), drag = useRef<{ x: number; y: number; far: number; pinch: number } | null>(null)
  const spotOf = (e: { clientX: number; clientY: number }): Pt => { const r = wrap.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  const nearest = (m: Pt, reach: number) => {
    if (!data || !inside(m, -12)) return -1; let best = -1, bd = reach
    for (let i = 0; i < data.n; i++) { const r = radius(data.est[i]); if (r > live.upto || (who && !who.names[i])) continue; const p = xy(data.angle[i], r), dx = p[0] - m[0]; if (dx > 40 || dx < -40) continue; const d = Math.hypot(dx, p[1] - m[1]) - Math.min(7, data.fame[i] / 25); if (d < bd) { bd = d; best = i } }
    return best
  }
  const point = (i: number) => { if (i === live.hover) return; live.hover = i; live.hoverAt = performance.now(); live.dirty = true; if (i < 0) return setTip(null); const p = xy(data!.angle[i], radius(data!.est[i])); setTip({ x: p[0], y: p[1], i }); clearTimeout(timer.current); timer.current = window.setTimeout(() => card(i), 120) }
  const timer = useRef(0)
  const zoomAt = (m: Pt, by: number) => { const { cx, cy, R } = lens(), k = Math.min(40, Math.max(1, live.to.k * by)), ux = (m[0] - cx) / R, uy = (m[1] - cy) / R; aim(k, live.to.x + ux / live.to.k - ux / k, live.to.y + uy / live.to.k - uy / k) }
  const down = (e: React.PointerEvent) => { if (!explore || e.button) return; const p = spotOf(e); if (!inside(p, -12)) return; fingers.current.set(e.pointerId, p); drag.current = { x: p[0], y: p[1], far: 0, pinch: 0 } }
  const move = (e: React.PointerEvent) => {
    if (!explore) return; const p = spotOf(e), d = drag.current
    if (d && fingers.current.has(e.pointerId)) {
      fingers.current.set(e.pointerId, p); const f = [...fingers.current.values()]
      if (f.length > 1) { const w = Math.hypot(f[0][0] - f[1][0], f[0][1] - f[1][1]); if (d.pinch) zoomAt([(f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2], w / d.pinch); d.pinch = w; d.far = 99; return }
      const { cx, cy, R } = lens(), dx = p[0] - d.x, dy = p[1] - d.y; d.far += Math.hypot(dx, dy); if (d.far > 5) { if (!wrap.current!.hasPointerCapture(e.pointerId)) wrap.current!.setPointerCapture(e.pointerId); point(-1); if (live.to.k > 1) { aim(live.to.k, live.to.x - dx / R / live.to.k, live.to.y - dy / R / live.to.k); live.x = live.to.x; live.y = live.to.y } else live.rot += turn(Math.atan2(d.y - cy, d.x - cx) / Math.PI / 2, Math.atan2(p[1] - cy, p[0] - cx) / Math.PI / 2); live.dirty = true }
      d.x = p[0]; d.y = p[1]; return
    }
    if (e.pointerType !== 'touch') point(nearest(p, 26))
  }
  const up = (e: React.PointerEvent) => { const d = drag.current; fingers.current.delete(e.pointerId); if (!fingers.current.size) drag.current = null; else if (d) { const [f] = fingers.current.values(); drag.current = { x: f[0], y: f[1], far: 99, pinch: 0 } }
    if (d && d.far <= 5 && e.type === 'pointerup') { const i = nearest(spotOf(e), e.pointerType === 'touch' ? 34 : 26); if (i >= 0) { point(-1); live.hoverAt = performance.now(); setPin(i); goTo(i); card(i) } else setPin(null) } }
  useEffect(() => { const el = wrap.current!; if (!explore) return; const f = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomAt(spotOf(e), Math.exp(-e.deltaY / 90)) }; el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f) }, [explore])
  const nameOf = (i: number) => cards.get(i)?.name ?? who?.names[i] ?? NOTABLE.find(n => n[0] === i)?.[1], when = (i: number) => { const p = cards.get(i); return p ? life(p) : `Born around ${data!.est[i] < 0 ? -data!.est[i] + ' BC' : data!.est[i]}` }
  const p = pin != null ? cards.get(pin) : undefined, id = pin != null ? who?.ids[pin] : 0
  return (
    <div ref={wrap} className={`rings ${className} ${explore ? 'explore' : ''} ${tip ? 'pointing' : ''} ${ready ? 'ready' : ''}`} style={{ '--cx': place[0], '--cy': place[1], '--r': place[2] } as React.CSSProperties} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => point(-1)} onDoubleClick={e => explore && zoomAt(spotOf(e), 2.2)}>
      <img className="poster" src={poster} alt="" draggable={false} />
      {spin && <canvas ref={gl} aria-hidden="true" />}<canvas ref={over} aria-hidden="true" />
      {tip && data && tip.i !== pin && <div className={`ring-tip ${tip.y < 90 ? 'under' : ''}`} style={{ left: Math.max(110, Math.min(live.w - 110, tip.x)), top: tip.y }}><b>{nameOf(tip.i) ?? 'One person'}</b><span>{when(tip.i)}</span>{tip.i > 0 && <span>{plural(data.far[tip.i], 'step')} from Charlemagne</span>}</div>}
      {pin != null && data && <div className="ring-card" onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()} onPointerMove={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
        <Face p={p ?? { name: nameOf(pin) ?? '', sex: 'U', image: null, private: false }} size={58} /><div className="row-text"><b>{nameOf(pin) ?? 'One person'}</b><span>{when(pin)}</span>{pin > 0 && <span>{plural(data.far[pin], 'step')} from Charlemagne</span>}{!!id && <Link to={`/person/${id}`} onClick={e => { e.preventDefault(); nav(`/person/${id}`) }}>View family tree</Link>}</div>
        <IconButton icon="close" size={18} tip="none" className="x" label="Close" onClick={() => { setPin(null); aim(1, 0, 0) }} /></div>}
    </div>
  )
}
let low: string[] | null = null
