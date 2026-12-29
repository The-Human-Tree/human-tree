import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import type { Stats } from '../shared/types.ts'
import { client, prefetchPerson, useApi, useTitle } from './lib.ts'
import { Logo, Picker } from './ui/bits.tsx'
import { GitHub, Icon, REPO } from './ui/kit.tsx'
import Home from './pages/Home.tsx'
import PersonPage from './pages/Person.tsx'
import Connect from './pages/Connect.tsx'
import Add from './pages/Add.tsx'
import Family, { Families } from './pages/Family.tsx'
import Help from './pages/Help.tsx'
import About from './pages/About.tsx'
import Changes from './pages/Changes.tsx'
import WithAI from './pages/WithAI.tsx'
import Privacy from './pages/Privacy.tsx'
import Terms from './pages/Terms.tsx'
import Developers from './pages/Developers.tsx'
import Contact from './pages/Contact.tsx'
import Admin from './pages/Admin.tsx'
import Landing from './landing/Landing.tsx'

/** Names only the sources that this copy of the tree holds. */
function Credit() { const { data: s } = useApi<Stats>('/stats'), dutch = s?.sources.some(x => x.source === 'openarchives'); return <p className="credit">Data from <a href="https://www.wikidata.org">Wikidata</a> (CC0){dutch && <>, <a href="https://www.openarchieven.nl">Open Archives</a> (CC BY-SA 4.0) and <Link to="/about#sources">other archives</Link></>}. Photographs from Wikimedia Commons.</p> }
function Shell() {
  const loc = useLocation(), nav = useNavigate(), home = loc.pathname === '/', [menu, setMenu] = useState(false)
  const { data: me } = useApi<{ name: string; mePerson: number | null; added: number; trees: number } | null>('/me')
  useEffect(() => { setMenu(false); if (!loc.hash) window.scrollTo(0, 0) }, [loc.pathname])
  // a person's page begins to load as soon as the pointer rests on a link to it
  useEffect(() => {
    let t = 0; const over = (e: Event) => { const el = (e.target as Element).closest?.('a[href^="/person/"],[data-person]'), id = Number(el?.getAttribute('data-person') ?? el?.getAttribute('href')?.split('/')[2]); clearTimeout(t); if (id) t = window.setTimeout(() => prefetchPerson(id), e.type === 'pointerdown' ? 0 : 70) }
    document.addEventListener('pointerover', over); document.addEventListener('pointerdown', over); return () => { clearTimeout(t); document.removeEventListener('pointerover', over); document.removeEventListener('pointerdown', over) }
  }, [])
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <Link to="/" className="brand"><Logo />Human Tree</Link>
        {!home && <div className="top-search"><Picker label="Search for a person" placeholder="Search by name or by name and birth year" onPick={p => nav(`/person/${p.id}`)} /></div>}
        <button className="icon-btn plain menu-btn" aria-expanded={menu} aria-label="Menu" onClick={() => setMenu(!menu)}><Icon name={menu ? 'close' : 'menu'} size={24} /></button>
        <nav className={menu ? 'open' : ''}><NavLink to="/connect">Relationships</NavLink><NavLink to="/help">Review</NavLink><NavLink to="/ai">Use with AI</NavLink><NavLink to="/about">About</NavLink><a className="hub icon-btn plain" href={REPO} data-tip="Source code on GitHub" data-side="below"><GitHub /><span>Source code on GitHub</span></a><NavLink to="/add" className="btn small">Add family</NavLink>{!!me?.trees && <NavLink to="/family" className="me">Your trees</NavLink>}{me?.mePerson && <NavLink to={`/person/${me.mePerson}`} className="me" title="View your entry">{me.name}</NavLink>}</nav>
      </header>
      <main id="main"><Outlet /></main>
      {!/^\/person\//.test(loc.pathname) && <footer className="foot"><div><Link to="/" className="brand"><Logo />Human Tree</Link><p>A project to map everyone who has ever lived</p></div><div className="foot-links"><Link to="/family-trees">Family trees</Link><Link to="/related">Relationships</Link><Link to="/lists">Lists</Link><Link to="/ai">Use with AI</Link><Link to="/developers">API and data</Link><Link to="/about">About Human Tree</Link><Link to="/changes">Recent changes</Link><Link to="/help">Review</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link><Link to="/contact">Contact</Link><a className="with-icon" href={REPO}><GitHub size={17} />Source code</a></div><Credit /></footer>}
    </>
  )
}
const ToPerson = () => <Navigate to={`/person/${useParams().id}`} replace />
function Lost() { useTitle('Page not found'); return <div className="page narrow"><h1>Page not found</h1><p>No page exists at this address. Search for a person above or return to the <Link to="/">main page</Link>.</p></div> }
export const App = () => (
  <QueryClientProvider client={client}><Routes><Route element={<Shell />}>
    <Route index element={<Home />} /><Route path="person/:id" element={<PersonPage />} /><Route path="connect" element={<Connect />} /><Route path="tree/:id" element={<ToPerson />} />
    <Route path="add" element={<Add />} /><Route path="family" element={<Families />} /><Route path="family/:id" element={<Family />} /><Route path="help" element={<Help />} /><Route path="about" element={<About />} /><Route path="changes" element={<Changes />} /><Route path="ai" element={<WithAI />} /><Route path="privacy" element={<Privacy />} /><Route path="terms" element={<Terms />} /><Route path="developers" element={<Developers />} /><Route path="contact" element={<Contact />} /><Route path="admin" element={<Admin />} />{['family-trees', 'related', 'lists'].map(p => <Route key={p} path={`${p}/:page?`} element={<Landing />} />)}<Route path="*" element={<Lost />} />
  </Route></Routes></QueryClientProvider>
)
