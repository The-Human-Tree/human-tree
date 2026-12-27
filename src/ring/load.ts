import type { Stats } from '../../shared/types.ts'
import { api, client } from '../lib.ts'
import shapeUrl from './shape.bin?url'
import idsUrl from './ids.bin?url'
import namesUrl from './names.bin?url'
const open = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error('The diagram could not be loaded'); return new Uint8Array(await new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) }
const join = (b: Uint8Array, at: number, n: number, size: number) => { const o = new Uint8Array(n * size); for (let k = 0; k < size; k++) for (let i = 0; i < n; i++) o[i * size + k] = b[at + k * n + i]; return o.buffer }
/** For each person drawn: angle (0 to 1), birth year, prominence, the next person on the way to Charlemagne (number 0), and how many steps away he is. Written by scripts/ring-pack.ts. */
export type Shape = { n: number; angle: Float32Array; est: Int16Array; fame: Uint8Array; up: Uint32Array; far: Uint16Array }
export type Who = { ids: Uint32Array; names: string[] }
let shape: Promise<Shape | null> | null = null, who: Promise<Who | null> | null = null
export const loadShape = () => (shape ??= open(shapeUrl).then(b => {
  const n = b.length / 11, turn = new Uint16Array(join(b, 0, n, 2)), angle = new Float32Array(n); let v = 0
  for (let i = 0; i < n; i++) { v = (v + turn[i]) & 65535; angle[i] = v / 65536 }
  return { n, angle, est: new Int16Array(join(b, n * 2, n, 2)), fame: b.slice(n * 4, n * 5), up: new Uint32Array(join(b, n * 5, n, 4)), far: new Uint16Array(join(b, n * 9, n, 2)) }
}).catch(() => { shape = null; return null }))
/** Names and entry numbers. They are larger, and needed only once someone points at the diagram. */
export const loadWho = () => (who ??= Promise.all([open(idsUrl), open(namesUrl), client.fetchQuery({ queryKey: ['/stats'], queryFn: () => api<Stats>('/stats') }).catch(() => null)]).then(([b, t, s]) => {
  const ids = new Uint32Array(join(b, 0, b.length / 4, 4)), names = new TextDecoder().decode(t).split('\n'), gone = new Set(s?.gone); if (gone.size) ids.forEach((id, i) => { if (gone.has(id)) names[i] = '' }) // hidden since the site was built
  return { ids, names }
}).catch(() => { who = null; return null }))
