import { Link } from 'react-router'
import { EXAMPLE, MCP } from '../../shared/prompts.ts'
import { SOURCES } from '../../shared/sources.ts'
import spec from '../../shared/openapi.json' with { type: 'json' }
import { useTitle } from '../lib.ts'
import { CopyButton, CopyLine } from '../ui/AskAI.tsx'
const API = 'https://thehumantree.org/api/v1'
type Op = { summary: string; description?: string; parameters?: { name: string; in: string; description?: string; required?: boolean }[] }
const calls = Object.entries(spec.paths).flatMap(([path, m]) => Object.entries(m as Record<string, Op>).map(([method, op]) => ({ path, method: method.toUpperCase(), ...op })))
const TRY: Record<string, string> = { '/search': '/search?q=Charles+Darwin+1809', '/people/{id}': '/people/16725', '/people': '/people?ids=16725,510471', '/people/{id}/tree': '/people/16725/tree?up=3', '/relationship': '/relationship?from=16725&to=510471', '/stats': '/stats' }
const body = JSON.stringify(EXAMPLE, null, 2)
export default function Developers() {
  useTitle('API and data')
  return <div className="page guide"><h1>API and data</h1>
    <p className="intro">Everything that is public on Human Tree can be read by programs. No key or account is needed.</p>
    <CopyLine text={API} label="Address of the API" />
    <section><h2>Requests</h2><ul className="calls">{calls.map(c => <li key={c.method + c.path}><div><code><b>{c.method}</b> {c.path}</code>{TRY[c.path] && c.method === 'GET' && <a href={'/api/v1' + TRY[c.path]} target="_blank" rel="noreferrer">Example</a>}</div><p>{c.summary}.</p>
      {!!c.parameters?.some(p => p.in === 'query') && <dl>{c.parameters.filter(p => p.in === 'query').map(p => <div key={p.name}><dt><code>{p.name}</code></dt><dd>{p.description}</dd></div>)}</dl>}</li>)}</ul>
      <p className="calls-end">Answers are JSON. The full description is in <a href="/openapi.json">OpenAPI</a> format, and there is a short version <a href="/llms.txt">for AI assistants</a>.</p></section>
    <section><h2>Sending a family</h2><p className="intro">A family sent to the API is not saved or published. The answer contains a private link, where the person checks the tree and chooses who can see it.</p>
      <div className="sample"><div className="head-row"><code><b>POST</b> /families</code><CopyButton text={body} /></div><pre tabIndex={0}>{body}</pre></div>
      <ul className="dots"><li>For “parent”, <code>a</code> is the parent and <code>b</code> is the child. Brothers and sisters are joined through their parents.</li><li>Months are written as words, so that dates can’t be misread.</li><li><code>source</code> says where the details come from. It can be given for each person or for the whole family.</li><li><code>deceased</code> is needed for someone who has died without a known date. Otherwise they are treated as living and hidden.</li><li>Up to 2,000 people can be sent at once. A GEDCOM file can be sent as <code>gedcom</code>.</li></ul></section>
    <section><h2>MCP server</h2><p className="intro">AI apps can use the same functions as tools. <Link to="/ai">Instructions for Claude and ChatGPT</Link></p><CopyLine text={MCP} label="Address of the MCP server" /></section>
    <section><h2>Sources and licenses</h2><p className="intro">Each person and each family link names its source. Sources should be credited when the data is reused.</p>
      <dl className="origins">{Object.entries(SOURCES).map(([k, s]) => <div key={k}><dt><a href={s.url}>{s.name}</a></dt><dd>{s.about}. <a href={s.licenseUrl} target="_blank" rel="noreferrer">{s.license}</a></dd></div>)}</dl></section>
    <section><h2>Limits</h2><ul className="dots"><li>Up to 6,000 requests an hour can be made from one address.</li><li>People who may be living appear as “Private person”, except public figures.</li><li>Links marked “probable” were made by a program and may be wrong.</li></ul></section>
  </div>
}
