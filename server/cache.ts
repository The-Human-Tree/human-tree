/**
 * Online, answers that are the same for everyone are kept in Vercel's cache, close to visitors, and thrown away whenever the public tree changes.
 * Nothing sent for one contributor is ever kept: their requests carry `me` in the address, which gives them a separate entry, and are marked private.
 */
import type { FastifyInstance } from 'fastify'
import { dangerouslyDeleteByTag, waitUntil } from '@vercel/functions'
const DAY = 86_400
const SHARED = new Set(['stats', 'search', 'cards', 'by-ext', 'person/:id', 'person/:id/history', 'tree/:id', 'path', 'islands', 'flagged', 'matches', 'changes', 'v1/people', 'v1/people/:id', 'v1/people/:id/tree', 'v1/search', 'v1/relationship', 'v1/stats'].map(x => '/api/' + x))
const CHANGES = new Set(['/api/family', '/api/person/:id', '/api/matches/:id', '/api/flagged/:id', '/api/revert/:id', '/api/trees/:id/publish', '/api/trees/:id/withdraw', '/api/admin/person/:id', '/api/admin/contributors/:id', '/api/admin/contributors/:id/undo'])
const rest = (ms: number) => new Promise(f => setTimeout(f, ms))
/** Drops every kept answer, after the public tree has changed. */
export const clear = async () => { for (let i = 0; i < 3; i++) try { return await dangerouslyDeleteByTag('tree') } catch (e) { console.error('cache not cleared:', (e as Error).message); await rest(250 * (i + 1)) } }
export const shared = (r: any) => r.method === 'GET' && !r.headers['x-contributor'] && !('me' in (r.query ?? {})) && SHARED.has(r.routeOptions?.url)
export function useCache(app: FastifyInstance) {
  app.addHook('onSend', async (r: any, rep, body) => {
    const url = r.routeOptions?.url
    if (rep.statusCode === 200 && shared(r) && !(typeof body === 'string' && body.startsWith('{"partial":true'))) rep.headers({ 'cache-control': 'public, max-age=0, must-revalidate', 'vercel-cdn-cache-control': `public, max-age=${DAY}, stale-while-revalidate=${30 * DAY}`, 'vercel-cache-tag': 'tree' })
    else if (rep.statusCode === 200 && r.method === 'GET' && url === '/api/read') rep.headers({ 'cache-control': 'public, max-age=0, must-revalidate', 'vercel-cdn-cache-control': `public, max-age=60, stale-while-revalidate=${DAY}` })
    else if (!rep.hasHeader('cache-control')) rep.header('cache-control', 'private, no-store')
    // everything is dropped before the contributor hears that the change is saved, so nobody is shown what was just hidden or removed
    if (r.method !== 'GET' && rep.statusCode < 300 && (CHANGES.has(url) || (r.method === 'PATCH' && url === '/api/contributor'))) {
      await clear()
      waitUntil(rest(6000).then(clear)) // once more, for an answer that was already being prepared when the change was made
    }
    return body
  })
}
