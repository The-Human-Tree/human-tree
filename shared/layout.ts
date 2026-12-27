import type { TreeLink } from './tree.ts'
export const CARD = { w: 172, h: 70, couple: 18, gap: 30, row: 66 }
export type Spot = { key: string; x: number; y: number }
export type Limb = { d: string; key: string }
type Unit = { row: number; keys: string[]; x: number }
/** Places any family on rows by generation, couples side by side, children under their parents. */
export function layout(people: string[], links: TreeLink[]): { spots: Spot[]; limbs: Limb[]; w: number; h: number } {
  const has = new Set(people), ls = links.filter(l => has.has(l.a) && has.has(l.b)), near = new Map<string, [string, number][]>(people.map(p => [p, []]))
  for (const l of ls) { near.get(l.a)!.push([l.b, l.type === 'P' ? 1 : 0]); near.get(l.b)!.push([l.a, l.type === 'P' ? -1 : 0]) }
  const row = new Map<string, number>(), groups: string[][] = []
  for (const p of people) if (!row.has(p)) { const g = [p]; row.set(p, 0); for (let i = 0; i < g.length; i++) for (const [q, d] of near.get(g[i])!) if (!row.has(q)) { row.set(q, row.get(g[i])! + d); g.push(q) } const top = Math.min(...g.map(k => row.get(k)!)); for (const k of g) row.set(k, row.get(k)! - top); groups.push(g) }
  groups.sort((a, b) => b.length - a.length)
  const spots: Spot[] = [], limbs: Limb[] = []; let left = 0, h = 0; const X = new Map<string, number>(), step = CARD.h + CARD.row
  const parents = new Map<string, string[]>(); for (const l of ls) if (l.type === 'P') parents.set(l.b, [...(parents.get(l.b) ?? []), l.a].sort())
  for (const g of groups) {
    // people who married or had children together, side by side
    const mates = new Map<string, Set<string>>(g.map(k => [k, new Set()])), pair = (a: string, b: string) => { if (row.get(a) === row.get(b)) { mates.get(a)!.add(b); mates.get(b)!.add(a) } }
    for (const l of ls) if (l.type === 'S' && mates.has(l.a)) pair(l.a, l.b); for (const k of g) { const p = parents.get(k); if (p?.length === 2) pair(p[0], p[1]) }
    const unit = new Map<string, Unit>(), units: Unit[] = []
    for (const k of [...g].sort((a, b) => mates.get(a)!.size - mates.get(b)!.size)) if (!unit.has(k)) { const u: Unit = { row: row.get(k)!, keys: [], x: 0 }, go = (x: string) => { if (unit.has(x)) return; unit.set(x, u); u.keys.push(x); for (const m of mates.get(x)!) go(m) }; go(k); units.push(u) }
    const width = (u: Unit) => u.keys.length * CARD.w + (u.keys.length - 1) * CARD.couple, off = (u: Unit, k: string) => u.keys.indexOf(k) * (CARD.w + CARD.couple) + CARD.w / 2 - width(u) / 2, at = (k: string) => { const u = unit.get(k)!; return u.x + off(u, k) }
    const mid = (ps: string[]) => ps.reduce((s, p) => s + at(p), 0) / ps.length, rows: Unit[][] = []; for (const u of units) (rows[u.row] ??= []).push(u)
    const kids = new Map<string, string[]>(); for (const k of g) for (const p of parents.get(k) ?? []) kids.set(p, [...(kids.get(p) ?? []), k])
    // a first order that keeps each family together
    let n = 0; const seen = new Set<Unit>(), visit = (u: Unit) => { if (seen.has(u)) return; seen.add(u); u.x = n++ * 1000; for (const k of u.keys) for (const c of kids.get(k) ?? []) visit(unit.get(c)!) }; for (const r of rows) for (const u of r) visit(u)
    const settle = (r: Unit[], want: Map<Unit, number>) => { // nearest positions to the wanted ones that keep the order and never overlap
      let o = 0; const base = r.map((u, i) => { if (i) o += width(r[i - 1]) / 2 + CARD.gap + width(u) / 2; return o }), pools: { s: number; n: number }[] = []
      r.forEach((u, i) => { pools.push({ s: want.get(u)! - base[i], n: 1 }); while (pools.length > 1 && pools.at(-2)!.s / pools.at(-2)!.n > pools.at(-1)!.s / pools.at(-1)!.n) { const p = pools.pop()!; pools.at(-1)!.s += p.s; pools.at(-1)!.n += p.n } })
      let i = 0; for (const p of pools) for (let k = 0; k < p.n; k++, i++) r[i].x = base[i] + p.s / p.n
    }
    for (let t = 0; t < 30; t++) for (const r of t % 2 ? [...rows].reverse() : rows) {
      const want = new Map<Unit, number>()
      for (const u of r) { const v: number[] = []; for (const k of u.keys) { if (t % 2 || t > 24) { const c = kids.get(k); if (c?.length) v.push(mid(c) - (u.keys.length > 1 ? 0 : off(u, k))) } if (!(t % 2) || t > 24) { const p = parents.get(k); if (p) v.push(mid(p) - off(u, k)) } } want.set(u, v.length ? v.reduce((a, b) => a + b) / v.length : u.x) }
      if (t < 16) { r.sort((a, b) => want.get(a)! - want.get(b)!); for (const u of r) if (u.keys.length === 2) { const [a, b] = u.keys.map(k => parents.get(k)); if (a && b && mid(a) > mid(b)) u.keys.reverse() } }
      settle(r, want)
    }
    const min = Math.min(...units.map(u => u.x - width(u) / 2)), max = Math.max(...units.map(u => u.x + width(u) / 2))
    for (const k of g) { X.set(k, at(k) - min + left); spots.push({ key: k, x: X.get(k)!, y: row.get(k)! * step + CARD.h / 2 }) }
    h = Math.max(h, (rows.length - 1) * step + CARD.h)
    const y = (k: string) => row.get(k)! * step, fam = new Map<string, { up: string[]; down: string[] }>()
    for (const k of g) { const p = parents.get(k); if (p) { const id = p.join(' '); fam.set(id, { up: p, down: [...(fam.get(id)?.down ?? []), k] }) } }
    for (const l of ls) if (l.type === 'S' && unit.has(l.a) && !fam.has([l.a, l.b].sort().join(' '))) fam.set([l.a, l.b].sort().join(' '), { up: [l.a, l.b], down: [] })
    const lane = new Map<number, number>()
    for (const [id, f] of [...fam].sort((a, b) => X.get(a[1].up[0])! - X.get(b[1].up[0])!)) {
      const xs = f.up.map(p => X.get(p)!), x = xs.reduce((a, b) => a + b) / xs.length, level = Math.max(...f.up.map(y)), couple = f.up.length > 1
      if (couple) limbs.push({ key: id + '=', d: `M${xs[0]} ${y(f.up[0]) + CARD.h / 2}L${xs[1]} ${y(f.up[1]) + CARD.h / 2}` })
      const k = lane.get(level) ?? 0; if (f.down.length) lane.set(level, k + 1)
      for (const c of f.down) { const cx = X.get(c)!, y0 = level + (couple ? CARD.h / 2 : CARD.h - 2), y1 = y(c) + 2, bus = Math.max(level + CARD.h + 14, y1 - CARD.row / 2 + ((k % 3) - 1) * 9), q = Math.min(12, Math.abs(cx - x) / 2), s = Math.sign(cx - x)
        limbs.push({ key: id + c, d: Math.abs(cx - x) < 1 ? `M${x} ${y0}V${y1}` : `M${x} ${y0}V${bus - q}Q${x} ${bus} ${x + s * q} ${bus}H${cx - s * q}Q${cx} ${bus} ${cx} ${bus + q}V${y1}` }) }
    }
    left += max - min + CARD.gap * 1.6
  }
  return { spots, limbs, w: Math.max(CARD.w, left - CARD.gap * 1.6), h }
}
/** The people closest to one person, for trees too large to draw at once. */
export function around(start: string, links: TreeLink[], want: number): string[] {
  const near = new Map<string, string[]>(); for (const l of links) { near.set(l.a, [...(near.get(l.a) ?? []), l.b]); near.set(l.b, [...(near.get(l.b) ?? []), l.a]) }
  const out = [start], seen = new Set(out); for (let i = 0; i < out.length && out.length < want; i++) for (const k of near.get(out[i]) ?? []) if (!seen.has(k) && out.length < want) { seen.add(k); out.push(k) } return out
}
