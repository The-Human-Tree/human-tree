/** Sends the pages made in advance (scripts/pages). It never touches the database or the tree, so search engines can read every page without waking either.
 *  Vercel keeps each page close to visitors until the public tree changes. A page that names someone who was hidden since is then taken down, and links to it are removed. */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { readFileSync } from 'node:fs'
import { brotliDecompressSync } from 'node:zlib'
const DIR = process.env.PAGES_DIR ?? '/var/task', STATS = (process.env.API_URL ?? 'https://thehumantree.org') + '/api/stats'
const index = JSON.parse(readFileSync(DIR + '/pages.json', 'utf8')) as Record<string, [number, number, number[]]>, pack = readFileSync(DIR + '/pages.bin')
/** Everyone hidden since the tree was loaded, or null when that can't be found out. The answer is one that Vercel keeps too. */
const hidden = () => fetch(STATS, { signal: AbortSignal.timeout(6000) }).then(r => (r.ok ? r.json() : null)).then((s: any) => (Array.isArray(s?.gone) ? new Set<number>(s.gone) : null)).catch(() => null)
export default async (req: IncomingMessage, res: ServerResponse) => {
  const path = (req.url ?? '').split('?')[0].replace(/(.)\/$/, '$1'), known = path !== '' && Object.hasOwn(index, path), gone = known ? await hidden() : null
  const down = gone?.size ? new Set(Object.keys(index).filter(p => index[p][2].some(x => gone.has(x)))) : null, found = known && !down?.has(path), [at, size] = index[found ? path : '']
  let html = brotliDecompressSync(pack.subarray(at, at + size)).toString()
  if (found && down?.size) html = html.replace(/<li><a href="([^"]+)">(?:(?!<\/li>).)*<\/li>|<a class="face-card" href="([^"]+)">(?:(?!<\/a>).)*<\/a>/gs, (all, a, b) => (down.has(a ?? b) ? '' : all))
  // Until it is known who was hidden, a page is kept only briefly
  res.writeHead(found ? 200 : known ? 410 : 404, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate', 'vercel-cdn-cache-control': `public, max-age=${found && gone ? 31_536_000 : found ? 60 : 300}`, 'vercel-cache-tag': 'tree' })
  res.end(req.method === 'HEAD' ? undefined : html)
}
