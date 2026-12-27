/** Draws the small still picture of the diagram that is shown until the live one is ready. Needs the site running (npm run dev). */
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
const b = await chromium.launch(), p = await (await b.newContext({ deviceScaleFactor: 2 })).newPage(); await p.goto((process.env.WEB ?? 'http://localhost:5180') + '/about')
const out = await p.evaluate(async () => {
  const load = '/src/ring/load.ts', gl = '/src/ring/gl.ts', s = await (await import(load)).loadShape(), { painter } = await import(gl)
  const draw = (px: number, css: number, q: number, dim: number) => { const c = document.createElement('canvas'); c.width = c.height = px; painter(c, s)({ x: css / 2, y: css / 2, R: css / 2.08, rot: 0, w: css, h: css, zoom: 1, dim, upto: 1.1, wave: 9 }); const o = document.createElement('canvas'); o.width = o.height = px; const x = o.getContext('2d')!; x.fillStyle = '#e9f5e0'; x.fillRect(0, 0, px, px); x.drawImage(c, 0, 0); return o.toDataURL('image/webp', q).split(',')[1] }
  return { poster: draw(720, 520, 0.32, 0.62) }
})
for (const [k, v] of Object.entries(out)) { const x = Buffer.from(v, 'base64'); writeFileSync(`src/ring/${k}.webp`, x); console.log(k, Math.round(x.length / 1000), 'KB') }
await b.close()
