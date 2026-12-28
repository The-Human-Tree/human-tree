import pg from 'pg'
import copy from 'pg-copy-streams'
/** The address of the database. Without one, a database on this computer. */
const url = process.env.DATABASE_URL
export const HOSTED = !!process.env.VERCEL
const at = url ? new URL(url) : null
/** The database behind thehumantree.org, or another shared one: not on this computer, and not a spare one, whose name ends in _test. Whatever is written there is public at once. */
export const LIVE = HOSTED || (!!at && !['localhost', '127.0.0.1', '[::1]'].includes(at.hostname) && !at.pathname.endsWith('_test'))
/** For programs that fill or rebuild a database. */
export const notLive = () => { if (LIVE) { console.error('This would change the live database, so nothing was done. Use a database whose name ends in _test.'); process.exit(1) } }
export const DATA = process.env.DATA_DIR ?? (LIVE ? '.cache/web' : '.cache')
export const pool = new pg.Pool({ ...(url ? { connectionString: url } : { host: 'localhost', port: 5544, user: 'humantree', database: 'humantree' }), max: HOSTED ? 5 : 12, idleTimeoutMillis: HOSTED ? 5_000 : 30_000 })
pool.on('error', e => console.error('database connection lost:', e.message)) // an idle connection may be closed by the host
export const q = async <T = any>(text: string, params: unknown[] = []): Promise<T[]> => (await pool.query(text, params as any[])).rows as T[]
export const one = async <T = any>(text: string, params: unknown[] = []): Promise<T | undefined> => (await q<T>(text, params))[0]

/** Streams a query through COPY as rows of integers (null becomes NONE). Much faster than fetching rows. */
export const NONE = -32768
export async function copyInts(sql: string, cols: number, onRow: (row: Int32Array) => void) {
  const client = await pool.connect()
  try {
    const stream = client.query(copy.to(`COPY (${sql}) TO STDOUT`))
    const row = new Int32Array(cols)
    let col = 0, val = 0, neg = false, isNull = false
    for await (const chunk of stream as AsyncIterable<Buffer>) {
      for (let i = 0; i < chunk.length; i++) {
        const c = chunk[i]
        if (c >= 48 && c <= 57) val = val * 10 + c - 48
        else if (c === 45) neg = true
        else if (c === 92) isNull = true
        else if (c === 9 || c === 10) {
          row[col] = isNull ? NONE : neg ? -val : val
          val = 0; neg = false; isNull = false
          if (c === 10) { onRow(row); col = 0 } else col++
        }
      }
    }
  } finally { client.release() }
}
export async function copyIn(table: string, lines: Iterable<string>) {
  const client = await pool.connect()
  try {
    const stream = client.query(copy.from(`COPY ${table} FROM STDIN`))
    let buf = ''
    for (const l of lines) {
      buf += l + '\n'
      if (buf.length > 1 << 20) { if (!stream.write(buf)) await new Promise(r => stream.once('drain', r)); buf = '' }
    }
    stream.end(buf)
    await new Promise((res, rej) => { stream.on('finish', res); stream.on('error', rej) })
  } finally { client.release() }
}
