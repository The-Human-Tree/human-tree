import { Link } from 'react-router'
import { MCP } from '../../shared/prompts.ts'
import { useTitle } from '../lib.ts'
import { AddToClaude, AskAI, CopyLine } from '../ui/AskAI.tsx'
import { Mark } from '../ui/brands.tsx'
export default function WithAI() {
  useTitle('Use with AI')
  return <div className="page guide"><h1>Use with AI</h1>
    <p className="intro">Claude, ChatGPT and other assistants can prepare a family tree from documents and notes, or look up people in Human Tree. No account is needed here.</p>
    <AskAI />
    <section className="prose"><h2>What happens to a family</h2><ol className="numbered"><li>The assistant reads your files or asks about your family.</li><li>It sends the tree to Human Tree and gives you a private link.</li><li>You open the link, check the tree, and keep it private or make it public.</li></ol>
      <p>Nothing is saved or published before that. Until the link is opened, the tree is stored encrypted, and only the link can open it. It is deleted after 7 days. The names of people who may be living are never shown to others.</p>
      <p>An assistant that can’t send the tree writes it as a block of text, which can be <Link to="/add?step=paste">pasted here</Link>.</p></section>
    <section><h2>Connect an assistant</h2><p className="intro">With the connector, an assistant can search the tree and send families in any conversation. It is set up once.</p>
      <div className="apps">
        <div><h3><Mark of="claude" size={24} />Claude</h3><ol className="numbered"><li>Select “Add to Claude”. The name and address are filled in.</li><li>Select “Add”.</li><li>In a conversation, ask about a person or your family.</li></ol><AddToClaude /></div>
        <div><h3><Mark of="chatgpt" size={24} />ChatGPT</h3><ol className="numbered"><li>Open <a href="https://chatgpt.com/plugins" target="_blank" rel="noreferrer">Plugins</a> on the web, select the plus sign, then “Add custom MCP server”.</li><li>Enter the address below and select “No authentication”.</li><li>Create and install it, then type @ in a conversation.</li></ol><CopyLine text={MCP} label="Address of the connector" /><p className="hint small">Availability depends on the ChatGPT plan. The prompt above works without it.</p></div>
        <div><h3><Mark of="mcp" size={24} />Other apps</h3><p>Any app that supports remote MCP servers can use the address:</p><CopyLine text={MCP} label="Address of the connector" /><p>In Claude Code, run:</p><CopyLine text={`claude mcp add --transport http human-tree ${MCP}`} label="Command for Claude Code" /></div>
      </div></section>
    <section className="prose"><h2>For developers</h2><p>The same data is available through an <Link to="/developers">open API</Link>, without a key.</p></section>
  </div>
}
