import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router'
import { App } from './App.tsx'
export { PAGES } from './start/paths.ts'
export const render = (url: string) => renderToString(<StrictMode><StaticRouter location={url}><App /></StaticRouter></StrictMode>)
