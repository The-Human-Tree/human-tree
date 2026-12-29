/** The open API at /api/v1 and the MCP server at /mcp. Both give the same answers, and only what any visitor to the site may see: nobody is signed in here. */
import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { Card, Finds, Person, PathResult, Stats, Tree } from '../shared/types.ts'
import { facts } from '../shared/facts.ts'
import { next } from '../shared/next.ts'
import { gedcom, living, NAMELESS, years, type Draft, type TreePerson } from '../shared/tree.ts'
import spec from '../shared/openapi.json' with { type: 'json' }
import { citations, recordOf, SOURCES } from '../shared/sources.ts'
import { cards, rows, type Row } from './people.ts'
import { talk } from './mcp.ts'
const SITE = 'https://thehumantree.org', API = SITE + '/api/v1'
const fail = (code: number, msg: string) => Object.assign(new Error(msg), { statusCode: code })
type Hit = Card & { place?: string | null }
export type Tools = {
  ready: () => Promise<void>; id: (x: unknown) => number; stats: () => Promise<Stats>; person: (id: number) => Promise<unknown>; tree: (id: number, up: number, down: number) => Promise<Tree>; path: (a: number, b: number) => Promise<unknown>
  search: (text: string, limit: number) => Promise<Hit[]>; compare: (people: object[], links?: Draft['links']) => Promise<{ matches: Record<string, { person: Card; place: string | null; score: number; why: { ok: boolean; text: string }[] }[]>; checked: number }>; family: (body: unknown, r: unknown) => Promise<{ draft: string }>; read: (body: unknown) => Promise<{ tree: Draft }>; drop: (code: unknown) => Promise<void>; open: (code: string) => Promise<Draft>
  finds: (id: number) => Promise<Finds>; learn: (tree: Draft) => Promise<Finds>
}
/** Where a record comes from: its source, the license, and the original record if it has an address. */
const origin = (source: string, ext?: string | null) => { const s = SOURCES[source]; return trim({ name: s?.name ?? source, license: s?.license, url: recordOf(source, ext) }) }
const about = (source: string) => { const s = SOURCES[source]; return s ? { name: s.name, about: s.about, license: s.license, licenseUrl: s.licenseUrl, url: s.url } : { name: source } }
const cited = (source: string, r: Row) => [SOURCES[source]?.name ?? source, source === 'records' ? citations(source, r.ext_id, r.cite) : recordOf(source, r.ext_id) ?? r.cite].filter(Boolean).join(', ')
/** Leaves out whatever is empty, so that answers stay short. */
const trim = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length))) as Partial<T>
const links = (id: number) => ({ url: `${SITE}/person/${id}`, details: `${API}/people/${id}` })
/** One person as the API shows them. The card has already been masked, and decides what else may be read from the row. */
export function show(c: Card & { place?: string | null }, r?: Row) {
  if (c.private) return { id: c.id, name: 'Private person', private: true, ...links(c.id) }
  return trim({
    id: c.id, name: c.name, sex: c.sex === 'U' ? null : c.sex, birthDate: c.born, deathDate: c.died, estimatedBirthYear: c.born ? null : c.est, birthPlace: r?.birth_place ?? c.place, deathPlace: r?.death_place, occupation: r?.occupation, description: c.description === r?.occupation ? null : c.description,
    mayBeLiving: c.living || null, wikipedia: r?.wiki_title,
    source: r ? { ...origin(c.source, r.ext_id), ...(citations(c.source, r.ext_id, r.cite) ? { citation: citations(c.source, r.ext_id, r.cite) } : {}) } : null, ...links(c.id),
  })
}
const many = async (list: (Card & { place?: string | null })[]) => { const m = await rows(list.filter(c => !c.private).map(c => c.id)); return list.map(c => show(c, m.get(c.id))) }
const within = (x: unknown, least: number, most: number, or: number) => { const n = Number(x ?? or); return Number.isFinite(n) ? Math.min(most, Math.max(least, Math.round(n))) : or }
const word = (step: number, sex: string) => (({ 1: ['father', 'mother', 'parent'], 2: ['son', 'daughter', 'child'], 3: ['husband', 'wife', 'spouse'], 4: ['brother', 'sister', 'sibling'] }) as Record<number, string[]>)[step][sex === 'M' ? 0 : sex === 'F' ? 1 : 2]
const relativesOf = (x: Finds, name: (k?: string) => string | null, from?: number) => x.relatives.map(r => ({ ...(r.words ? { relationship: `${r.probable ? 'probably ' : ''}${r.words}` } : {}), ...(r.of ? { of: name(r.of) } : {}), steps: r.steps, ...(from ? { path: `${API}/relationship?from=${from}&to=${r.person.id}` } : {}), ...show(r.person) }))
const told = (x: Finds, name: (k?: string) => string | null) => trim({ earlierAncestorsRecorded: x.line?.ancestors, earliestAncestor: x.line ? { ...(x.line.words ? { relationship: x.line.words } : {}), ...(x.line.of ? { of: name(x.line.of) } : {}), ...show(x.line.oldest) } : null, bornOnTheSameDay: x.birthdays.map(b => ({ who: name(b.key), notable: show(b.person) })) })
async function learned(t: Tools, tree: Draft) {
  const finds = await t.learn(tree), name = (k?: string) => { const n = tree.people.find(p => p.key === k)?.name; return n === NAMELESS ? `the person with the id ${k}` : n ?? null }
  const dead = tree.people.filter(p => !p.existing && !living(p)).sort((a, b) => (years(a).birthYear ?? 9999) - (years(b).birthYear ?? 9999)).slice(0, 60), { matches } = dead.length ? await t.compare([...dead, ...tree.people.filter(p => !dead.includes(p) && !living(p))], tree.links) : { matches: {} as Awaited<ReturnType<Tools['compare']>>['matches'] }
  return {
    ...told(finds, name), notableRelatives: relativesOf(finds, name), familyFacts: facts(tree).map(f => `${f.value}. ${f.text}`),
    sameSurname: finds.names.map(x => ({ surname: x.name, notablePeople: x.people, example: show(x.person) })), sameBirthplace: finds.places.map(x => ({ place: x.place, who: name(x.key), notablePeople: x.people, example: show(x.person) })),
    possibleMatches: Object.entries(matches).slice(0, 10).map(([id, l]) => ({ id, name: name(id), candidates: l.slice(0, 2).map(c => ({ humanTreeId: c.person.id, reasons: c.why.map(w => w.text), ...show({ ...c.person, place: c.place }) })) })),
    nextQuestions: next(tree).map(s => ({ ask: s.ask, why: s.how })),
    note: 'Tell the person what is interesting here, and only that. Sharing a surname, a birthplace or a birthday does not make people related, and two places can have the same name, so say so. Ask about each possible match. When they confirm one, send the family again with that person\'s humanTreeId, and the answer will show who the family is related to. Then help with the next questions: each earlier generation makes a connection more likely.',
  }
}
export type Answers = ReturnType<typeof answers>
export const answers = (t: Tools) => ({
  async search(q: unknown, limit?: unknown) { const text = String(q ?? '').trim().slice(0, 120); if (!text) throw fail(400, 'A name is required, such as q=Charles Darwin 1809'); return { people: await many(await t.search(text, within(limit, 1, 40, 10))) } },
  async person(id: unknown) {
    await t.ready(); const p = await t.person(t.id(id)) as Person, near = async (l: Person['family']['parents']) => (await many(l)).map((x, i) => ({ ...x, link: l[i].status, linkSource: SOURCES[l[i].linkSource ?? '']?.name, linkCitation: l[i].linkCite }))
    return trim({ ...show(p, (await rows([p.id])).get(p.id)), parents: await near(p.family.parents), spouses: await near(p.family.spouses), children: await near(p.family.children), siblings: await near(p.family.siblings), otherSources: p.also?.map(x => origin(x.source, x.extId)), connectedFamilySize: p.familySize, nearestNotablePeople: p.nearest.map(n => ({ steps: n.steps, ...show(n.person) })), possibleDuplicates: p.matches || null, disputedRelatives: p.flags.map(f => ({ ...show(f.other), reason: f.reason })) })
  },
  async people(ids: unknown) { const l = [...new Set(String(ids ?? '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0 && n < 2 ** 31))].slice(0, 100); if (!l.length) throw fail(400, 'Entry numbers are required, such as ids=1,2,3'); return { people: await many(await cards(l)) } },
  async tree(id: unknown, up?: unknown, down?: unknown) {
    await t.ready(); const x = await t.tree(t.id(id), within(up, 0, 6, 4), within(down, 0, 4, 1)), people = await many(x.nodes)
    return { root: x.root, people: people.map((p, i) => ({ generation: x.nodes[i].gen, ...p, ...(x.nodes[i].more.up ? { moreParents: x.nodes[i].more.up } : {}), ...(x.nodes[i].more.down ? { moreChildren: x.nodes[i].more.down } : {}) })), relations: [...x.parents.map(([a, b, link]) => ({ type: 'parent', a, b, link })), ...x.spouses.map(([a, b, link]) => ({ type: 'spouse', a, b, link }))], ...(x.nodes.length >= 420 ? { note: 'Only the nearest 420 people are included. Ask for fewer generations, or continue from someone at the edge.' } : {}) }
  },
  async gedcom(id: unknown, up?: unknown, down?: unknown) {
    const x = await t.ready().then(() => t.tree(t.id(id), within(up, 0, 6, 4), within(down, 0, 4, 1))), m = await rows(x.nodes.map(n => n.id))
    return gedcom({ title: '', people: x.nodes.map((c): TreePerson => { const r = c.private ? undefined : m.get(c.id); return { key: String(c.id), name: c.name, sex: c.sex, birthDate: c.born, deathDate: c.died, birthPlace: r?.birth_place, deathPlace: r?.death_place, occupation: r?.occupation, cite: r ? cited(c.source, r) : null } }), links: [...x.parents.map(([a, b]) => ({ type: 'P' as const, a: String(a), b: String(b) })), ...x.spouses.map(([a, b]) => ({ type: 'S' as const, a: String(a), b: String(b) }))] })
  },
  async relationship(from: unknown, to: unknown) {
    await t.ready(); const a = t.id(from), b = t.id(to), r = await t.path(a, b) as PathResult, way = (l: { people: Card[]; steps: number[] }) => l.people.map((p, i) => ({ ...(i ? { isThe: `${word(l.steps[i - 1], p.private ? 'U' : p.sex)} of the person before` } : {}), ...show(p) }))
    if (!r.found) return { connected: false, from: show(r.a), to: show(r.b), note: 'No connection is recorded between their families yet.' }
    return { connected: true, from: show(r.a), to: show(r.b), url: `${SITE}/connect?a=${a}&b=${b}`, steps: r.chain!.steps.length, ...(r.chain!.words ? { relationship: r.chain!.words } : {}), path: way(r.chain!), sharedAncestor: r.blood ? { relationship: r.blood.words, person: show(r.blood.people.find(p => p.id === r.blood!.ancestor)!), path: way(r.blood) } : null }
  },
  async matches(people: unknown, relations?: unknown) {
    if (!Array.isArray(people) || !people.length || people.length > 100) throw fail(400, 'A list named "people" is required, with up to 100 people'); await t.ready()
    const { matches, checked } = await t.compare(people.map((p, i) => ({ key: String(p?.id ?? i), name: String(p?.name ?? ''), sex: p?.sex, birthDate: p?.birthDate, deathDate: p?.deathDate, birthPlace: p?.birthPlace, deceased: p?.deceased === true })), (Array.isArray(relations) ? relations : []).slice(0, 400).flatMap((l: any) => (l?.type === 'parent' || l?.type === 'spouse' ? [{ type: l.type === 'parent' ? 'P' as const : 'S' as const, a: String(l.a), b: String(l.b) }] : [])))
    return { compared: checked, matches: Object.entries(matches).map(([id, l]) => ({ id, candidates: l.map(c => ({ humanTreeId: c.person.id, likelihood: Math.round(c.score * 100) / 100, reasons: c.why.map(w => w.text), ...show({ ...c.person, place: c.place }) })) })), note: 'Only people who have died are compared, by name, dates, birthplace and relatives. Someone without a birth year is compared only if a relative is given in relations. Nothing sent here is kept. A person should confirm each match.' }
  },
  async stats() { await t.ready(); const s = await t.stats(); return { people: s.people, familyLinks: s.links, largestConnectedFamily: s.largest, possibleDuplicates: s.openMatches, disputedLinks: s.flagged, sources: s.sources.map(x => ({ ...about(x.source), people: x.n })) } },
  async notable(id: unknown) { await t.ready(); const n = t.id(id), x = await t.finds(n); return { ...told(x, () => null), relatives: relativesOf(x, () => null, n) } },
  /** What a family can learn, without keeping any of it. */
  async preview(body: unknown) { await t.ready(); const { tree, ...said } = await t.read(body); return { stored: false, ...said, discoveries: await learned(t, tree) } },
  /** Keeps the family, then says what it already shows, so that the person's AI can tell them at once. */
  async family(body: unknown, r: FastifyRequest) {
    const kept = await t.family(body, r)
    try { await t.ready(); return { ...kept, discoveries: await learned(t, await t.open(kept.draft)) } } catch (e) { if (!(e as { statusCode?: number }).statusCode) console.error('discoveries:', (e as Error).stack); return kept }
  },
  /** Deletes an upload. The answer is the same whether or not it was still there, so that nobody can try codes. */
  async forget(draft: unknown) { await t.drop(draft); return { deleted: true } },
})
export function openApi(app: FastifyInstance, t: Tools) {
  const a = answers(t), V = '/api/v1'
  // any website or program may ask. Nothing here depends on who is asking, and the contributor's signature is never accepted.
  app.addHook('onRequest', async (r, rep) => { if (!/^\/(api\/v1|mcp)(\/|\?|$)/.test(r.url)) return; rep.header('access-control-allow-origin', '*'); if (r.method === 'OPTIONS') return rep.headers({ 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id', 'access-control-max-age': '86400' }).code(204).send() })
  app.options(V, async () => null); app.options(V + '/*', async () => null); app.options('/mcp', async () => null)
  app.get(V, async () => ({ name: 'Human Tree API', about: 'A free, open family tree of all humanity. No key is needed.', guide: SITE + '/llms.txt', documentation: SITE + '/developers', openapi: SITE + '/openapi.json', mcp: SITE + '/mcp', endpoints: Object.entries(spec.paths).flatMap(([p, m]) => Object.entries(m).map(([k, o]) => `${k.toUpperCase()} ${API}${p}  ${(o as { summary: string }).summary}`)) }))
  app.get(V + '/openapi.json', async () => spec)
  app.get(V + '/search', async (r: any) => a.search(r.query.q, r.query.limit))
  app.get(V + '/people', async (r: any) => a.people(r.query.ids))
  app.get(V + '/people/:id', async (r: any) => a.person(r.params.id))
  app.get(V + '/people/:id/tree', async (r: any, rep) => (r.query.format === 'gedcom' ? rep.type('text/plain; charset=utf-8').header('content-disposition', `attachment; filename="human-tree-${Number(r.params.id) || 0}.ged"`).send(await a.gedcom(r.params.id, r.query.up, r.query.down)) : a.tree(r.params.id, r.query.up, r.query.down)))
  app.get(V + '/people/:id/notable', async (r: any) => a.notable(r.params.id))
  app.get(V + '/relationship', async (r: any) => a.relationship(r.query.from, r.query.to))
  app.get(V + '/stats', async () => a.stats())
  app.post(V + '/matches', async (r: any) => a.matches(r.body?.people, r.body?.relations))
  app.post(V + '/preview', async (r: any) => a.preview(r.body))
  app.post(V + '/families/delete', async (r: any) => a.forget(r.body?.draft))
  app.post(V + '/families', async (r: any) => a.family(r.body, r))
  // the address people paste into Claude or ChatGPT. Opened in a browser, it leads to the page that explains it.
  app.get('/mcp', async (r, rep) => (/text\/html/.test(r.headers.accept ?? '') ? rep.redirect('/ai') : rep.code(405).header('allow', 'POST').send({ error: 'This is an MCP server. Requests are sent with POST.' })))
  app.post('/mcp', async (r, rep) => { const x = await talk(a, r); rep.code(x.status); x.headers.forEach((v, k) => { if (k !== 'content-length') rep.header(k, v) }); return rep.send(x.body ? await x.text() : '') })
}
