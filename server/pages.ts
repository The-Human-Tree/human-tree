/** Sends the pages made in advance (scripts/pages). It never touches the database or the tree, so search engines can read every page without waking either. Vercel keeps each page close to visitors until the next deployment. */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { readFileSync } from 'node:fs'
import { brotliDecompressSync } from 'node:zlib'
const DIR = process.env.PAGES_DIR ?? '/var/task', index = JSON.parse(readFileSync(DIR + '/pages.json', 'utf8')) as Record<string, [number, number]>, pack = readFileSync(DIR + '/pages.bin')
export default (req: IncomingMessage, res: ServerResponse) => {
  const path = (req.url ?? '').split('?')[0].replace(/(.)\/$/, '$1'), found = path !== '' && Object.hasOwn(index, path), [at, size] = index[found ? path : '']
  res.writeHead(found ? 200 : 404, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate', 'vercel-cdn-cache-control': `public, max-age=${found ? 31_536_000 : 300}` })
  res.end(req.method === 'HEAD' ? undefined : brotliDecompressSync(pack.subarray(at, at + size)))
}
