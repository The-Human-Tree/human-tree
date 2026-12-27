/** What reading documents may cost. Kept in the database, so it holds however many copies of the server are running. */
import { createHash } from 'node:crypto'
import { one, pool, q } from './db.ts'
/** Dollars per million tokens: input and output, then the same for prompts above 100,000 tokens. An unlisted model is counted at the highest price. */
const PRICES: Record<string, [number, number, number, number]> = { 'claude-haiku-5-5': [0.1, 0.5, 0.5, 2.5], 'claude-sonnet-5-6': [2, 10, 2, 10], 'claude-opus-5-6': [4, 20, 4, 20] }, DEAREST: [number, number, number, number] = [8, 40, 8, 40]
export const cost = (model: string, input: number, output: number) => { const p = PRICES[model] ?? DEAREST, long = input > 100_000 ? 2 : 0; return (input * p[long] + output * p[long + 1]) / 1e6 }
const amount = (v: string | undefined, or: number) => { const n = Number(v); return v?.trim() && Number.isFinite(n) && n >= 0 ? n : or }
export const TOTAL = amount(process.env.READING_BUDGET, 100), EACH = amount(process.env.READING_BUDGET_PER_VISITOR, 1)
/** Visitors are told apart by a scrambled form of their address. The address itself is not stored. */
const visitor = (ip: string) => createHash('sha256').update(`reading:${process.env.ANTHROPIC_API_KEY ?? ''}:${ip}`).digest('hex').slice(0, 24)
const fail = (code: number, msg: string) => Object.assign(new Error(msg), { statusCode: code })
export const left = async () => (await one<{ s: number }>('select coalesce(sum(dollars),0)::float8 s from reading'))!.s < TOTAL
/** Sets money aside before anything is sent, so that readings under way at the same moment cannot pass the limit together. */
export async function reserve(ip: string, dollars: number) {
  const who = visitor(ip), db = await pool.connect()
  try {
    await db.query('begin'); await db.query('select pg_advisory_xact_lock(550012)')
    const s = (await db.query(`select coalesce(sum(dollars),0)::float8 total, coalesce(sum(dollars) filter (where visitor=$1 and at > now()-interval '1 day'),0)::float8 mine from reading`, [who])).rows[0]
    if (s.total + dollars > TOTAL) throw fail(402, 'Document reading has reached its spending limit and is paused. Families can still be entered by hand.')
    if (s.mine + dollars > EACH) throw fail(429, 'The daily limit for reading documents has been reached. Try again tomorrow, or enter the family by hand.')
    const r = (await db.query('insert into reading(visitor,dollars) values($1,$2) returning id', [who, dollars])).rows[0]; await db.query('commit'); return r.id as number
  } catch (e) { await db.query('rollback'); throw e } finally { db.release() }
}
export const settle = (id: number, dollars: number) => q('update reading set dollars=$2 where id=$1', [id, dollars])
