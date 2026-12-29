# How Human Tree works

For people changing the code. To set it up, see the [README](../README.md).

## Where things are

| Where | What |
| --- | --- |
| `db/` | Schema, loading steps and indexes |
| `scripts/compute.ts` | Works out connected families, estimated birth years, who may be living, and positions on the rings |
| `server/graph.ts` | The in-memory graph: shortest route, shared ancestors, nearest well-known people |
| `server/index.ts` | The API |
| `server/api.ts`, `shared/openapi.json` | The open API at `/api/v1`, and its description |
| `server/mcp.ts` | The same functions as tools for AI apps, at `/mcp` |
| `server/finds.ts`, `shared/facts.ts` | What a family learns: notable relatives, earliest ancestor, shared birthdays, family facts |
| `server/drafts.ts` | Families prepared by a person's own AI, waiting to be opened |
| `server/seal.ts` | Encryption of private trees and uploads, with secrets that are never stored |
| `shared/next.ts` | What a family could find out next |
| `shared/incoming.ts` | Reads a family in the format of the open API, for the server and the paste page |
| `shared/prompts.ts` | The prompts that people copy into their AI. `public/llms.txt` tells the AI the rest |
| `shared/sources.ts` | Every source of records: name, license, and the address of the original record |
| `server/safety.ts` | Limits, and who may go past them |
| `src/pages/Contact.tsx`, `src/pages/Admin.tsx` | How to write to the project, and the page where administrators act on it |
| `server/read.ts` | Sends documents to be read and turns the answer into a draft tree. Nothing is written to disk |
| `shared/tree.ts` | A tree before it is published: who is hidden, relatives, GEDCOM download |
| `shared/layout.ts`, `src/ui/FamilyChart.tsx` | Draws any family by generation |
| `src/pages/Add.tsx` | Adding a family: documents or entry by hand, then checking, then private or public |
| `shared/kinship.ts` | Turns a route into words such as "10th cousin twice removed" |
| `src/ui/Rings.tsx` | The whole tree seen from above, one leaf per person |
| `src/ui/TreeView.tsx` | The living tree around one person: layout, movement, growing branches |
| `src/ui/Climb.tsx` | The route between two people, drawn up to parents and down to children |
| `scripts/pages/`, `src/landing/` | The pages made in advance for search engines: family trees, relationships and lists |
| `src/visits.ts` | Visit statistics, with people's numbers and searches removed |
| `src/app.css` | The look |

## Rules the code keeps

A change that breaks one of these won't be merged. To change a rule itself, [open a proposal](../GOVERNANCE.md#how-decisions-are-made).

- **Living people are hidden.** Anyone without a death date who could have been born in the last 110 years is masked on the server, unless they are an adult with an English Wikipedia article. Whoever added them can still see them.
- **Pages for search engines name a living person only if they are a public figure**: an adult with Wikipedia articles in at least 20 languages. Their other living relatives are left out. See [hosting](hosting.md#pages-for-search-engines).
- **Private trees are stored apart.** They live only in the `tree` table and never enter the people, search or graph until their owner publishes them. Each is encrypted with the secret in its owner's browser, and the database holds only a scrambled form of that secret, so nobody who reads the database can read a private tree. Losing the secret means losing the tree. Publishing is an ordinary change, so it can be undone, which makes the tree private again.
- **The preview is the rule.** `mayBeLiving` in `shared/tree.ts` decides who is hidden, both on the server and in "What others will see". Contributors can also hide someone who has died (`person.withheld`).
- **A family gets something back.** `server/finds.ts` names notable relatives and the relationship, counts earlier ancestors, and finds notable people born on the same day. It uses only matches that the person has confirmed, says nothing about the relatives of someone whose details are hidden, and may pass through hidden people but never names one. A family that isn't public sees the closest three. `shared/facts.ts` works out facts from the family's own details in the browser.
- **Every record says where it comes from.** A person and a family link each name a source in `shared/sources.ts`, and entries by contributors can carry a citation (`person.cite`). When records from two sources are merged, both are shown. A new set of records gets a line in that file before it is loaded.
- **The open API shows what a visitor sees.** It ignores who is asking, so it can never reveal what only a contributor may see.
- **An AI can look without leaving anything behind.** `/api/v1/preview` and `/api/v1/matches` answer and store nothing. Keep the details out of logs and error messages too.
- **An AI can prepare, not publish.** What it uploads waits as a draft, encrypted with a key that exists only in the link, for up to 7 days or until someone with the link deletes it. The person opens it, checks it, and publishes it under the usual limits.
- **The privacy policy describes the code.** `src/pages/Privacy.tsx` says what is stored, who sees it and when it is deleted (`tidy` in `server/drafts.ts`). A change to any of these changes that page and its date in the same commit. Nothing already added gets weaker protection.
- **Useful from two generations.** Families whose oldest known relative was born in the 1950s must learn something too: shared surnames, birthplaces and birthdays, and what to look for next. Sharing one of these is never described as being related.
- **Documents are never kept.** They pass through memory to the reading service. Photographs are redrawn in the browser first, which drops location data. Doubtful readings are marked and shown beside the document.
- **Impossible links are left out.** If a parent would have been 10, or 95, or dead, the link waits on the Review page and isn't used for any route.
- **Only certain duplicates are joined automatically.** `server/judge.ts` decides: full name and exact birth date agree, so does a death date, birthplace or relative, and nothing contradicts it. Everything else waits on the Review page, unless an AI model that passed its test is certain.
- **Upkeep works in the open.** `server/upkeep.ts` makes only changes that anyone can revert, under names of its own, with reasons from a fixed list. It never deletes, never touches a hidden entry, and never repeats a merge that someone reverted. [What programs decide](../GOVERNANCE.md#what-programs-decide) is the promise it keeps.
- **The AI only answers questions.** `server/ask.ts` shows it one case, accepts a fixed set of answers, and gives it no tools, so nothing written in an entry can make it do anything else. Money is set aside before each question, and it stops at the monthly limit.
- **Every change can be undone** from Recent changes. Added relatives can be removed by whoever added them, until someone else links to them, and by administrators at any time.
- **One person can only change so much.** `server/safety.ts` counts changes in the database, by contributor and by address: 1,000 people and 200 other changes a day, or 20,000 people once an administrator has raised the limit. Addresses are stored scrambled, for 30 days.
- **Every public change goes through `allow()`** in `server/safety.ts`, which also turns away blocked contributors and holds while changes are paused.
- **Removal is always possible.** Requests come by email, and administrators act on them at `/admin`. An entry can be hidden, which is reversible, or have its details erased from the tree and its history for good.
- **Administrators are made on the server**, with `node --import tsx scripts/admin.ts <number>`. The number is shown at `/admin`. No page can do it.

## The look

White pages and link blue from the encyclopedia, greens from the tree.

- **Blue only ever means a link**: text you can follow, or the line between two people. 
- **Branch thickness is data.** It grows with the number of ancestors on record beyond that point, and the leaves at the tip show how many are waiting.
- **Every person opens as a tree**, at `/person/:id`, with their page beside it. Old `/tree/:id` addresses go there too.
- Half-siblings hang from the one parent they share, and children are grouped by marriage.
- **The logo** is a person standing as the trunk of a round tree. It is drawn in `public/favicon.svg` and `Logo` in `src/ui/bits.tsx`; keep the two the same.
- **Forms report problems at the field**, never only on submit. Dates are read by `shared/dates.ts` in any common form; when day and month could be swapped, the form asks. All person forms share `src/ui/form.tsx`.
- **Wording follows Wikipedia**: neutral, factual, third person, no slogans. Buttons are one or two words, or a familiar icon with a label for screen readers.
- On the round diagram, a path between distant branches bends in toward the middle, never around the rim.
- Type: Young Serif for names and headings, Atkinson Hyperlegible Next for everything else.
- Colors are the variables at the top of `src/app.css`: trunk `#17573a`, leaf `#5dab3c`, link `#2b35f5`, ground `#e9f5e0`.

## Loading the full data

This fills an empty database on your own computer. It never touches the live one. Start the database, then run:

```bash
scripts/01-fetch-wikidata.sh   # an hour or two: the service limits query time per hour
scripts/03-load.sh             # a few minutes
```

The Dutch records are downloaded and extracted with [three more commands](../scripts/dutch/README.md), before `03-load.sh`. Afterwards, `npx tsx scripts/coverage.ts` updates the table of periods on the About page.

If you don't need everyone, use the sample data (`npm run sample`), which `scripts/sample-make.ts` picked from the full tree.

The load refuses to run once people have contributed, because it replaces everything.

## Tests

```bash
npm test            # kinship, dates, reading (against a stand-in), layout, who is hidden
npm run test:site   # every kind of contribution, limits, administration, the open API and upkeep, on the sample
```

`npm run test:site` needs an empty Postgres database whose name ends in `_test`. Put its address in `.env.test` as `DATABASE_URL`. It loads the sample there, starts the site and runs `flow`, `api`, `safety` and `upkeep` in `tests`. They leave entries behind, so they refuse a server that uses the live database. `.github/workflows/checks.yml` runs the same tests for every change.
