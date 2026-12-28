import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ADD, CONNECT, EXPLORE, openIn } from '../../shared/prompts.ts'
import { Mark } from './brands.tsx'
import { Icon } from './kit.tsx'
async function put(text: string) {
  try { await navigator.clipboard.writeText(text); return true } catch { /* older browsers, and pages that are not secure */ }
  const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok
}
/** Copies a text, and says so for a moment. */
export function useCopy() {
  const [done, setDone] = useState(false), timer = useRef(0); useEffect(() => () => clearTimeout(timer.current), [])
  return [done, async (text: string) => { const ok = await put(text); clearTimeout(timer.current); setDone(ok); timer.current = window.setTimeout(() => setDone(false), 2400); return ok }] as const
}
export function CopyButton({ text, label = 'Copy', className = 'btn small quiet' }: { text: string; label?: string; className?: string }) {
  const [done, copy] = useCopy()
  // both labels keep their place, so the button doesn't change width
  return <button type="button" className={`${className} copy`} onClick={() => copy(text)}><Icon name={done ? 'check' : 'copy'} size={18} /><span className="swap-text"><span aria-hidden={done} className={done ? 'off' : ''}>{label}</span><span aria-hidden={!done} className={done ? '' : 'off'} role="status">{done ? 'Copied' : ''}</span></span></button>
}
/** One line to copy, such as an address or a command. */
export const CopyLine = ({ text, label }: { text: string; label: string }) => <div className="copy-line"><code tabIndex={0} aria-label={label}>{text}</code><CopyButton text={text} /></div>
export const AddToClaude = ({ children = 'Add to Claude' }: { children?: ReactNode }) => <a className="btn quiet" href={CONNECT} target="_blank" rel="noreferrer"><Mark of="claude" />{children}</a>
/** The prompts that people copy into the assistant they already use. */
export function AskAI() {
  const [kind, setKind] = useState<'add' | 'explore'>('add'), text = kind === 'add' ? ADD : EXPLORE, box = useRef<HTMLPreElement>(null)
  useEffect(() => { box.current?.scrollTo(0, 0) }, [kind])
  const open = (app: 'claude' | 'chatgpt', name: string) => <a className="btn quiet" href={openIn[app](text)} target="_blank" rel="noreferrer" onClick={() => { put(text) }}><Mark of={app} />Open in {name}</a>
  return <div className="ask-ai">
    <div className="seg" role="group" aria-label="Prompt"><button aria-pressed={kind === 'add'} onClick={() => setKind('add')}>Add a family</button><button aria-pressed={kind === 'explore'} onClick={() => setKind('explore')}>Explore the tree</button></div>
    <pre ref={box} tabIndex={0} aria-label="The prompt">{text}</pre>
    <div className="actions"><CopyButton text={text} label="Copy prompt" className="btn" />{open('claude', 'Claude')}{open('chatgpt', 'ChatGPT')}</div>
  </div>
}
