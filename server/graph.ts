import { copyInts, DATA, NONE, one, q } from './db.ts'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib'

/** Edge kinds, read as "my neighbour is my ...". */
export const PARENT = 1, CHILD = 2, SPOUSE = 3, SIBLING = 4
export type Step = 1 | 2 | 3 | 4
export const flip = (t: number) => (t === PARENT ? CHILD : t === CHILD ? PARENT : t)
const SPARE = 500_000

/** Puts the first byte of every number together, then the second, and so on: similar bytes side by side compress far better. */
type Numbers = Int16Array | Uint16Array | Int32Array
const split = (x: Numbers) => { const s = x.BYTES_PER_ELEMENT, b = new Uint8Array(x.buffer, x.byteOffset, x.byteLength), n = x.length, o = new Uint8Array(b.length); for (let k = 0; k < s; k++) for (let i = 0; i < n; i++) o[k * n + i] = b[i * s + k]; return o }
const join = (o: Uint8Array, x: Numbers, n: number) => { const s = x.BYTES_PER_ELEMENT, b = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); for (let k = 0; k < s; k++) for (let i = 0; i < n; i++) b[i * s + k] = o[k * n + i] }

export class Graph {
  n = 0; cap = 0; edges = 0
  /** The highest number in the file the graph was opened from. */
  base = 0
  off!: Uint32Array; nbr!: Uint32Array; kind!: Uint8Array
  est!: Int16Array; fame!: Uint16Array; comp!: Int32Array; hidden!: Uint8Array
  angle!: Float32Array
  extra = new Map<number, [number, number][]>()
  removed = new Set<string>()
  private compAlias = new Map<number, number>()
  private sizes = new Int32Array(1); private small = new Map<number, number>()
  // search scratch space, reused between queries by stamping
  private seenA!: Uint32Array; private seenB!: Uint32Array; private fromA!: Uint32Array; private fromB!: Uint32Array
  private viaA!: Uint8Array; private viaB!: Uint8Array; private stamp = 0

  static async load(log = console.log) {
    const g = new Graph()
    const t0 = Date.now()
    const { m } = (await one('select coalesce(max(id),0) m from person'))!
    g.n = g.base = m; g.cap = m + SPARE
    g.est = new Int16Array(g.cap + 1).fill(NONE); g.fame = new Uint16Array(g.cap + 1)
    g.comp = new Int32Array(g.cap + 1); g.hidden = new Uint8Array(g.cap + 1); g.angle = new Float32Array(g.cap + 1)
    await copyInts('select id, est_year, fame, component, hidden::int from person', 5, r => {
      g.est[r[0]] = r[1]; g.fame[r[0]] = r[2]; g.comp[r[0]] = r[3] === NONE ? -r[0] : r[3]; g.hidden[r[0]] = r[4]
    })
    g.measure()
    const deg = new Uint32Array(g.cap + 2)
    let A = new Uint32Array(1 << 22), B = new Uint32Array(1 << 22), T = new Uint8Array(1 << 22), e = 0
    await copyInts(`select ascii(type), a, b from link where status <> 'disputed'`, 3, r => {
      if (e === A.length) { const g2 = <X extends Uint32Array | Uint8Array>(x: X): X => { const y = new (x.constructor as any)(x.length * 2); y.set(x); return y }; A = g2(A) as any; B = g2(B) as any; T = g2(T) as any }
      A[e] = r[1]; B[e] = r[2]; T[e] = r[0]; deg[r[1]]++; deg[r[2]]++; e++
    })
    g.edges = e
    g.off = new Uint32Array(g.cap + 2)
    for (let i = 1; i <= g.cap + 1; i++) g.off[i] = g.off[i - 1] + deg[i - 1]
    const pos = g.off.slice()
    g.nbr = new Uint32Array(e * 2); g.kind = new Uint8Array(e * 2)
    for (let i = 0; i < e; i++) {
      const a = A[i], b = B[i], t = T[i]
      const ka = t === 80 ? CHILD : t === 83 ? SPOUSE : SIBLING
      let p = pos[a]++; g.nbr[p] = b; g.kind[p] = ka
      p = pos[b]++; g.nbr[p] = a; g.kind[p] = flip(ka)
    }
    g.scratch()
    if (existsSync(DATA + '/angle.bin')) {
      const b = readFileSync(DATA + '/angle.bin'); g.angle.set(new Float32Array(b.buffer, b.byteOffset, Math.min(b.length >> 2, g.cap + 1)))
    }
    log(`graph: ${g.n.toLocaleString()} people, ${e.toLocaleString()} links in ${((Date.now() - t0) / 1000).toFixed(1)}s`)
    return g
  }

  private measure() { let top = 0; for (let i = 1; i <= this.n; i++) if (this.comp[i] > top) top = this.comp[i]; this.sizes = new Int32Array(top + 1); for (let i = 1; i <= this.n; i++) if (this.comp[i] > 0) this.sizes[this.comp[i]]++ }
  private scratch() {
    this.seenA = new Uint32Array(this.cap + 1); this.seenB = new Uint32Array(this.cap + 1)
    this.fromA = new Uint32Array(this.cap + 1); this.fromB = new Uint32Array(this.cap + 1)
    this.viaA = new Uint8Array(this.cap + 1); this.viaB = new Uint8Array(this.cap + 1)
  }
  /** Someone with a lower number to compare each person with: the person before them if they have a parent in common, or else a parent if possible. */
  private *guess(n: number): Generator<[x: number, ref: number, kind: number]> {
    const { off, nbr, kind } = this; let last = 0
    for (let x = 1; x < n; x++) { let ref = 0, k = 9; for (let e = off[x]; e < off[x + 1]; e++) if (nbr[e] < x && (kind[e] < k || (kind[e] === k && nbr[e] < ref))) { k = kind[e]; ref = nbr[e] } const same = k === PARENT && ref === last; last = k === PARENT ? ref : 0; yield same ? [x, x - 1, SIBLING] : [x, ref, k] }
  }
  /** Writes the graph as one small file, so that a server can start in a moment without reading every row. Vercel accepts uploads of up to 100 MB.
   *  Years and positions are written as the difference from a relative's, which is small, and a family's number is written once. Families must be whole: call joinEdited first. */
  save(path: string) {
    const n = this.n + 1, parts: Uint8Array[] = [], put = (x: Uint8Array) => { const z = zstdCompressSync(x, { params: { [constants.ZSTD_c_compressionLevel]: 15 } }), h = Buffer.alloc(8); h.writeUInt32LE(z.length, 0); h.writeUInt32LE(x.length, 4); parts.push(h, z) }
    // each marriage and pair of siblings once, and each person's parents, as distances between neighbouring numbers
    const later = (x: number, k: number) => { const l: number[] = []; for (let e = this.off[x]; e < this.off[x + 1]; e++) if (this.kind[e] === k && (k === PARENT || this.nbr[e] > x)) l.push(this.nbr[e]); return l.sort((a, b) => a - b) }
    for (const kind of [SPOUSE, SIBLING, PARENT]) {
      const count = new Uint8Array(n), out = Buffer.alloc(this.edges * 5 + 16), second = new Uint8Array(kind === PARENT ? n : 0); let p = 0, before = 0, two = 0
      const add = (d: number, extra = -1) => { let v = d >= 0 ? d * 2 : -d * 2 - 1; if (extra >= 0) v = v * 2 + extra; while (v > 127) { out[p++] = (v % 128) | 128; v = Math.floor(v / 128) } out[p++] = v }
      for (let x = 1; x < n; x++) {
        const l = later(x, kind); if (l.length > 255) throw new Error(`Entry ${x} has too many relatives of one kind`); count[x] = l.length; if (!l.length) continue
        if (kind !== PARENT) { let prev = x; for (const y of l) { add(y - prev); prev = y } continue }
        // brothers and sisters often follow each other, so an odd number is counted from the person, and an even one from the first parent of the last person who had any
        const near = Math.abs(l[0] - before) < Math.abs(l[0] - x); add(l[0] - (near ? before : x), near ? 0 : 1); before = l[0]
        // the second parent is usually married to the first: then only which marriage it was is written
        if (l.length > 1) { const m = later(l[0], SPOUSE).indexOf(l[1]) + 1; second[two++] = m < 256 ? m : 0; for (let i = m && m < 256 ? 2 : 1; i < l.length; i++) add(l[i] - l[i - 1]) }
      }
      put(count); put(out.subarray(0, p)); if (kind === PARENT) put(second.subarray(0, two))
    }
    const est = new Uint16Array(n), angle = new Uint16Array(n), round = new Uint16Array(n), fam: number[] = [], done = new Uint8Array(this.n + 1), queue = new Uint32Array(n)
    for (let i = 0; i < n; i++) round[i] = this.angle[i] < 0 ? 65535 : Math.round(this.angle[i] * 65534)
    for (const [x, ref, k] of this.guess(n)) { est[x] = this.est[x] - (ref ? this.est[ref] + (this.est[ref] === NONE ? 0 : k === PARENT ? 30 : k === CHILD ? -30 : 0) : 1800); angle[x] = round[x] - (ref ? round[ref] : 65535) }
    for (let i = 1; i < n; i++) if (!done[i]) { fam.push(this.comp[i]); this.family(i, queue, x => { done[x] = 1 }, x => done[x] === 1) }
    for (const x of [est, this.fame.subarray(0, n), angle, Int32Array.from(fam)]) put(split(x)); put(this.hidden.subarray(0, n))
    const head = Buffer.alloc(12); head.writeUInt32LE(this.n, 0); head.writeUInt32LE(this.edges, 4); head.writeUInt32LE(2, 8); writeFileSync(path, Buffer.concat([head, ...parts]))
  }
  /** Visits everyone connected to a person. */
  private family(i: number, queue: Uint32Array, mark: (x: number) => void, seen: (x: number) => boolean) {
    let h = 0, t = 0; queue[t++] = i; mark(i)
    while (h < t) { const x = queue[h++]; for (let e = this.off[x]; e < this.off[x + 1]; e++) { const y = this.nbr[e]; if (!seen(y)) { mark(y); queue[t++] = y } } }
  }
  /** Everything needed to move an opened graph to another thread without copying it. */
  fields() { return Object.fromEntries(Object.entries(this).filter(([, v]) => typeof v === 'number' || ArrayBuffer.isView(v))) as Record<string, number | ArrayBufferView> }
  static from(f: Record<string, number | ArrayBufferView>) { return Object.assign(new Graph(), f) as Graph }
  static open(path: string) {
    const g = new Graph(), b = readFileSync(path); let at = 12; if (b.readUInt32LE(8) !== 2) throw new Error('This graph file is of an older kind. Make it again with scripts/graph-file.ts')
    const take = () => { const z = b.readUInt32LE(at), len = b.readUInt32LE(at + 4); at += 8 + z; return new Uint8Array(zstdDecompressSync(b.subarray(at - z, at), { maxOutputLength: len + 1 })) }
    g.n = g.base = b.readUInt32LE(0); g.edges = b.readUInt32LE(4); g.cap = g.n + SPARE; const n = g.n + 1, cap = g.cap + 1
    const A = new Uint32Array(g.edges), B = new Uint32Array(g.edges), K = new Uint8Array(g.edges), pos = new Uint32Array(cap + 1); let e = 0
    const first = new Uint32Array(n) // where each person's marriages start
    for (const kind of [SPOUSE, SIBLING, PARENT]) {
      const count = take(), d = take(), second = kind === PARENT ? take() : null; let p = 0, before = 0, two = 0
      const read = () => { let i = d[p++], v = i & 127, s = 128; while (i > 127) { i = d[p++]; v += (i & 127) * s; s *= 128 } return v }, away = (v: number) => (v & 1 ? -(v + 1) / 2 : v / 2)
      for (let x = 1; x < n; x++) {
        const c = count[x]; if (kind === SPOUSE) first[x] = e; let y = x
        for (let k = 0; k < c; k++) {
          if (second && k === 0) { const v = read(); y = (v & 1 ? x : before) + away(Math.floor(v / 2)); before = y }
          else if (second && k === 1) { const m = second[two++]; y = m ? B[first[y] + m - 1] : y + away(read()) }
          else y += away(read())
          A[e] = x; B[e] = y; K[e++] = kind; pos[x]++; pos[y]++
        }
      }
    }
    if (e !== g.edges) throw new Error('The graph file is incomplete')
    g.off = new Uint32Array(cap + 1); for (let i = 1; i <= cap; i++) g.off[i] = g.off[i - 1] + pos[i - 1]; pos.set(g.off)
    g.nbr = new Uint32Array(e * 2); g.kind = new Uint8Array(e * 2)
    for (let i = 0; i < e; i++) { let p = pos[A[i]]++; g.nbr[p] = B[i]; g.kind[p] = K[i]; p = pos[B[i]]++; g.nbr[p] = A[i]; g.kind[p] = flip(K[i]) }
    const est = new Uint16Array(n), angle = new Uint16Array(n); join(take(), est, n); g.fame = new Uint16Array(cap); join(take(), g.fame, n); join(take(), angle, n)
    g.est = new Int16Array(cap).fill(NONE); g.angle = new Float32Array(cap)
    for (const [x, ref, k] of g.guess(n)) { g.est[x] = est[x] + (ref ? g.est[ref] + (g.est[ref] === NONE ? 0 : k === PARENT ? 30 : k === CHILD ? -30 : 0) : 1800); angle[x] += ref ? angle[ref] : 65535 }
    for (let i = 0; i < n; i++) g.angle[i] = angle[i] === 65535 ? -1 : angle[i] / 65534
    const f = take(), fam = new Int32Array(f.length / 4); join(f, fam, fam.length); g.comp = new Int32Array(cap); let c = 0; const queue = pos.length >= n ? pos : new Uint32Array(n)
    for (let i = 1; i < n; i++) if (!g.comp[i]) { const k = fam[c++]; g.family(i, queue, x => { g.comp[x] = k }, x => g.comp[x] !== 0) }
    g.hidden = new Uint8Array(cap); g.hidden.set(take()); g.measure(); g.scratch(); return g
  }

  *around(id: number): Generator<[number, number]> {
    const has = this.removed.size > 0
    for (let i = this.off[id]; i < this.off[id + 1]; i++) {
      if (has && this.removed.has(`${id}:${this.nbr[i]}:${this.kind[i]}`)) continue
      yield [this.nbr[i], this.kind[i]]
    }
    const x = this.extra.get(id); if (x) yield* x
  }
  of(id: number, kind: number) { const r: number[] = []; for (const [n, k] of this.around(id)) if (k === kind && !r.includes(n)) r.push(n); return r }

  root(c: number): number { while (this.compAlias.has(c)) c = this.compAlias.get(c)!; return c }
  /** Families joined by edits since the last full computation. */
  joinEdited() { for (let x = 1; x <= this.n; x++) for (let e = this.off[x]; e < this.off[x + 1]; e++) if (this.comp[x] !== this.comp[this.nbr[e]]) this.join(x, this.nbr[e]) }
  familySize(id: number, c = this.component(id)) { return c > 0 ? this.sizes[c] : this.small.get(c) ?? 1 }
  component(id: number) { return this.root(this.comp[id]) }

  addPerson(id: number, o: { est?: number | null; fame?: number; hidden?: boolean }) {
    if (id > this.cap) throw new Error('Restart the server to make room for more people')
    this.n = Math.max(this.n, id); this.known.add(id)
    this.est[id] = o.est ?? NONE; this.fame[id] = o.fame ?? 0; this.hidden[id] = o.hidden ? 1 : 0
    this.comp[id] = -id
  }
  /** People added since the graph was loaded, and still there. */
  known = new Set<number>()
  dropPerson(id: number) { this.known.delete(id); const c = this.component(id); if (c > 0) this.sizes[c]--; else this.small.set(c, this.familySize(id) - 1); this.comp[id] = -id; this.hidden[id] = 1 }
  has(x: number, y: number, k: number) { for (const [n, kk] of this.around(x)) if (n === y && kk === k) return true; return false }
  addLink(type: 'P' | 'S' | 'B', a: number, b: number) {
    const ka = type === 'P' ? CHILD : type === 'S' ? SPOUSE : SIBLING
    const put = (x: number, y: number, k: number) => {
      this.removed.delete(`${x}:${y}:${k}`)
      for (const [n, kk] of this.around(x)) if (n === y && kk === k) return
      const l = this.extra.get(x); l ? l.push([y, k]) : this.extra.set(x, [[y, k]])
    }
    if (!this.has(a, b, ka)) this.edges++
    put(a, b, ka); put(b, a, flip(ka))
    this.join(a, b)
  }
  private join(a: number, b: number) { // the lower positive number is the larger family
    const ca = this.component(a), cb = this.component(b); if (ca === cb) return
    const [keep, drop] = ca > 0 && (cb <= 0 || ca < cb) ? [ca, cb] : cb > 0 ? [cb, ca] : [ca, cb]
    const both = this.familySize(a, ca) + this.familySize(b, cb); if (keep > 0) this.sizes[keep] = both; else this.small.set(keep, both)
    this.compAlias.set(drop, keep)
  }
  removeLink(type: 'P' | 'S' | 'B', a: number, b: number) {
    const ka = type === 'P' ? CHILD : type === 'S' ? SPOUSE : SIBLING
    if (this.has(a, b, ka)) this.edges--
    for (const [x, y, k] of [[a, b, ka], [b, a, flip(ka)]]) {
      const l = this.extra.get(x); if (l) this.extra.set(x, l.filter(([n, kk]) => !(n === y && kk === k)))
      this.removed.add(`${x}:${y}:${k}`)
    }
  }

  /** Shortest chain of parents, children and marriages between two people (search from both ends). */
  path(a: number, b: number, limit = 6_000_000): { ids: number[]; steps: Step[]; visited: number } | null {
    if (a === b) return { ids: [a], steps: [], visited: 1 }
    if (++this.stamp > 4e9) { this.seenA.fill(0); this.seenB.fill(0); this.stamp = 1 }
    const s = this.stamp
    this.seenA[a] = s; this.seenB[b] = s
    let fa = [a], fb = [b], meet = 0, visited = 2
    const grow = (front: number[], seen: Uint32Array, other: Uint32Array, from: Uint32Array, via: Uint8Array) => {
      const next: number[] = []
      for (const x of front) for (const [y, k] of this.around(x)) {
        if (seen[y] === s) continue
        seen[y] = s; from[y] = x; via[y] = k; visited++
        if (other[y] === s) { meet = y; return next }
        next.push(y)
      }
      return next
    }
    while (fa.length && fb.length && !meet && visited < limit) {
      if (fa.length <= fb.length) fa = grow(fa, this.seenA, this.seenB, this.fromA, this.viaA)
      else fb = grow(fb, this.seenB, this.seenA, this.fromB, this.viaB)
    }
    if (!meet) return null
    const ids = [meet], steps: Step[] = []
    for (let x = meet; x !== a; x = this.fromA[x]) { steps.unshift(this.viaA[x] as Step); ids.unshift(this.fromA[x]) }
    for (let x = meet; x !== b; x = this.fromB[x]) { steps.push(flip(this.viaB[x]) as Step); ids.push(this.fromB[x]) }
    return { ids, steps, visited }
  }

  /** Closest shared ancestor, if both people descend from someone on record. */
  blood(a: number, b: number, max = 400_000): { ids: number[]; steps: Step[]; ancestor: number; up: number; down: number } | null {
    const climb = (x: number) => {
      const d = new Map<number, [number, number]>([[x, [0, 0]]]); let f = [x], g = 0
      while (f.length && d.size < max) {
        const nx: number[] = []; g++
        for (const p of f) for (const [y, k] of this.around(p)) if (k === PARENT && !d.has(y)) { d.set(y, [g, p]); nx.push(y) }
        f = nx
      }
      return d
    }
    const da = climb(a), db = climb(b)
    let best = 0, sum = Infinity
    for (const [x, [ga]] of da) { const y = db.get(x); if (y && ga + y[0] < sum) { sum = ga + y[0]; best = x } }
    if (!best) return null
    const left = [best]; for (let x = best; x !== a;) { x = da.get(x)![1]; left.unshift(x) }
    const right: number[] = []; for (let x = best; x !== b;) { x = db.get(x)![1]; right.push(x) }
    return { ids: [...left, ...right], steps: [...left.slice(1).map(() => PARENT as Step), ...right.map(() => CHILD as Step)], ancestor: best, up: left.length - 1, down: right.length }
  }

  /** How many ancestors are on record, counted up to a limit. */
  reach(id: number, max = 2000) { const seen = new Set([id]); let f = [id]; while (f.length && seen.size < max) { const nx: number[] = []; for (const x of f) for (const [y, k] of this.around(x)) if (k === PARENT && !seen.has(y)) { seen.add(y); nx.push(y) } f = nx } return Math.min(max, seen.size - 1) }

  /** The nearest well-known people, with their distance. */
  nearest(id: number, want = 6, minFame = 60, limit = 1_500_000) {
    const seen = new Set([id]); let f = [id], d = 0; const out: { id: number; steps: number }[] = []
    while (f.length && out.length < want && seen.size < limit) {
      const nx: number[] = []; d++; const hits: number[] = []
      for (const x of f) for (const [y] of this.around(x)) if (!seen.has(y)) { seen.add(y); nx.push(y); if (this.fame[y] >= minFame && !this.hidden[y]) hits.push(y) }
      hits.sort((p, r) => this.fame[r] - this.fame[p]); for (const h of hits) out.push({ id: h, steps: d })
      f = nx
    }
    return out.slice(0, want)
  }
}
export const saveAngles = (a: Float32Array) => { mkdirSync(DATA, { recursive: true }); writeFileSync(DATA + '/angle.bin', Buffer.from(a.buffer, a.byteOffset, a.byteLength)) }
export { q }
