/** Limits on how much one person can change, and who may go past them. Counted in the database, so they hold however many copies of the server are running. */
import { createHash } from 'node:crypto'
import type { PoolClient } from 'pg'
import { pool, q } from './db.ts'
export type Role = 'new' | 'trusted' | 'admin'
export type Me = { id: number; name: string; role: Role; blocked_at: string | null }
const DAY: Record<Role, { people: number; changes: number }> = { new: { people: 1_000, changes: 200 }, trusted: { people: 20_000, changes: 2_000 }, admin: { people: 40_000, changes: 20_000 } }
/** Several people may share an address, so it is allowed more than one contributor is. */
const SHARED = 2
const fail = (code: number, msg: string) => Object.assign(new Error(msg), { statusCode: code })
/** Addresses are told apart by a scrambled form that only this server can make. The address itself is not stored. */
export const visitor = (ip: string) => createHash('sha256').update(`visitor:${process.env.DATABASE_URL ?? 'local'}:${ip}`).digest('hex').slice(0, 24)
export const paused = async () => (await q(`select 1 from meta where key='paused' and value='true'::jsonb`)).length > 0
/** Counts a change before it is made, and refuses it once the day's limit is reached. */
export async function allow(db: PoolClient, me: Me, ip: string, people = 0) {
  if (me.blocked_at) throw fail(403, 'This contributor has been blocked from changing the public tree')
  if (me.role !== 'admin' && await paused()) throw fail(503, 'Public changes are paused. Private trees can still be saved.')
  const v = visitor(ip), max = DAY[me.role]
  await db.query('select pg_advisory_xact_lock(550013, hashtext($1))', [v]); await db.query('select pg_advisory_xact_lock(550014, $1)', [me.id])
  const s = (await db.query(`select coalesce(sum(people) filter (where contributor_id=$1),0)::int mine, coalesce(sum(people) filter (where visitor=$2),0)::int here, count(*) filter (where contributor_id=$1)::int changes, count(*) filter (where visitor=$2)::int changes_here from trace where (contributor_id=$1 or visitor=$2) and at > now()-interval '1 day'`, [me.id, v])).rows[0]
  if (people && (s.mine + people > max.people || s.here + people > Math.max(max.people, DAY.new.people * SHARED))) throw fail(429, `Up to ${max.people.toLocaleString('en')} people can be added to the public tree in a day. A larger family can be saved privately, and approval requested by email, as the Contact page explains.`)
  if (s.changes >= max.changes || s.changes_here >= Math.max(max.changes, DAY.new.changes * SHARED)) throw fail(429, 'The daily limit for changes has been reached. Try again tomorrow.')
  await db.query('insert into trace(contributor_id,visitor,people) values($1,$2,$3)', [me.id, v, people])
  if (Math.random() < 0.02) await db.query(`delete from trace where at < now()-interval '30 days'`)
}
export async function allowOne(me: Me, ip: string) {
  const db = await pool.connect(); try { await db.query('begin'); await allow(db, me, ip); await db.query('commit') } catch (e) { await db.query('rollback'); throw e } finally { db.release() }
}
