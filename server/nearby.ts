/** While a new server is still opening the whole tree, one person's family is read straight from the database, a generation at a time. */
import { CHILD, PARENT, SIBLING, SPOUSE } from './graph.ts'
import { q } from './db.ts'
/** What a page about one person needs to know about the tree. The full graph has all of it. */
export type View = { of(id: number, kind: number): number[]; component(id: number): number; familySize(id: number, c?: number): number; reach(id: number): number; angle: ArrayLike<number>; nearest?(id: number, want: number): { id: number; steps: number }[] }
export class Nearby implements View {
  angle = []; private links = new Map<number, [number, number][]>(); private families = new Map<number, number>(); private wanted = new Set<number>()
  private around(id: number) { const l = this.links.get(id); if (!l) this.wanted.add(id); return l ?? [] }
  of(id: number, kind: number) { return [...new Set(this.around(id).filter(l => l[1] === kind).map(l => l[0]))].sort((a, b) => a - b) }
  component(id: number) { return this.families.get(id) ?? -id }
  familySize() { return 0 }
  /** Only the ancestors read so far. */
  reach(id: number) { const s = new Set([id]); for (const x of s) for (const [y, k] of this.links.get(x) ?? []) if (k === PARENT) s.add(y); return s.size - 1 }
  /** Repeats the work until nothing it asks for is missing. */
  async settle<T>(work: () => T): Promise<T> {
    for (let i = 0; ; i++) {
      const r = work(), ids = [...this.wanted]; if (!ids.length || i > 24) return r
      this.wanted.clear(); for (const x of ids) this.links.set(x, [])
      const [ls, ps] = await Promise.all([q(`select type,a,b from link where a=any($1) and status<>'disputed' union all select type,a,b from link where b=any($1) and a<>all($1) and status<>'disputed'`, [ids]), q('select id, component from person where id=any($1)', [ids])])
      for (const p of ps) if (p.component != null) this.families.set(p.id, p.component)
      for (const { type: t, a, b } of ls) { this.links.get(a)?.push([b, t === 'P' ? CHILD : t === 'S' ? SPOUSE : SIBLING]); this.links.get(b)?.push([a, t === 'P' ? PARENT : t === 'S' ? SPOUSE : SIBLING]) }
    }
  }
}
