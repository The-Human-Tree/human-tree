/** Families prepared by a person's own AI. They wait here, encrypted, until that person opens the link. The key is part of the link and is never stored. */
import { randomBytes } from 'node:crypto'
import { parseGedcom } from '../shared/gedcom.ts'
import { alone, doubts, readFamily, unseen } from '../shared/incoming.ts'
import type { Draft } from '../shared/tree.ts'
import { one, q } from './db.ts'
import { placeOf, seal, unseal } from './seal.ts'
const DAYS = 7, EACH = 1_500, ALL = 400 << 20 // an AI service sends for many people from one address, so one address is allowed a lot
const SITE = process.env.SITE ?? 'https://thehumantree.org'
const fail = (code: number, msg: string) => Object.assign(new Error(msg), { statusCode: code })
const idOf = (code: string) => placeOf('draft', code)
/** What was sent, so that a later part can be added to it and the whole read again. */
type Kept = { family?: any; tree?: Draft }
const CODE = /^[\w-]{32}$/
/** The code itself, or a whole link that contains one. */
const codeIn = (s: unknown) => { const c = String(s ?? '').trim().split('draft=').pop()!; if (!CODE.test(c)) throw fail(404, 'This link is not complete. Copy the whole link.'); return c }
const tidyDrafts = () => q(`delete from draft where updated_at < now() - make_interval(days => ${DAYS})`)
/** Deletes everything whose time is up. Runs every day. The privacy page promises these times. */
export async function tidy() {
  await tidyDrafts(); await q(`delete from trace where at < now() - interval '30 days'`)
  await q(`update request set message='', relation=null where message<>'' and status<>'open' and handled_at < now() - interval '1 year'`)
  for (const [t, at] of [['reading', 'at'], ['request', 'created_at']]) await q(`update ${t} set visitor='' where visitor<>'' and ${at} < now() - interval '30 days'`)
}
async function find(code: string) { const r = await one<{ data: Buffer }>(`select data from draft where id=$1 and updated_at > now() - make_interval(days => ${DAYS})`, [idOf(code)]); if (!r) throw fail(404, `This link has expired or the family was already saved. Links last ${DAYS} days.`); return unseal('draft', code, r.data) as Kept }
export async function openDraft(code: unknown): Promise<Draft> { const k = await find(codeIn(code)); return k.tree ?? readFamily(k.family).tree }
export const dropDraft = async (code: unknown) => { await q('delete from draft where id=$1', [idOf(codeIn(code))]) }
const list = (x: unknown) => (Array.isArray(x) ? x : [])
/** Leaves out the number of a public entry that nobody can see. */
async function checked(tree: Draft, notes: string[], family?: any) {
  const real = tree.people.filter(p => p.existing); if (real.length) { const ok = new Set((await q('select id from person where id=any($1) and merged_into is null and not hidden', [real.map(p => p.existing)])).map(x => x.id)); for (const p of real) if (!ok.has(p.existing)) { notes.push(`No public entry has the humanTreeId ${p.existing}, given for ${p.name}. Search again for the right one.`); if (family) for (const f of family.people) if (String(f.id) === p.key) { delete f.humanTreeId; delete f.existing } delete p.existing } }
}
/** Reads a family without keeping it anywhere. */
export async function readOnly(body: any) { const { draft: _, gedcom: __, ...family } = body ?? {}, { tree, notes } = readFamily(family); await checked(tree, notes); return { tree, ...summary(tree, notes) } }
const summary = (tree: Draft, notes: string[]) => { const lone = alone(tree); return { title: tree.title, people: tree.people.length, relationships: tree.links.length, mayBeLiving: unseen(tree), check: doubts(tree).slice(0, 40), notConnected: lone.slice(0, 20), notes } }
/** Keeps a family for the person it belongs to, and answers with the link that opens it. */
export async function keepFamily(body: any, visitor: string) {
  const ged = typeof body?.gedcom === 'string' ? body.gedcom : null, old = body?.draft ? codeIn(body.draft) : null, before = old ? await find(old) : null; let kept: Kept, tree: Draft, notes: string[] = []
  if (ged) {
    if (before) throw fail(400, 'A GEDCOM file cannot be added to an earlier upload')
    let g; try { g = parseGedcom(ged) } catch (e) { throw fail(400, (e as Error).message) } if (g.people.length > 20_000) throw fail(400, 'The limit is 20,000 people per file')
    tree = { title: String(body.title ?? '').trim().slice(0, 120) || 'Family tree', people: g.people.map(({ birthYear, deathYear, ...p }) => ({ ...p, deceased: p.deceased || undefined })), links: g.links }; kept = { tree }
  } else {
    if (before?.tree) throw fail(400, 'That upload was a GEDCOM file, and nothing can be added to it')
    const { draft: _, gedcom: __, ...family } = body ?? {}
    if (before) { // people sent again replace the earlier version of themselves
      const again = new Set(list(family.people).map((p: any) => String(p?.id))); family.people = [...list(before.family.people).filter((p: any) => !again.has(String(p?.id))), ...list(family.people)]; family.relations = [...list(before.family.relations), ...list(family.relations)]; family.title ??= before.family.title; family.me ??= before.family.me
    }
    const r = readFamily(family); tree = r.tree; notes = r.notes; kept = { family }
  }
  await checked(tree, notes, kept.family)
  await tidyDrafts()
  const s = (await one(`select count(*) filter (where visitor=$1 and created_at > now()-interval '1 day')::int mine, coalesce(sum(length(data)),0)::float8 size from draft`, [visitor]))!
  if (!old && s.mine >= EACH) throw fail(429, 'The daily limit for uploads has been reached. Try again tomorrow.'); if (s.size > ALL) throw fail(503, 'Too many families are waiting to be opened. Try again tomorrow, or paste the data at https://thehumantree.org/add?step=paste')
  const code = old ?? randomBytes(24).toString('base64url'), data = seal('draft', code, kept)
  if (old) await q('update draft set data=$2, updated_at=now() where id=$1', [idOf(code), data]); else await q('insert into draft(id,data,visitor) values($1,$2,$3)', [idOf(code), data, visitor])
  return {
    url: `${SITE}/add#draft=${code}`, draft: code, ...summary(tree, notes), deletedOn: new Date(Date.now() + DAYS * 864e5).toISOString().slice(0, 10),
    next: `Nothing is saved to the tree or published yet. Give the person the link. There they see the tree, correct it, and choose to keep it private or make it public. The link is private and should not be shared. This upload is encrypted, and is deleted ${DAYS} days after the last change, as soon as the tree is saved, or at once when you ask with the draft code.`,
  }
}
