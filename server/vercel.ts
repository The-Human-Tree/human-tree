/** Entry point on Vercel. The app is started once per copy of the function and then reused. */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { app } from './index.ts'
const ready = app.ready()
export default async (req: IncomingMessage, res: ServerResponse) => { await ready; app.server.emit('request', req, res) }
