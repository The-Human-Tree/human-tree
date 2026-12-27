import { StrictMode } from 'react'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router'
import { App } from './App.tsx'
import { making } from './landing/Landing.tsx'
import { View } from './landing/Page.tsx'
import type { Page } from './landing/types.ts'
export { PAGES } from './start/paths.ts'
export const render = (url: string) => renderToString(<StrictMode><StaticRouter location={url}><App /></StaticRouter></StrictMode>)
/** One of the pages made in advance, inside the frame of the site. */
export function renderMade(d: Page) { making.html = renderToStaticMarkup(<View d={d} />); try { return render(d.path) } finally { making.html = undefined } }
