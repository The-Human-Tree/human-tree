import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import type { Tree, TreeNode } from '../../shared/types.ts'
import { bloodName, type Sex } from '../../shared/kinship.ts'
import { api, calm, life, n, plural, useApi } from '../lib.ts'
import { Face } from './bits.tsx'
import { Icon, IconButton } from './kit.tsx'

const W = 132, P = 190, FORK = 70, SIDE = 148, AISLE = 46
type Spot = { key: string; id: number; x: number; y: number; role: 'root' | 'up' | 'down' | 'mate' | 'sib' }
type Limb = { d: string; tone: number; soft: boolean }
type Tip = { id: number; x: number; y: number; reach: number }
type Bud = { id: number; x: number; y: number; big?: boolean }
type Note = { key: string; x: number; y: number; text: string; to?: number; /** The room it has beside its neighbors. */ w: number }
type More = { key: string; x: number; y: number; count: number }
type Pt = [number, number]
type Store = { nodes: Map<number, TreeNode>; parents: [number, number, string][]; spouses: [number, number, string][] }

/** Leonardo's rule: a branch is as thick as everything it carries. Here that's the ancestors on record beyond it. */
const girth = (reach: number) => Math.min(25, 3.5 + 2.15 * Math.log2(1 + reach))
const at = (a: number, b: number, c: number, d: number, t: number) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d }
/** A tapering branch along a curve, as a filled outline. */
function limb(p: [Pt, Pt, Pt, Pt], w0: number, w1: number) {
  const N = 36, l: string[] = [], r: string[] = []; let px = 0, py = 1
  for (let i = 0; i <= N; i++) {
    const t = i / N, x = at(p[0][0], p[1][0], p[2][0], p[3][0], t), y = at(p[0][1], p[1][1], p[2][1], p[3][1], t), e = 0.01
    const dx = at(p[0][0], p[1][0], p[2][0], p[3][0], Math.min(1, t + e)) - at(p[0][0], p[1][0], p[2][0], p[3][0], Math.max(0, t - e)), dy = at(p[0][1], p[1][1], p[2][1], p[3][1], Math.min(1, t + e)) - at(p[0][1], p[1][1], p[2][1], p[3][1], Math.max(0, t - e)), m = Math.hypot(dx, dy)
    if (m > 0.001) { px = dx / m; py = dy / m } const w = (w0 + (w1 - w0) * t) / 2
    l.push(`${(x - py * w).toFixed(1)} ${(y + px * w).toFixed(1)}`); r.unshift(`${(x + py * w).toFixed(1)} ${(y - px * w).toFixed(1)}`)
  }
  return `M${l.join('L')}L${r.join('L')}Z`
}
const rise = (a: Pt, b: Pt): [Pt, Pt, Pt, Pt] => { const h = (b[1] - a[1]) * 0.62; return [a, [a[0], a[1] + h], [b[0], b[1] - h * 0.9], b] }

export function layout(root: number, s: Store, open: Set<string>, canAdd = true) {
  const spots: Spot[] = [], limbs: Limb[] = [], tips: Tip[] = [], buds: Bud[] = [], notes: Note[] = [], mores: More[] = []
  const par = new Map<number, number[]>(), kid = new Map<number, number[]>(), mate = new Map<number, number[]>(), st = new Map<string, string>()
  const push = (m: Map<number, number[]>, k: number, v: number) => { const l = m.get(k); l ? l.includes(v) || l.push(v) : m.set(k, [v]) }
  for (const [a, b, x] of s.parents) if (s.nodes.has(a) && s.nodes.has(b)) { push(par, b, a); push(kid, a, b); st.set(`${a}>${b}`, x) }
  for (const [a, b] of s.spouses) if (s.nodes.has(a) && s.nodes.has(b)) { push(mate, a, b); push(mate, b, a) }
  const node = (i: number) => s.nodes.get(i)!, est = (i: number) => node(i).est ?? 9999, byAge = (l: number[]) => [...l].sort((a, b) => est(a) - est(b))
  const side = (i: number) => (node(i).sex === 'M' ? 0 : node(i).sex === 'F' ? 2 : 1), pars = (i: number) => [...(par.get(i) ?? [])].sort((a, b) => side(a) - side(b))
  const soft = (a: number, b: number) => st.get(`${a}>${b}`) === 'probable', seenKey = new Map<number, number>()
  const put = (id: number, x: number, y: number, role: Spot['role']) => { const c = seenKey.get(id) ?? 0; seenKey.set(id, c + 1); spots.push({ key: c ? `${id}#${c}` : String(id), id, x, y, role }) }

  // ancestors
  const gap = 14, need = (i: number, path: number[]): number => { const p = path.includes(i) ? [] : pars(i); return p.length ? Math.max(W, p.reduce((t, q) => t + need(q, [...path, i]) + gap, -gap)) : W }
  const up = (i: number, cx: number, y: number, g: number, path: number[]) => {
    const p = path.includes(i) ? [] : pars(i), me = node(i)
    if (!p.length) { if (me.more.up) tips.push({ id: i, x: cx, y: y - 52, reach: me.reach }); else if (!canAdd) return; else if (!me.private && i === root) { buds.push({ id: i, x: cx, y: y - 128, big: true }); limbs.push({ d: limb([[cx, y], [cx, y - 40], [cx, y - 80], [cx, y - 112]], 9, 4), tone: 2, soft: false }) } else if (!me.private && !path.includes(i)) { buds.push({ id: i, x: cx, y: y - 68 }); limbs.push({ d: limb(rise([cx, y], [cx, y - 58]), 4, 2.5), tone: 4, soft: false }) } return }
    const ws = p.map(q => need(q, [...path, i])), tot = ws.reduce((a, b) => a + b + gap, -gap), yy = y - P, all = p.reduce((t, q) => t + node(q).reach + 1, 0), trunk = girth(all); let x = cx - tot / 2
    limbs.push({ d: limb([[cx, y], [cx, y - 24], [cx, y - 46], [cx, y - FORK - 6]], trunk * 1.12, trunk), tone: g, soft: p.every(q => soft(q, i)) })
    p.forEach((q, k) => { const c = x + ws[k] / 2, w = girth(node(q).reach + 1); limbs.push({ d: limb(rise([cx, y - FORK], [c, yy]), Math.min(trunk, w * 1.12), w * 0.86), tone: g, soft: soft(q, i) }); put(q, c, yy, 'up'); up(q, c, yy, g + 1, [...path, i]); x += ws[k] + gap })
    if (canAdd && p.length === 1 && g === 0) { const d = side(p[0]) === 2 ? -1 : 1; buds.push({ id: i, x: cx + d * 92, y: y - FORK - 26 }); limbs.push({ d: limb(rise([cx, y - FORK + 8], [cx + d * 84, y - FORK - 22]), 5, 2.5), tone: 4, soft: false }) }
  }
  put(root, 0, 0, 'root'); up(root, 0, 0, 0, [])

  // husbands and wives stand to the right, each above the children of that marriage
  const kids = byAge(kid.get(root) ?? []), others = new Set(kids.flatMap(k => pars(k)).filter(p => p !== root)), mates = byAge([...new Set([...(mate.get(root) ?? []), ...others])])
  const seat = new Map(mates.map((m, k) => [m, SIDE * (k + 1) + 26] as const))
  mates.forEach((m, k) => { const x = seat.get(m)!; put(m, x, 0, 'mate'); limbs.push({ d: limb([[0, k * 5], [x * 0.3, 20 + k * 26], [x * 0.7, 20 + k * 26], [x, k * 5]], 7, 7), tone: -1, soft: false }) })
  const groups = [...mates, 0].map(m => ({ m, list: kids.filter(k => (m ? pars(k).includes(m) : !pars(k).some(p => p !== root))) })).filter(g => g.list.length)
  const taken = new Set<number>(); for (const g of groups) { g.list = g.list.filter(k => !taken.has(k)); g.list.forEach(k => taken.add(k)) }
  const live = groups.filter(g => g.list.length), cap = live.length > 1 ? 5 : 7
  // Every row but the last holds an even number, so the branch to the next row runs between people and never behind one.
  const rowsOf = (l: number[]) => { const rows = Math.ceil(l.length / cap), per = rows > 1 ? 2 * Math.round(l.length / rows / 2) : l.length; return Array.from({ length: rows }, (_, r) => l.slice(r * per, r === rows - 1 ? undefined : (r + 1) * per)) }
  const packs = live.map(g => rowsOf(g.list)), widths = packs.map(p => Math.max(...p.map((l, r) => l.length * W + (r < p.length - 1 ? AISLE : 0)))), from = live.map(g => (g.m ? (g.m === mates[0] ? seat.get(g.m)! / 2 : seat.get(g.m)!) : 0))
  let x = live.length ? from.reduce((a, b) => a + b, 0) / from.length - (widths.reduce((a, b) => a + b + 44, -44)) / 2 : 0
  live.forEach((g, k) => {
    const c = x + widths[k] / 2, pack = packs[k], rows = pack.length, y0 = g.m === mates[0] ? 16 : 0, base = 5 + Math.min(9, g.list.length * 0.8)
    const lot = live.length > 1; if (lot) notes.push({ key: 'g' + g.m, x: c, y: P - 74, text: g.m ? `Children with ${node(g.m).name}` : 'Other parent not recorded', to: g.m || undefined, w: Math.max(W, widths[k]) + 30 })
    const top = P - 58 - (lot ? 16 : 0), J: Pt = [c, top - 22]; limbs.push({ d: limb(rise([from[k], y0], J), base + 2, base), tone: -2, soft: false })
    if (rows > 1) limbs.push({ d: limb([J, [c, J[1] + 40], [c, J[1] + 80], [c, (rows - 1) * P + top - 22]], base, 4), tone: -2, soft: false })
    pack.forEach((l, r) => l.forEach((q, i) => { const mid = (l.length - 1) / 2, qx = c + (i - mid) * W + (r < rows - 1 ? (i < mid ? -AISLE : AISLE) / 2 : 0), qy = P * (r + 1); put(q, qx, qy, 'down'); limbs.push({ d: limb(rise([c, r * P + top - 24], [qx, qy]), 5, 4), tone: -2, soft: soft(root, q) }) }))
    x += widths[k] + 44
  })

  // brothers and sisters: full ones share the trunk, half ones hang from the one parent they share
  const mine = pars(root), sibs = byAge([...new Set(mine.flatMap(p => kid.get(p) ?? []))].filter(q => q !== root))
  const isHalf = (q: number) => mine.length > 1 && pars(q).length > 0 && !mine.every(p => pars(q).includes(p)) && pars(q).some(p => !mine.includes(p))
  const full = sibs.filter(q => !isHalf(q)), half = new Map<string, { via: number; other: number; list: number[] }>()
  for (const q of sibs.filter(isHalf)) { const via = mine.find(p => pars(q).includes(p))!, other = pars(q).find(p => !mine.includes(p))!, k = `${via}:${other}`; half.get(k)?.list.push(q) ?? half.set(k, { via, other, list: [q] }) }
  const pick = (key: string, l: number[]) => { if (open.has(key) || l.length <= 4) return l; const near = [...l].sort((a, b) => Math.abs(est(a) - est(root)) - Math.abs(est(b) - est(root))).slice(0, 3); return byAge(near) }
  let left = -SIDE - 26, right = (mates.length ? SIDE * (mates.length + 1) : SIDE) + 58
  const row = (key: string, l: number[], dir: -1 | 1, line: (q: number, x: number) => void) => { const show = pick(key, l), order = dir < 0 ? [...show].reverse() : show; let x = dir < 0 ? left : right; const x0 = x; for (const q of order) { put(q, x, 0, 'sib'); line(q, x); x += dir * W } if (show.length < l.length) { mores.push({ key, x: x - dir * 24, y: 0, count: l.length - show.length }); x += dir * 62 } const mid = (x0 + x - dir * W) / 2; if (dir < 0) left = x - 40; else right = x + 40; return mid }
  if (full.length) row('full', full, -1, (q, x) => limbs.push({ d: limb([[0, -FORK + 6], [x * 0.5, -FORK - 8], [x, -FORK - 6], [x, 0]], 6, 4), tone: 0, soft: mine.some(p => soft(p, q)) }))
  for (const [key, h] of half) { const father = mine.indexOf(h.via) === 0, px = spots.find(b => b.id === h.via && b.role === 'up')!.x, mid = row(key, h.list, father ? -1 : 1, (q, x) => limbs.push({ d: limb(rise([px, -P], [x, 0]), 6, 4), tone: 0, soft: soft(h.via, q) })); notes.push({ key: 'h' + key, x: mid, y: 118, text: node(h.other).private ? 'Half-siblings' : `Half-siblings, children of ${node(h.other).name}`, to: h.other, w: Math.max(1, pick(key, h.list).length) * W - 6 }) }
  return { spots, limbs, tips, buds, notes, mores, half: new Set([...half.values()].flatMap(h => h.list)) }
}
type L = ReturnType<typeof layout>
/** How someone in the tree is related to the person at its center, for people who can't see where they stand. */
const relation = (s: Spot, l: L, sex: Sex) => (s.role === 'up' ? bloodName(Math.round(-s.y / P), 0, sex) : s.role === 'down' ? bloodName(0, 1, sex) : s.role === 'sib' ? bloodName(1, 1, sex, l.half.has(s.id)) : s.role === 'mate' ? { M: 'husband or partner', F: 'wife or partner', U: 'spouse or partner' }[sex] : '')
const ARROWS: Record<string, Pt> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const TONE = ['#1c6b3f', '#2c8346', '#45994b', '#66ae4f', '#86c056']
const tone = (t: number) => (t === -1 ? '#9db8a2' : t === -2 ? '#17573a' : TONE[Math.min(t, 4)])

/** The leaves at the end of a branch: more of them where more ancestors are waiting. */
function Foliage({ reach }: { reach: number }) {
  const c = Math.max(3, Math.min(17, Math.round(2 + 1.5 * Math.log2(1 + reach))))
  return <svg viewBox="-50 -52 100 60" width="100" height="60" aria-hidden="true">{Array.from({ length: c }, (_, i) => { const a = c === 1 ? 0 : -80 + (160 * i) / (c - 1), r = 15 + ((i * 7) % 3) * 9, rad = (a * Math.PI) / 180, x = Math.sin(rad) * r, y = -Math.cos(rad) * r * 0.9 - 2; return <path key={i} transform={`translate(${x} ${y}) rotate(${a})`} d="M0 6C-7 1-6-8 0-14 6-8 7 1 0 6Z" fill={TONE[1 + ((i * 5) % 4)]} /> })}</svg>
}

/** The outline of a small family, shown while the real one loads. */
const Sapling = () => <svg className="sapling" viewBox="-230 -260 460 420" role="status" aria-label="Loading"><g fill="none" stroke="#c4dfb6" strokeLinecap="round"><path strokeWidth="13" d="M0 0V-70" /><path strokeWidth="9" d="M0-70C0-150-130-90-130-180M0-70C0-150 130-90 130-180" /></g><g fill="#c4dfb6"><circle r="46" /><circle cx="-130" cy="-190" r="29" /><circle cx="130" cy="-190" r="29" /><rect x="-80" y="58" width="160" height="50" rx="6" /><rect x="-180" y="-154" width="100" height="36" rx="6" /><rect x="80" y="-154" width="100" height="36" rx="6" /></g></svg>
export function TreeView({ root, onAdd, embedded }: { root: number; onAdd?: (id: number, name: string) => void; embedded?: boolean }) {
  const nav = useNavigate(), { data, error } = useApi<Tree>(`/tree/${root}?up=3&down=1`, { keep: true })
  const [extra, setExtra] = useState<{ root: number; trees: Tree[] }>({ root, trees: [] }), [open, setOpen] = useState<{ root: number; set: Set<string> }>({ root, set: new Set() }), [busy, setBusy] = useState(0), [err, setErr] = useState('')
  const now = data?.root ?? root
  const store = useMemo<Store | null>(() => {
    if (!data) return null; const all = [data, ...(extra.root === data.root ? extra.trees : [])], nodes = new Map<number, TreeNode>(), P1 = new Map<string, [number, number, string]>(), S1 = new Map<string, [number, number, string]>()
    for (const t of all) { for (const x of t.nodes) if (!nodes.has(x.id)) nodes.set(x.id, x); for (const l of t.parents) P1.set(`${l[0]}>${l[1]}`, l); for (const l of t.spouses) S1.set(`${l[0]}=${l[1]}`, l) }
    return { nodes, parents: [...P1.values()], spouses: [...S1.values()] }
  }, [data, extra])
  const L = useMemo(() => (store && store.nodes.has(now) ? layout(now, store, open.root === now ? open.set : new Set(), !!onAdd) : null), [store, now, open, !onAdd])
  const grow = async (id: number) => { setBusy(id); setErr(''); try { const t = await api<Tree>(`/tree/${id}?up=2&down=0&siblings=0`); setExtra(e => ({ root: now, trees: [...(e.root === now ? e.trees : []), t] })) } catch (e) { setErr((e as Error).message) } setBusy(0) }

  // camera, and moving everyone from where they were to where they belong
  const view = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null), wood = useRef<SVGSVGElement>(null), els = useRef(new Map<string, HTMLElement>()), spot = useRef(new Map<string, Pt>()), cam = useRef({ x: 0, y: 0, k: 1 }), was = useRef(0), from = useRef<Tree | undefined>(undefined), raf = useRef(0)
  const paint = () => { const { x, y, k } = cam.current; if (world.current) world.current.style.transform = `translate(${x}px,${y}px) scale(${k})` }
  const seat = (key: string, x: number, y: number) => { const e = els.current.get(key); if (e) e.style.transform = `translate(${x}px,${y}px)`; spot.current.set(key, [x, y]) }
  const frame = (l: L, whole = false) => {
    const r = view.current!.getBoundingClientRect(), xs = l.spots.map(s => s.x), ys = l.spots.map(s => s.y), x0 = Math.min(...xs) - 74, x1 = Math.max(...xs) + 74, y0 = Math.min(...ys) - (l.spots.length < 4 ? 160 : 134), y1 = Math.max(...ys) + 126
    const fit = Math.min(r.width / (x1 - x0), r.height / (y1 - y0)), k = whole ? Math.min(1, Math.max(0.1, fit)) : Math.min(1, Math.max(embedded ? 0.68 : r.width < 700 ? 0.6 : 0.8, fit)), fw = (x1 - x0) * k <= r.width, fh = (y1 - y0) * k <= r.height, room = (r.width * 0.24) / k
    // centre everything when it fits; otherwise keep the person near the middle, with their parents in sight
    return { k, x: r.width / 2 - (fw || whole ? (x0 + x1) / 2 : Math.max(-room, Math.min(room, (x0 + x1) / 2))) * k, y: fh || whole ? r.height / 2 - ((y0 + y1) / 2) * k : Math.min(r.height * 0.8, Math.max(r.height * (embedded ? 0.72 : 0.62), -y0 * k)) }
  }
  useLayoutEffect(() => {
    if (!L || !view.current) return; cancelAnimationFrame(raf.current)
    const moved = was.current !== now, first = !was.current, old = new Map(spot.current), pivot = old.get(String(now)); spot.current = new Map()
    const shift: Pt = moved && pivot ? pivot : [0, 0], c0 = { ...cam.current }; if (moved && pivot) { c0.x += pivot[0] * c0.k; c0.y += pivot[1] * c0.k }
    const fresh = from.current !== data; from.current = data // someone was added or changed, so fit the tree again
    const c1 = moved || fresh ? frame(L) : c0, jump = first || (moved && !pivot); was.current = now
    const go = L.spots.map(s => { const o = old.get(s.key); return { key: s.key, a: (o && !jump ? [o[0] - shift[0], o[1] - shift[1]] : [s.x, s.y]) as Pt, b: [s.x, s.y] as Pt, fresh: !o || jump } })
    const t0 = performance.now(), dur = calm() ? 0 : 620
    const step = (t: number) => {
      const f = dur ? Math.min(1, Math.max(0, (t - t0) / dur)) : 1, e = 1 - (1 - f) ** 3, late = Math.max(0, (f - 0.35) / 0.65)
      for (const g of go) { seat(g.key, g.a[0] + (g.b[0] - g.a[0]) * e, g.a[1] + (g.b[1] - g.a[1]) * e); const el = els.current.get(g.key); if (g.fresh && el) el.style.opacity = String(first ? 1 : late) }
      if (wood.current) wood.current.style.opacity = String(first ? 1 : late); world.current!.style.setProperty('--late', String(first ? 1 : late))
      if (moved || fresh) { cam.current = jump ? { ...c1 } : { k: c0.k + (c1.k - c0.k) * e, x: c0.x + (c1.x - c0.x) * e, y: c0.y + (c1.y - c0.y) * e }; paint() }
      if (f < 1) raf.current = requestAnimationFrame(step); else for (const g of go) els.current.get(g.key)?.style.removeProperty('opacity')
    }
    step(t0); if (!dur) return; raf.current = requestAnimationFrame(step); const done = window.setTimeout(() => step(t0 + dur + 1), dur + 120); return () => clearTimeout(done)
  }, [L, now])
  useEffect(() => { const v = view.current!; let w = v.clientWidth; const o = new ResizeObserver(() => { if (Math.abs(v.clientWidth - w) > 1) { const d = v.clientWidth - w; w = v.clientWidth; cam.current.x += d / 2; paint() } }); o.observe(v); return () => o.disconnect() }, [])
  const glide = (c1: typeof cam.current) => { cancelAnimationFrame(raf.current); const c0 = { ...cam.current }, t0 = performance.now(), dur = calm() ? 1 : 320; const f = (t: number) => { const p = Math.min(1, Math.max(0, (t - t0) / dur)), e = 1 - (1 - p) ** 3; cam.current = { k: c0.k + (c1.k - c0.k) * e, x: c0.x + (c1.x - c0.x) * e, y: c0.y + (c1.y - c0.y) * e }; paint(); if (p < 1) raf.current = requestAnimationFrame(f) }; raf.current = requestAnimationFrame(f) }
  const zoomed = (f: number, X: number, Y: number) => { const o = cam.current, k = Math.min(1.8, Math.max(0.1, o.k * f)); return { k, x: X - ((X - o.x) * k) / o.k, y: Y - ((Y - o.y) * k) / o.k } }
  const mid = (f: number) => { const r = view.current!.getBoundingClientRect(); glide(zoomed(f, r.width / 2, r.height / 2)) }
  useEffect(() => { if (embedded) return; const v = view.current!; const w = (e: WheelEvent) => { e.preventDefault(); const r = v.getBoundingClientRect(); if (e.ctrlKey || e.metaKey) cam.current = zoomed(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top); else { cam.current.x -= e.deltaX; cam.current.y -= e.deltaY } paint() }; v.addEventListener('wheel', w, { passive: false }); return () => v.removeEventListener('wheel', w) }, [embedded])
  /** Moves from one person or button to the nearest one in the direction of an arrow key. */
  const hop = (d: Pt) => {
    const mid = (e: Element): Pt => { const r = (e.querySelector('.face') ?? e).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }, here = document.activeElement!, [x, y] = mid(here); let best: HTMLElement | null = null, least = Infinity
    for (const e of world.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')) { if (e === here) continue; const [a, b] = mid(e), along = (a - x) * d[0] + (b - y) * d[1], across = Math.abs((a - x) * d[1]) + Math.abs((b - y) * d[0]), far = along + across * 2; if (along > 12 && along > across * 0.35 && far < least) { least = far; best = e } }
    best?.focus({ preventScroll: true })
  }
  /** Brings whatever the keyboard has reached into sight. */
  const follow = (e: React.FocusEvent) => {
    const v = view.current!, t = e.target as HTMLElement; v.scrollTo(0, 0); if (t === v || !world.current!.contains(t) || !t.matches(':focus-visible')) return
    const r = v.getBoundingClientRect(), f = (t.querySelector('.face') ?? t).getBoundingClientRect(), m = Math.min(90, r.width / 5), dx = Math.max(0, r.left + m - f.left) - Math.max(0, f.right + m - r.right), dy = Math.max(0, r.top + 40 - f.top) - Math.max(0, f.bottom + 110 - r.bottom)
    if (dx || dy) glide({ ...cam.current, x: cam.current.x + dx, y: cam.current.y + dy })
  }
  const ptr = useRef(new Map<number, Pt>()), dragged = useRef(0)
  const drop = (e: React.PointerEvent) => ptr.current.delete(e.pointerId)
  return (
    <div className={`tree-view ${embedded ? 'embedded' : ''}`} ref={view} tabIndex={0} role="group" onFocus={follow} aria-label={`Family tree${store?.nodes.has(now) ? ` of ${store.nodes.get(now)!.name}` : ''}. Arrow keys move the view, or from person to person once one is selected. Plus and minus zoom.`}
      onKeyDown={e => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.target !== view.current) { if (!world.current!.contains(e.target as Node)) return; if (ARROWS[e.key]) { e.preventDefault(); return hop(ARROWS[e.key]) } } const d = ({ ArrowLeft: [70, 0], ArrowRight: [-70, 0], ArrowUp: [0, 70], ArrowDown: [0, -70] } as Record<string, Pt>)[e.key]; if (d) { cam.current.x += d[0]; cam.current.y += d[1]; paint(); e.preventDefault() } if (e.key === '+' || e.key === '=') mid(1.25); if (e.key === '-') mid(0.8); if (e.key === '0' && L) glide(frame(L, true)) }}
      onPointerDown={e => { if ((e.target as HTMLElement).closest('.tree-tools')) return; if (embedded && e.pointerType === 'touch') return; ptr.current.set(e.pointerId, [e.clientX, e.clientY]); dragged.current = 0 }}
      onPointerMove={e => {
        const o = ptr.current.get(e.pointerId); if (!o) return; if (!e.buttons) { drop(e); return } const dx = e.clientX - o[0], dy = e.clientY - o[1]; dragged.current += Math.abs(dx) + Math.abs(dy); if (dragged.current < 6) return
        if (!view.current!.hasPointerCapture(e.pointerId)) view.current!.setPointerCapture(e.pointerId)
        if (ptr.current.size === 2) { const q = [...ptr.current].find(([k]) => k !== e.pointerId)![1], r = view.current!.getBoundingClientRect(); cam.current = zoomed(Math.hypot(e.clientX - q[0], e.clientY - q[1]) / Math.max(1, Math.hypot(o[0] - q[0], o[1] - q[1])), (e.clientX + q[0]) / 2 - r.left, (e.clientY + q[1]) / 2 - r.top) } else { cam.current.x += dx; cam.current.y += dy }
        paint(); ptr.current.set(e.pointerId, [e.clientX, e.clientY]) }}
      onPointerUp={drop} onPointerCancel={drop} onClickCapture={e => { if (dragged.current >= 6) { e.stopPropagation(); e.preventDefault(); dragged.current = 0 } }}>
      {!embedded && <a className="skip in-tree" href="#details">Skip the family tree</a>}
      <div className="tree-world" ref={world}>{L && <>
        <svg className="wood" ref={wood} width="1" height="1" aria-hidden="true">{[...L.limbs].reverse().map((l, i) => <path key={i} d={l.d} fill={tone(l.tone)} className={l.soft ? 'soft' : ''} style={l.soft ? { stroke: tone(l.tone) } : undefined} />)}</svg>
        {L.spots.map(s => { const p = store!.nodes.get(s.id)!; return <button key={s.key} ref={e => { e ? els.current.set(s.key, e) : els.current.delete(s.key) }} data-person={s.id} className={`leaf ${s.role} ${p.private ? 'priv' : ''}`} aria-label={[p.name, relation(s, L, p.sex), life(p).replace('Details hidden', 'possibly living'), s.role === 'down' && p.more.down > 0 && plural(p.more.down, 'child', 'children')].filter(Boolean).join(', ')} aria-current={s.role === 'root' ? 'true' : undefined} onClick={() => s.id !== now || embedded ? nav(`/person/${s.id}`) : glide(frame(L))}>
          <Face p={p} size={s.role === 'root' ? 92 : 58} /><span className="tag-label"><b>{p.name}</b><small>{life(p).replace('Lived around', 'c.').replace('Details hidden', 'Possibly living')}</small>{s.role === 'down' && p.more.down > 0 && <small>{p.more.down} {p.more.down === 1 ? 'child' : 'children'}</small>}</span></button> })}
        {L.tips.map(t => <button key={'t' + t.id} className={`tip ${busy === t.id ? 'busy-tip' : ''}`} style={{ left: t.x, top: t.y }} disabled={!!busy} onClick={() => grow(t.id)} aria-label={`Show the parents of ${store!.nodes.get(t.id)!.name}`} title={data?.partial ? 'Show earlier ancestors' : `Show earlier ancestors (${t.reach >= 2000 ? 'more than 2,000' : n(t.reach)} recorded)`}><Foliage reach={t.reach} />{!data?.partial && <b>{t.reach >= 2000 ? '2,000+' : n(t.reach)}</b>}</button>)}
        {onAdd && L.buds.map(b => <button key={'b' + b.id} className={`bud ${b.big ? 'big' : ''}`} style={{ left: b.x, top: b.y }} onClick={() => onAdd(b.id, store!.nodes.get(b.id)!.name)} aria-label={`Add a parent of ${store!.nodes.get(b.id)!.name}`} title={`Add a parent of ${store!.nodes.get(b.id)!.name}`}>{b.big ? 'Add a parent' : <Icon name="plus" size={16} />}</button>)}
        {L.notes.map(t => <span key={t.key} className="tree-note" style={{ left: t.x, top: t.y, maxWidth: t.w }}>{t.to ? <button onClick={() => nav(`/person/${t.to}`)}>{t.text}</button> : t.text}</span>)}
        {L.mores.map(m => <button key={m.key} className="more" style={{ left: m.x, top: m.y }} onClick={() => setOpen(o => ({ root: now, set: new Set([...(o.root === now ? o.set : []), m.key]) }))} aria-label={`Show ${m.count} more siblings`}>+{m.count}</button>)}
      </>}</div>
      {!L && !error && <Sapling />}{(error || err) && <p className="error tree-wait" role="alert">{err || (error as Error).message}</p>}
      <div className="tree-tools"><IconButton look="raised" tip="above" icon="plus" label="Zoom in" onClick={() => mid(1.25)} /><IconButton look="raised" tip="above" icon="minus" label="Zoom out" onClick={() => mid(0.8)} /><IconButton look="raised" tip="above" icon="fit" size={18} label="Fit to screen" onClick={() => L && glide(frame(L, true))} /></div>
    </div>
  )
}
