/** Shows a page that was made in advance. Its HTML is already in the document, or is fetched when someone arrives from another page. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useTitle } from '../lib.ts'
import { Bone, Wait } from '../ui/bits.tsx'
type Made = { html: string; title?: string }
const kept = new Map<string, Made>(), clean = (p: string) => p.replace(/(.)\/$/, '$1')
/** While the site is being built, the page to put in the frame. */
export const making: { html?: string } = {}
const here = () => { const el = typeof document === 'undefined' ? null : document.getElementById('made'); if (el && !kept.size) kept.set(clean(location.pathname), { html: el.innerHTML, title: document.title.replace(/ · Human Tree$/, '') }) }
export default function Landing() {
  here(); const path = clean(useLocation().pathname), nav = useNavigate(), box = useRef<HTMLDivElement>(null), [, redraw] = useState(0), [lost, setLost] = useState(''), made = making.html !== undefined ? { html: making.html } as Made : kept.get(path)
  useTitle(made?.title ?? (lost === path ? 'Page not found' : undefined))
  useEffect(() => { if (made) return; const stop = new AbortController()
    fetch(path, { signal: stop.signal }).then(async r => { const d = r.ok ? new DOMParser().parseFromString(await r.text(), 'text/html') : null, el = d?.getElementById('made'); if (!el) return setLost(path); kept.set(path, { html: el.innerHTML, title: d!.title.replace(/ · Human Tree$/, '') }); redraw(x => x + 1) }).catch(e => { if (e.name !== 'AbortError') setLost(path) }); return () => stop.abort() }, [path, !made])
  useLayoutEffect(() => { const el = box.current; if (!el) return
    const me = el.querySelector<HTMLElement>('.fam-card.me'), wide = me?.closest<HTMLElement>('.fam-scroll'); if (me && wide) wide.scrollLeft = me.offsetLeft + 100 - wide.clientWidth / 2
    const drop = (i: HTMLImageElement) => { i.closest('.face')?.classList.remove('has-photo'); i.remove() }, bad = (e: Event) => { if (e.target instanceof HTMLImageElement) drop(e.target) }
    for (const i of el.querySelectorAll('img')) if (i.complete && !i.naturalWidth && i.currentSrc) drop(i)
    el.addEventListener('error', bad, true); return () => el.removeEventListener('error', bad, true) }, [made?.html])
  // links to other parts of the site open without loading the whole page again
  const follow = (e: React.MouseEvent) => { const a = (e.target as Element).closest('a'); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.origin !== location.origin) return; e.preventDefault(); nav(a.pathname + a.search + a.hash) }
  if (made) return <div id="made" ref={box} onClick={follow} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: made.html }} />
  if (lost === path) return <div className="page narrow"><h1>Page not found</h1><p>No page exists at this address. Search for a person above or return to the <Link to="/">main page</Link>.</p></div>
  return <Wait className="page made"><h1><Bone w="60%" h={40} /></h1><p className="intro"><Bone w="40%" /></p></Wait>
}
