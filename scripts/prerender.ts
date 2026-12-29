/** Builds the common pages in advance, so that they are complete before any script runs. Run after `vite build`. */
import { readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
const out = process.argv[2], server = process.argv[3]
const { render, PAGES } = await import(server) as { render: (u: string) => string; PAGES: Record<string, string> }
const TITLE: Record<string, string> = { help: 'Review records', 'help-doubtful': 'Review records', 'help-missing': 'Review records', add: 'Add a family tree', connect: 'Find a relationship', about: 'About Human Tree', changes: 'Recent changes', ai: 'Use with AI', developers: 'API and data', privacy: 'Privacy policy', terms: 'Terms of use' }
const fonts = readdirSync(out + '/assets').filter(f => /^(young-serif-latin-400-normal|atkinson-hyperlegible-next-latin-wght-normal)-.*\.woff2$/.test(f)), pic = (n: RegExp) => '/assets/' + readdirSync(out + '/assets').find(f => n.test(f))
if (fonts.length !== 2) throw new Error('The fonts were not found')
let html = readFileSync(out + '/index.html', 'utf8')
// The styles are part of the page, which saves a request before anything can be drawn.
html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/, (_, h) => `<style>${readFileSync(out + h, 'utf8')}</style>`)
/** Asks for the data that a page needs while its script is still loading. src/lib.ts picks the answers up. */
const early = `<script>try{if(!localStorage.getItem('human-tree-contributor')){var p=location.pathname,s=new URLSearchParams(location.search),l=[],m=p.match(/^\\/person\\/(\\d+)$/),h=s.get('show');if(m)l=['/person/'+m[1],'/tree/'+m[1]+'?up=3&down=1'];else if(p=='/help')l=[h=='doubtful'?'/flagged?limit=30':h=='missing'?'/islands?limit=48':'/matches?limit=8'+(s.get('person')?'&person='+s.get('person'):'')];else if(p=='/changes')l=['/changes'];else if(p=='/add')l=['/read'];else if(p=='/connect'&&s.get('a')&&s.get('b'))l=['/path?a='+s.get('a')+'&b='+s.get('b')];window.__early={};l.forEach(function(u){(__early[u]=fetch('/api'+u)).catch(function(){})})}}catch(e){}</script>`
html = html.replace('</title>', `</title>${fonts.map(f => `<link rel="preload" href="/assets/${f}" as="font" type="font/woff2" crossorigin>`).join('')}${early}`)
for (const [name, url] of [...Object.entries(PAGES), ['shell', '/family']] as const) {
  let page = html; const path = url.split('?')[0]
  if (TITLE[name]) page = page.replace('<title>Human Tree</title>', `<title>${TITLE[name]} · Human Tree</title>`)
  if (name !== 'person' && name !== 'shell') page = page.replace('href="https://thehumantree.org/"', `href="https://thehumantree.org${path === '/' ? '/' : path}"`)
  if (name === 'index') page = page.replace('</head>', `<link rel="preload" href="${pic(/^shape-.*\.bin$/)}" as="fetch" crossorigin></head>`)
  // for other addresses only the frame of the page is known in advance
  let body = render(url); if (name === 'shell') body = body.replace(/<main id="main">[\s\S]*<\/main>/, '<main id="main"></main>')
  page = page.replace('<div id="root"></div>', () => `<div id="root" data-page="${name}">${body}</div>`); writeFileSync(`${out}/${name}.html`, page); console.log(name, Math.round(page.length / 1000), 'KB')
}
rmSync(server)
