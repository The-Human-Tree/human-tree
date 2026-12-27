import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { brotliCompressSync } from 'node:zlib'
const pages: Record<string, [string, number[]]> = { '': ['not found', []], '/lists': ['<ul><li><a href="/lists/a">A</a><span> note</span></li><li><a href="/lists/b">B</a></li></ul><a class="face-card" href="/lists/b"><b>B</b></a>', []], '/lists/a': ['page a', [1, 2]], '/lists/b': ['page b', [3]] }
const dir = mkdtempSync(tmpdir() + '/pages-'), parts: Buffer[] = [], index: Record<string, [number, number, number[]]> = {}; let at = 0
for (const [p, [html, who]] of Object.entries(pages)) { const z = brotliCompressSync(html); index[p] = [at, z.length, who]; parts.push(z); at += z.length }
writeFileSync(dir + '/pages.json', JSON.stringify(index)); writeFileSync(dir + '/pages.bin', Buffer.concat(parts)); process.env.PAGES_DIR = dir
let gone: number[] | null = []; globalThis.fetch = (async () => { if (!gone) throw new Error('offline'); return new Response(JSON.stringify({ gone })) }) as typeof fetch
const send = (await import('../server/pages.ts')).default
async function get(url: string) { let status = 0, kept = '', body = ''; await send({ url, method: 'GET' } as any, { writeHead: (s: number, h: any) => { status = s; kept = h['vercel-cdn-cache-control'] }, end: (b: string) => { body = b } } as any); return { status, kept, body } }

test('sends a finished page, and says when there is none', async () => {
  gone = []; assert.equal((await get('/lists/a?x=1')).body, 'page a'); assert.match((await get('/lists/a/')).kept, /31536000/); assert.equal((await get('/lists/zzz')).status, 404)
})
test('takes down the pages that name someone who was hidden, and the links to them', async () => {
  gone = [3]; const b = await get('/lists/b'), l = await get('/lists')
  assert.equal(b.status, 410); assert.equal(b.body, 'not found'); assert.equal(l.status, 200); assert.equal(l.body, '<ul><li><a href="/lists/a">A</a><span> note</span></li></ul>'); assert.equal((await get('/lists/a')).status, 200)
})
test('keeps a page only briefly while it is unknown who was hidden', async () => { gone = null; const a = await get('/lists/a'); assert.equal(a.status, 200); assert.match(a.kept, /max-age=60$/) })
