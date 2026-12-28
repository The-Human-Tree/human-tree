import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router'
import { CONNECT, MCP } from '../../shared/prompts.ts'
import { useTitle } from '../lib.ts'
import { AskAI, CopyLine } from '../ui/AskAI.tsx'
import { Mark } from '../ui/brands.tsx'
const App = ({ of, name, how, children }: { of: 'claude' | 'chatgpt'; name: string; how?: ReactNode; children: ReactNode }) => <li><Mark of={of} size={28} /><div><h3>{name}</h3>{how && <p>{how}</p>}</div><div className="app-do">{children}</div></li>
export default function WithAI() {
  useTitle('Use with AI'); useEffect(() => { if (location.hash === '#connect') document.getElementById('connect')?.scrollIntoView() }, [])
  return <div className="page guide"><h1>Use with AI</h1><p className="intro">Find out which notable people your family is related to. Nothing is published until you check it. <Link to="/about#ai">Privacy</Link></p>
    <AskAI><Link to="/add?step=paste">Paste a tree from AI</Link></AskAI>
    <section id="connect"><h2>Connect your app</h2><ul className="apps">
      <App of="claude" name="Claude"><a className="btn" href={CONNECT} target="_blank" rel="noreferrer">Add to Claude</a></App>
      <App of="chatgpt" name="ChatGPT" how={<>In <a href="https://chatgpt.com/plugins" target="_blank" rel="noreferrer">Plugins</a>, select the plus sign and “Add custom MCP server”. Depends on your plan.</>}><CopyLine text={MCP} label="Address of the connector" /></App>
      <App of="claude" name="Claude Code"><CopyLine text={`claude mcp add --transport http human-tree ${MCP}`} label="Command for Claude Code" /></App>
    </ul></section>
    <p className="calls-end"><Link to="/developers">API and MCP server</Link></p>
  </div>
}
