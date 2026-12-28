import { Link } from 'react-router'
import { EXAMPLE, MCP } from '../../shared/prompts.ts'
import { SOURCES } from '../../shared/sources.ts'
import spec from '../../shared/openapi.json' with { type: 'json' }
import { useTitle } from '../lib.ts'
import { CopyButton, CopyLine } from '../ui/AskAI.tsx'
const FILES = 'https://github.com/The-Human-Tree/human-tree/releases/latest/download/'
const API = 'https://thehumantree.org/api/v1'
type Op = { summary: string; description?: string; parameters?: { name: string; in: string; description?: string; required?: boolean }[] }
const calls = Object.entries(spec.paths).flatMap(([path, m]) => Object.entries(m as Record<string, Op>).map(([method, op]) => ({ path, method: method.toUpperCase(), ...op })))
const TRY: Record<string, string> = { '/search': '/search?q=Charles+Darwin+1809', '/people/{id}': '/people/16725', '/people': '/people?ids=16725,510471', '/people/{id}/tree': '/people/16725/tree?up=3', '/people/{id}/notable': '/people/16725/notable', '/relationship': '/relationship?from=16725&to=510471', '/stats': '/stats' }
const body = JSON.stringify(EXAMPLE, null, 2)
export default function Developers() {
  useTitle('API and data')
  return <div className="page guide"><h1>API and data</h1>
    <p className="intro">No key or account is needed.</p>
    <CopyLine text={API} label="Address of the API" />
    <section><h2>Requests</h2><ul className="calls">{calls.map(c => <li key={c.method + c.path}><div><code><b>{c.method}</b> {c.path}</code>{TRY[c.path] && c.method === 'GET' && <a href={'/api/v1' + TRY[c.path]} target="_blank" rel="noreferrer">Example</a>}</div><p>{c.summary}.</p>
      {!!c.parameters?.some(p => p.in === 'query') && <dl>{c.parameters.filter(p => p.in === 'query').map(p => <div key={p.name}><dt><code>{p.name}</code></dt><dd>{p.description}</dd></div>)}</dl>}</li>)}</ul>
      <p className="calls-end"><a href="/openapi.json">OpenAPI</a> <a href="/llms.txt">llms.txt</a></p></section>
    <section><h2>Sending a family</h2><p className="intro">The answer is a private link, where the person checks the tree before anything is published.</p>
      <div className="sample"><div className="head-row"><code><b>POST</b> /families</code><CopyButton text={body} /></div><pre tabIndex={0}>{body}</pre></div>
      <ul className="dots"><li>For “parent”, <code>a</code> is the parent and <code>b</code> is the child. Brothers and sisters are joined through their parents.</li><li>Months are written as words.</li><li><code>source</code> can be given for each person or for the whole family.</li><li><code>deceased</code> is needed for someone who has died without a known date. Otherwise they are treated as living and hidden.</li><li>Up to 2,000 people can be sent at once. A GEDCOM file can be sent as <code>gedcom</code>.</li></ul></section>
    <section><h2>MCP server</h2><CopyLine text={MCP} label="Address of the MCP server" /><p className="under"><Link to="/ai#connect">Claude, ChatGPT and other apps</Link></p></section>
    <section><h2>Download</h2><p className="intro">Everything visitors can see, in two files.</p>
      <p className="actions"><a className="btn" href={FILES + 'people.jsonl.gz'}>People (990 MB)</a><a className="btn" href={FILES + 'links.csv.gz'}>Family links (240 MB)</a><a href="https://github.com/The-Human-Tree/human-tree/releases/latest">About the files</a></p></section>
    <section><h2>Sources and licenses</h2>      <dl className="origins">{Object.entries(SOURCES).map(([k, s]) => <div key={k}><dt><a href={s.url}>{s.name}</a></dt><dd>{s.about}. <a href={s.licenseUrl} target="_blank" rel="noreferrer">{s.license}</a></dd></div>)}</dl></section>
    <section><h2>Limits</h2><ul className="dots"><li>6,000 requests an hour from one address</li><li>People who may be living are “Private person”, except public figures</li><li>“Probable” links were matched by a program and may be wrong</li></ul></section>
  </div>
}
