/** Counts visits with Vercel Web Analytics, which sets no cookies. Which entry, private tree, search or pair of people someone looked at is removed before anything is sent. */
const PRIVATE = /^\/(admin|contact)(\/|$)/
/** The address as it is counted: no search terms, and no numbers of people or trees. */
export function counted(address: string): string | null {
  const u = new URL(address); if (PRIVATE.test(u.pathname)) return null
  return u.origin + u.pathname.replace(/^\/(person|tree|family)\/[^/]+.*/, '/$1/[id]')
}
export function countVisits() {
  const w = window as any, n = navigator as any
  if (!import.meta.env.PROD || !/(^|\.)thehumantree\.org$/.test(location.hostname) || n.globalPrivacyControl || n.doNotTrack === '1') return
  w.va = (...a: unknown[]) => (w.vaq = w.vaq ?? []).push(a)
  w.va('beforeSend', (e: { url: string }) => { const url = counted(e.url); return url ? { ...e, url } : null })
  const s = document.createElement('script'); s.src = '/_vercel/insights/script.js'; s.defer = true; document.head.append(s)
}
