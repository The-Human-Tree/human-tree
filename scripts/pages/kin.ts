/** Family relationships for the pages made in advance. Nobody who may be living is ever visited, except to be counted. */
import { Graph, PARENT, CHILD, SPOUSE } from '../../server/graph.ts'
import { copyInts, NONE } from '../../server/db.ts'
import { bloodName, type Sex } from '../../shared/kinship.ts'
export type Line = { /** Shared ancestors: one person, or a couple. */ top: number[]; left: number[]; right: number[]; half: boolean }
export class Kin extends Graph {
  /** 1 for anyone who may be living (stricter than the site: born after 1900 with no death on record), is hidden, or has been merged into another entry. */
  shut!: Uint8Array; private open_ = false
  /** 2 for anyone with a year of birth on record, 1 with only a year of death. */
  dated!: Uint8Array
  /** From child to parent, for parentage that is a rumour, or rejected by historians, but recorded as if certain. */
  alleged!: Map<number, number>
  static async read(path: string) {
    const g = Object.setPrototypeOf(Graph.open(path), Kin.prototype) as Kin; g.shut = new Uint8Array(g.n + 1); g.dated = new Uint8Array(g.n + 1); g.alleged = new Map()
    await copyInts('select id, case when birth_year is null then 1 else 2 end from person where birth_year is not null or death_year is not null', 2, r => { g.dated[r[0]] = r[1] })
    await copyInts('select id from person where living or hidden or withheld or merged_into is not null or (death_year is null and death_date is null and coalesce(birth_year,est_year)>1900)', 1, r => { g.shut[r[0]] = 1 }); return g
  }
  override *around(id: number): Generator<[number, number]> {
    for (let i = this.off[id]; i < this.off[id + 1]; i++) { const y = this.nbr[i], k = this.kind[i]; if (!this.open_ && this.shut[y]) continue
      if (k === PARENT ? this.wrong(y, id) : k === CHILD && this.wrong(id, y)) continue; yield [y, k] }
  }
  /** Parentage to leave out: what is only alleged, and a parent born after the child or less than ten years before. */
  private wrong(parent: number, child: number) { const p = this.est[parent], c = this.est[child]; return (p > c - 10 && p !== NONE && c !== NONE && this.dated[parent] === 2 && this.dated[child] === 2) || (this.alleged.size > 0 && this.alleged.get(child) === parent) }
  /** More than two parents are recorded: an adoption, doubt about the parents, or the same parent entered twice. */
  unsure(x: number) { return this.counting(() => this.parents(x)).length > 2 }
  /** Runs something that only counts people, including those who may be living. */
  counting<T>(f: () => T): T { this.open_ = true; try { return f() } finally { this.open_ = false } }
  parents(x: number) { return this.of(x, PARENT) }
  children(x: number) { return this.of(x, CHILD) }
  spouses(x: number) { return this.of(x, SPOUSE) }
  /** Generations from one person up to each recorded ancestor. */
  up(x: number, max = 80) { const d = new Map([[x, 0]]); let f = [x]; for (let g = 1; f.length && g <= max; g++) { const n: number[] = []; for (const y of f) for (const p of this.parents(y)) if (!d.has(p)) { d.set(p, g); n.push(p) } f = n } return d }
  /** Everyone descended from a person, one generation at a time. Someone who descends in several ways is counted once, by the shortest. */
  down(x: number) { const s = new Set([x]), out: number[][] = []; let f = [x]; while (f.length) { const n: number[] = []; for (const y of f) for (const c of this.children(y)) if (!s.has(c)) { s.add(c); n.push(c) } if (n.length) out.push(n); f = n } return out }
  /** The distinct ways in which two people descend from the same ancestors, closest first. */
  lines(a: number, b: number, extra = 2, most = 4): Line[] {
    const A = this.up(a), B = this.up(b), found: { x: number; ca: number; cb: number; sum: number }[] = []
    const step = (x: number, d: Map<number, number>) => (d.get(x) === 0 ? [0] : this.children(x).filter(c => d.has(c))).map(c => [c, c ? d.get(c)! + 1 : 0]).sort((p, q) => p[1] - q[1])
    let best = Infinity; for (const [x, g] of A) { const h = B.get(x); if (h !== undefined) best = Math.min(best, g + h) }
    if (best === Infinity) return []
    for (const [x, g] of A) { const h = B.get(x); if (h === undefined || g + h > best + extra) continue
      let r: typeof found[0] | undefined; for (const [ca, i] of step(x, A)) for (const [cb, j] of step(x, B)) if ((ca !== cb || !ca) && (!r || i + j < r.sum)) r = { x, ca, cb, sum: i + j }
      if (r && r.sum <= best + extra) found.push(r) }
    found.sort((p, q) => p.sum - q.sum || this.fame[q.x] - this.fame[p.x])
    const out: Line[] = [], used = new Set<string>()
    const walk = (c: number, d: Map<number, number>) => { const l: number[] = []; for (let y = c; y; ) { l.push(y); const g = d.get(y)!; if (!g) break; y = this.children(y).find(z => d.get(z) === g - 1)! } return l }
    for (const f of found) { const key = f.ca + ':' + f.cb; if (used.has(key) && f.ca && f.cb) continue; used.add(key)
      const pa = f.ca ? this.parents(f.ca) : [], pb = f.cb ? this.parents(f.cb) : [], both = f.ca && f.cb ? pa.filter(p => pb.includes(p)) : [f.x]
      // two recorded parents each, only one of them shared
      out.push({ top: both.sort((p, q) => this.fame[q] - this.fame[p]), left: f.ca ? walk(f.ca, A) : [], right: f.cb ? walk(f.cb, B) : [], half: !!f.ca && !!f.cb && both.length === 1 && this.counting(() => this.parents(f.ca).length > 1 && this.parents(f.cb).length > 1) })
      if (out.length >= most) break }
    return out
  }
  /** A line is weak when three or more of the people on it have no dates at all: such lines are often guesses. */
  weak(l: Line) { return [...l.left, ...l.right].filter(x => !this.dated[x]).length > 2 }
  /** What the second person is to the first. */
  static words(l: Line, sex: Sex) { const w = bloodName(l.left.length, l.right.length, sex); return l.half ? (/^\d/.test(w) ? 'half ' : 'half-') + w : w }
  /** Well-known blood relatives of one person within a number of steps, with the closest relationship to each. */
  notable(x: number, steps: number, fame: number) {
    const best = new Map<number, [number, number]>(), up = this.up(x, steps)
    for (const [y, g] of [...up].sort((p, q) => p[1] - q[1])) { let f = [y]; for (let d = 0; f.length && g + d <= steps; d++) { const n: number[] = []; for (const z of f) { const b = best.get(z); if (b && b[0] + b[1] <= g + d) continue; best.set(z, [g, d]); n.push(...this.children(z)) } f = n } }
    best.delete(x); return [...best].filter(([y]) => this.fame[y] >= fame).map(([id, [u, d]]) => ({ id, up: u, down: d }))
  }
}
