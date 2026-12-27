/** Stands in for the reading service in tests: checks the request and answers with a prepared reading. Never used by the app. */
import { createServer } from 'node:http'
export const REPLY = {
  title: 'Testfield family', writer: 'p5', unread: 'One line at the bottom of the page',
  people: [
    ['p1', 'Albert Testfield', 'M', '2 May 1868', 'Leeds', '1931', 'Leeds', 'Weaver', true, []], ['p2', 'Rose Quillby', 'F', 'about 1870', null, '1940', null, null, true, []],
    ['p3', 'George Testfield', 'M', '3.4.1899', 'Leeds', '1970', null, null, true, []], ['p4', 'Edith Marlowe', 'F', '1903', null, null, null, null, false, [{ field: 'birthDate', why: 'The last digit could be 3 or 8' }]], ['p5', 'Joan Testfield', 'F', '1935', null, null, null, 'Teacher', false, []],
  ].map(([id, name, sex, birthDate, birthPlace, deathDate, deathPlace, occupation, deceased, unsure]) => ({ id, name, sex, birthDate, birthPlace, deathDate, deathPlace, occupation, deceased, unsure, document: 1, page: null, quote: String(name) })),
  relations: [['spouse', 'p1', 'p2'], ['parent', 'p1', 'p3'], ['parent', 'p2', 'p3'], ['spouse', 'p3', 'p4'], ['parent', 'p3', 'p5'], ['parent', 'p4', 'p5'], ['parent', 'p5', 'p1'], ['parent', 'p9', 'p1']].map(([type, a, b]) => ({ type, a, b })),
}
export function fake(port: number, o: { reply?: unknown; stop?: string; status?: number; wait?: number } = {}) {
  const seen: any[] = [], s = createServer(async (q, r) => {
    let b = ''; for await (const c of q) b += c; seen.push(JSON.parse(b)); if (o.status) { r.writeHead(o.status, { 'content-type': 'application/json' }); return r.end(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'no' } })) }
    r.writeHead(200, { 'content-type': 'text/event-stream' }); const send = (type: string, x: object) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...x })}\n\n`), text = JSON.stringify(o.reply ?? REPLY)
    send('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'fake', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } }); send('content_block_start', { index: 0, content_block: { type: 'text', text: '', citations: null } })
    for (let i = 0; i < text.length; i += 90) { send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: text.slice(i, i + 90) } }); if (o.wait) await new Promise(f => setTimeout(f, o.wait)) }
    send('content_block_stop', { index: 0 }); send('message_delta', { delta: { stop_reason: o.stop ?? 'end_turn', stop_sequence: null }, usage: { output_tokens: 9 } }); send('message_stop', {}); r.end()
  }); return new Promise<{ seen: any[]; close: () => void }>(ok => s.listen(port, '127.0.0.1', () => ok({ seen, close: () => { s.closeAllConnections(); s.close() } })))
}
if (process.argv[2] === 'run') { await fake(5199, { wait: 120 }); console.log('stand-in reader on 5199') }
