import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource/young-serif'
import '@fontsource-variable/atkinson-hyperlegible-next'
import './app.css'
import { App } from './App.tsx'
import { built } from './start/paths.ts'
import { countVisits } from './visits.ts'
const root = document.getElementById('root')!, page = root.dataset.page, app = <StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>
// The common pages arrive already built (scripts/prerender.ts). Others are drawn here.
if (page && page === built(location.pathname, location.search)) hydrateRoot(root, app); else createRoot(root).render(app)
countVisits()
// At the first sign of a person, wake the server and the database, so that a search is quick. Pages made in advance need neither until a search begins.
const SIGNS = page === 'made' ? ['focusin'] : ['pointermove', 'pointerdown', 'keydown', 'scroll']
const wake = () => { for (const e of SIGNS) removeEventListener(e, wake); fetch('/api/warm').catch(() => {}) }
for (const e of SIGNS) addEventListener(e, wake, { passive: true })
