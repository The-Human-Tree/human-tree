import { useEffect, useState, useSyncExternalStore } from 'react'
import { QueryClient, useQuery } from '@tanstack/react-query'
import type { Card } from '../shared/types.ts'
import saved from './start/home.json'
/** The main page's data as it was when the site was built. Shown at once, then refreshed. */
export const SAVED = saved as Record<string, any>
export const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } } })
const KEY = 'human-tree-contributor'
export const token = () => (typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY))
export const dropToken = () => localStorage.removeItem(KEY)
export const setToken = (t: string) => { localStorage.setItem(KEY, t); client.invalidateQueries() }
export async function api<T = any>(path: string, init?: { method?: string; body?: unknown; text?: string; signal?: AbortSignal }): Promise<T> {
  const headers: Record<string, string> = {}, t = token(), read = !init?.method && !init?.body && init?.text == null
  if (t) { headers['x-contributor'] = t; if (read) path += (path.includes('?') ? '&' : '?') + 'me=1' } // a separate address, so that a contributor's own answers never share a cache with everyone else's
  else if (read && path in NOBODY) return NOBODY[path] as T
  let body: string | undefined
  if (init?.text != null) { headers['content-type'] = 'text/plain'; body = init.text } else if (init?.body !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(init.body) }
  let r: Response
  try { r = (read && !t ? await early(path) : undefined) ?? await fetch('/api' + path, { method: init?.method ?? (body ? 'POST' : 'GET'), headers, body, signal: init?.signal }) }
  catch (e) { if ((e as Error).name === 'AbortError') throw e; throw new Error(import.meta.env.DEV ? 'The server is not responding. If it is not running, start it with “npm run dev”.' : 'The server is not responding. Check the internet connection and try again.') }
  const txt = await r.text(); let j: any = null; try { j = txt ? JSON.parse(txt) : null } catch { /* not json */ }
  if (r.status === 401 && t) localStorage.removeItem(KEY) // the server doesn't know this signature, so ask for a name again
  if (!r.ok) throw Object.assign(new Error(j?.error ?? (r.status === 413 ? 'This tree is too large to send. Divide the file and add the parts separately.' : 'The server is starting. Try again in a few seconds.')), { status: r.status })
  if (read) remember(j)
  return j
}
/** What a browser that has contributed nothing would be told, without asking. */
const NOBODY: Record<string, unknown> = { '/me': null, '/trees': [] }
/** Requests that the page itself began while this script was still on its way. Each is used once. */
const early = (path: string) => { const all = (window as any).__early as Record<string, Promise<Response>> | undefined, r = all?.[path]; if (r) delete all![path]; return r?.catch(() => undefined) as Promise<Response> | undefined }
/** Everyone seen so far in a list, a search or a tree, so that their page can open with their name and picture already in place. */
const seen = new Map<number, Card>()
export const known = (id: number) => seen.get(id)
export function remember(x: any, depth = 0) {
  if (!x || typeof x !== 'object' || depth > 5) return
  if (Array.isArray(x)) { for (const y of x) remember(y, depth + 1); return }
  if (typeof x.id === 'number' && typeof x.name === 'string' && 'est' in x) seen.set(x.id, x)
  for (const k in x) if (typeof x[k] === 'object') remember(x[k], depth + 1)
}
/** Begins loading a person's page before it is opened. */
export const prefetchPerson = (id: number) => { for (const path of [`/person/${id}`, `/tree/${id}?up=3&down=1`]) client.prefetchQuery({ queryKey: [path], queryFn: () => api(path) }) }
/** What the main page was built with. A person's page is built without anyone, and its first drawing has to match. */
const ready = (path: string) => (typeof location !== 'undefined' && location.pathname.startsWith('/person/') ? undefined : SAVED[path])
export const useApi = <T,>(path: string | null, opt: { keep?: boolean } = {}) =>
  useQuery<T>({ queryKey: [path], queryFn: ({ signal }) => api<T>(path!, { signal }), enabled: !!path, refetchInterval: q => ((q.state.data as any)?.partial ? 1500 : false), initialData: path ? ready(path) : undefined, initialDataUpdatedAt: 1, placeholderData: opt.keep ? (p => p) : undefined })
export const n = (x: number) => x.toLocaleString('en')
export const millions = (x: number) => (x >= 1e6 ? `${(x / 1e6).toFixed(1).replace(/\.0$/, '')} million` : n(x))
export const plural = (x: number, one: string, many = one + 's') => `${n(x)} ${x === 1 ? one : many}`
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export function year(d: string | null | undefined): string | null {
  if (!d) return null
  const m = d.match(/^(about )?(-?)(\d{1,4})/); if (!m) return d
  return `${m[1] ? 'c. ' : ''}${+m[3]}${m[2] ? ' BC' : ''}`
}
export function date(d: string | null | undefined): string | null {
  if (!d) return null
  const m = d.match(/^(-?\d{4})-(\d\d)(?:-(\d\d))?$/); if (!m) return d.startsWith('about') ? 'around ' + year(d)!.replace('c. ', '') : year(d)
  return `${m[3] ? +m[3] + ' ' : ''}${MON[+m[2] - 1]} ${year(m[1])}`
}
export function life(p: Pick<Card, 'born' | 'died' | 'est' | 'living' | 'private'>): string {
  if (p.private) return 'Details hidden'
  const b = year(p.born), d = year(p.died)
  if (b && d) return `${b} – ${d}`; if (b) return p.living ? `Born ${b}` : `Born ${b}`; if (d) return `Died ${d}`
  return p.est != null ? `Lived around ${p.est < 0 ? -p.est + ' BC' : Math.round(p.est / 10) * 10}` : 'Dates unknown'
}
export const photo = (path: string, w: number) => { const f = encodeURIComponent(path.slice(5)), as = /\.svg$/i.test(path) ? '.png' : /\.(tiff?|pdf|djvu)$/i.test(path) ? '.jpg' : ''; return `https://upload.wikimedia.org/wikipedia/commons/thumb/${path.slice(0, 5)}${f}/${w}px-${f}${as}` }
/** Slower address that redirects; works for pictures smaller than the thumbnail we asked for. */
export const photoFallback = (path: string, w: number) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(path.slice(5))}?width=${w}`
export const ago = (iso: string) => { const s = (Date.now() - +new Date(iso)) / 1000; return s < 60 ? 'just now' : s < 3600 ? plural(Math.floor(s / 60), 'minute') + ' ago' : s < 86400 ? plural(Math.floor(s / 3600), 'hour') + ' ago' : new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' }) }
export function useTitle(t?: string) {
  useEffect(() => { document.title = t ? `${t} · Human Tree` : 'Human Tree' }, [t])
  useEffect(() => { document.querySelector('link[rel=canonical]')?.setAttribute('href', 'https://thehumantree.org' + location.pathname) }) // the site's main address, wherever it is opened
}
export function useDebounced<T>(v: T, ms: number) { const [d, set] = useState(v); useEffect(() => { const t = setTimeout(() => set(v), ms); return () => clearTimeout(t) }, [v, ms]); return d }
/** The width is unknown when a page is built in advance, so a wide window is assumed until the browser answers. */
export const useWide = (px = 900) => useSyncExternalStore(f => { addEventListener('resize', f); return () => removeEventListener('resize', f) }, () => innerWidth > px, () => true)
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const SOURCE: Record<string, { name: string; licence: string }> = {
  wikidata: { name: 'Wikidata', licence: 'CC0' }, openarchives: { name: 'Open Archives', licence: 'CC BY-SA 4.0' }, community: { name: 'a contributor', licence: 'CC BY-SA 4.0' },
}

/** Reads a response that arrives one line of JSON at a time. */
export async function lines(path: string, body: unknown, on: (x: any) => void, signal?: AbortSignal) {
  const r = await fetch('/api' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal })
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? (r.status === 413 ? 'These documents are too large to read together. Add fewer at a time.' : 'The server is not responding. Try again in a few seconds.'))
  const rd = r.body!.pipeThrough(new TextDecoderStream()).getReader(); let buf = ''
  for (;;) { const { value, done } = await rd.read(); buf += value ?? ''; const parts = buf.split('\n'); buf = parts.pop()!; for (const p of parts) if (p) { const x = JSON.parse(p); if (x.error) throw new Error(x.error); on(x) } if (done) break }
}
export function download(name: string, text: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
