/** Turns the prepared content into finished pages, packed into one file, and writes the sitemap. Run after `vite build`, before scripts/prerender.ts.
 *  The pages are packed because Vercel's free plan limits the size of a deployment, most of which is the tree itself. server/pages.ts opens the pack. */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { brotliCompressSync } from 'node:zlib'
import type { Page, Who } from '../../src/landing/types.ts'
const [, , out, server, source, target] = process.argv, SITE = 'https://thehumantree.org'
const { renderMade, render } = await import(server) as { renderMade: (d: Page) => string; render: (u: string) => string }
const { pages, people } = JSON.parse(readFileSync(source, 'utf8')) as { pages: Page[]; people: number[] }
// Someone may have been hidden or removed since the content was prepared. Their pages are left out until it is prepared again.
const live = await fetch(`${process.env.API_URL ?? SITE}/api/stats`).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))) as { gone?: number[] }
const gone = new Set((live.gone ?? []).filter(x => people.includes(x))), names = (p: Page) => !!p.names?.some(x => gone.has(x))
const made = gone.size ? pages.filter(p => !names(p)) : pages, left = new Set(made.map(p => p.path)); if (gone.size) console.log(`${pages.length - made.length} pages left out: ${gone.size} people were hidden`)
if (gone.size) for (const p of made) { if (p.kind === 'index') for (const g of p.groups) g.links = g.links.filter(l => left.has(l.to)); else p.related = p.related.filter(l => left.has(l.to)); if (p.kind === 'index') p.faces = p.faces.filter(f => !gone.has(f.id)) }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fonts = readdirSync(out + '/assets').filter(f => /^(young-serif-latin-400-normal|atkinson-hyperlegible-next-latin-wght-normal)-.*\.woff2$/.test(f))
const frame = readFileSync(out + '/index.html', 'utf8').replace('</title>', `</title>${fonts.map(f => `<link rel="preload" href="/assets/${f}" as="font" type="font/woff2" crossorigin>`).join('')}`)
const set = (html: string, find: RegExp, value: string) => { if (!find.test(html)) throw new Error(`The page frame has no ${find}`); return html.replace(find, (_, a, b) => a + esc(value) + b) }
const brief = (p: Who) => ({ '@type': 'Person', name: p.name, ...(p.page ? { url: SITE + p.page } : {}) }), day = (d: string | null) => (d && /^\d{4}(-\d\d){0,2}$/.test(d) ? d : undefined)
function data(d: Page) {
  const hub = { person: ['/family-trees', 'Family trees'], house: ['/family-trees', 'Family trees'], pair: ['/related', 'Relationships'], list: ['/lists', 'Lists'], index: null }[d.kind], item = (i: number, name: string, path: string) => ({ '@type': 'ListItem', position: i, name, item: SITE + path })
  const all: object[] = [{ '@type': 'BreadcrumbList', itemListElement: hub ? [item(1, hub[1], hub[0]), item(2, d.title, d.path)] : [item(1, d.title, d.path)] }]
  if (d.kind === 'person') all.push({ '@type': 'Person', name: d.p.name, url: SITE + d.path, description: d.p.description ?? undefined, birthDate: day(d.p.born), deathDate: day(d.p.died), sameAs: [`https://www.wikidata.org/wiki/${d.qid}`, `https://en.wikipedia.org/wiki/${d.wiki}`], parent: d.parents.map(brief), sibling: d.siblings.map(s => brief(s.p)), spouse: d.marriages.flatMap(m => (m.spouse ? [brief(m.spouse)] : [])), children: d.marriages.flatMap(m => m.children.map(brief)) })
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': all }).replace(/</g, '\\u003c')}</script>`
}
const index: Record<string, [number, number, number[]]> = {}, parts: Buffer[] = []; let at = 0, plain = 0, widest = 0
const add = (path: string, html: string, who: number[] = []) => { const z = brotliCompressSync(html); index[path] = [at, z.length, who]; parts.push(z); at += z.length; plain += html.length; widest = Math.max(widest, html.length) }
for (const d of made) {
  let html = frame
  html = set(html, /(<title>)[^<]*(<\/title>)/, `${d.title} · Human Tree`); html = set(html, /(<meta name="description" content=")[^"]*(")/, d.about)
  html = set(html, /(<meta property="og:title" content=")[^"]*(")/, d.title); html = set(html, /(<meta property="og:description" content=")[^"]*(")/, d.about); html = set(html, /(<link rel="canonical" href=")[^"]*(")/, SITE + d.path)
  html = html.replace('</head>', () => `<meta property="og:url" content="${SITE + d.path}">${data(d)}</head>`)
  add(d.path, html.replace('<div id="root"></div>', () => `<div id="root" data-page="made">${renderMade(d)}</div>`), d.names)
}
// for an address with no page: only the frame, marked as not found
add('', frame.replace('</head>', '<meta name="robots" content="noindex"></head>').replace('<div id="root"></div>', () => `<div id="root" data-page="shell">${render('/family').replace(/<main id="main">[\s\S]*<\/main>/, '<main id="main"></main>')}</div>`))
mkdirSync(target, { recursive: true }); writeFileSync(target + '/pages.json', JSON.stringify(index)); writeFileSync(target + '/pages.bin', Buffer.concat(parts))
const date = statSync(source).mtime.toISOString().slice(0, 10), urls = ['/', '/about', '/connect', '/add', '/ai', '/developers', '/privacy', '/terms', ...made.map(p => p.path)]
writeFileSync(out + '/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE}${u}</loc>${u.length > 8 ? `<lastmod>${date}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`)
console.log(`${made.length} pages, ${Math.round(at / 1000)} KB packed, ${Math.round(plain / made.length / 1000)} KB each on average, ${Math.round(widest / 1000)} KB at most`)
