# Hosting the live site

For whoever deploys thehumantree.org, or runs a copy of their own. You don't need any of this to contribute.

The site is at https://thehumantree.org. It runs on Vercel: a static website and one function, with a Postgres database. The function starts from `graph.bin`, a compressed copy of everyone's relationships made with the database (68 MB; Vercel's free plan accepts 100 MB), then follows the `revision` table, so that several copies stay in step.

1. Load the people into an online Postgres database, and set `DATABASE_URL` in the Vercel project. Put the same address in `.env`.
2. Copy `.cache/angle.bin` and `.cache/ring.bin` to `.cache/web`, then make `graph.bin` and `start.json`, described below.
3. Run `npm run dev`. It uses the online database, so whatever you change there is public at once.
4. If the people have changed, make the homepage diagram again: `scripts/ring-pack.ts` with the same two settings, then `node scripts/ring-poster.ts` with `npm run dev` running.
5. Make the pages for search engines, described below.
6. Run `scripts/build-online.sh`, then `npx vercel deploy --prebuilt --prod --scope <team>`.

## Making `graph.bin` again

Do this after a large import or many merges, so that a new server has less to catch up with. `LAST_REVISION` is the highest number in the `revision` table when you start:

```bash
LAST_REVISION=... node --env-file=.env --max-old-space-size=8192 --import tsx scripts/graph-file.ts
```

It reads every relationship from the online database, which takes about half an hour over the internet. Nothing may be imported meanwhile. If the database is ever loaded afresh, make `pages.json` again too.

How it stays fast:

- **Pages made in advance.** `scripts/home-data.ts` saves the homepage's data from the live site, and `scripts/prerender.ts` turns the common pages into finished HTML. The browser shows them at once, then asks for newer data.
- **Shared answers.** Vercel keeps answers that are the same for everyone (`server/cache.ts`) and drops them all when the public tree changes. Requests from a contributor carry `me=1` and are never kept.
- **A cold start.** The whole tree takes about 5 seconds to open. Until then, a person's page is read from the database (`server/nearby.ts`), marked `partial`, and completed a moment later.

The names in the homepage diagram are files in the site itself (`src/ring`). When an administrator hides someone, their name is left out at once. Make the diagram again and deploy from time to time, so that the name also leaves the file.

## Publishing the download

`node --env-file=.env.online --import tsx scripts/export.ts <folder>` writes the whole public tree, by the same rule as a visitor's request. It takes about two minutes next to the database, and much longer over the internet. Attach the four files to a new GitHub release named `data-<date>`, marked as the latest. Do this again after a large set of records is added. When someone is removed, publish a new release and delete the older files.

## Pages for search engines

About 1,200 pages are finished ahead of time: family trees at `/family-trees`, relationships between two people at `/related`, and lists at `/lists`. They answer questions people type into search engines. They never touch the database, so crawlers cost nothing. The millions of ordinary pages at `/person` and `/connect` are closed to crawlers in `public/robots.txt`, because each visit would wake the database.

`scripts/pages/make.ts` chooses the pages and writes `pages.json` from the database:

```bash
node --env-file=.env --max-old-space-size=8192 --import tsx scripts/pages/make.ts
```

`scripts/build-online.sh` then draws them and writes the sitemap. They are packed into one small file and served by `server/pages.ts`, which Vercel keeps copies of until the public tree changes.

- **Who has a page** is decided by `scripts/pages/wanted.json`: people, pairs and families that were found to be searched for in 2026, and well-known living people. To add one, add its Wikidata number.
- **Weak pages are left out**: a person with fewer than five close relatives, a relationship too distant to follow, or a line of descent on which three or more people have no dates.
- **Living people are named only if they are public figures**: adults with Wikipedia articles in at least 20 languages, English among them, and not known mainly for a crime. Only the year of birth is given. Everyone else who may be living is only counted, and on a living person's own page not even that. `PUBLIC` in `scripts/pages/kin.ts` is the rule, and `make.ts` stops if anyone else slips through.
- **Parentage that is only alleged** goes in the `alleged` list in `wanted.json`, and is then ignored.
- **When someone is hidden**, every page that names them is taken down at once and answers 410, and links to it are removed. The next build leaves them out.

## Visit statistics

The site counts visits with Vercel Web Analytics, which sets no cookies. `src/visits.ts` removes the number of the person or tree from every address before it is sent, and everything after a `?`. It counts nothing on the Admin and Contact pages, or for browsers that ask not to be tracked. The free plan covers 50,000 events a month, then stops counting.

## Reading documents

Document reading online needs `ANTHROPIC_API_KEY` in the Vercel project. Spending stops at `READING_BUDGET` dollars in total and `READING_BUDGET_PER_VISITOR` a day, both counted in the `reading` table.

## Upkeep

New entries and edits are checked just after they are saved. Once a day Vercel calls `/api/upkeep/run`, which goes through waiting duplicates, disputed links and the next few thousand entries from Wikidata. An administrator can turn all of it off under Upkeep at `/admin`.

The rules cost nothing. The AI needs two settings in the Vercel project, and asks nothing without both:

| Setting | |
|---|---|
| `ANTHROPIC_API_KEY` | The same key that reads documents |
| `UPKEEP_BUDGET` | Dollars a month. It stops there until the next month |
| `UPKEEP_MODEL`, `UPKEEP_LINK_MODEL` | Optional: other models for merges and edits, and for disputed links |

Until it is tested, the AI only makes suggestions. The test runs on your computer, only reads the public tree, costs a few dollars and stops at `--limit`. The result is kept as `upkeep_exam` in the `meta` table:

```bash
node --env-file=.env --import tsx scripts/upkeep/exam.ts --ai --limit=8
```

Without `--ai` it measures the rules, which is free. On 27 December 2026 the rules were wrong in none of 93 merges with a known answer, so the true error is below about 3%. They mistook none of 5,179 healthy parents for a namesake.

`scripts/upkeep/namesakes.ts` and `scripts/upkeep/pairs.ts` go through the whole tree at once, and are run after new records are loaded. Then make `graph.bin` again.

## Database changes

`db/trees.sql`, `db/safety.sql`, `db/upkeep.sql` and `db/drafts.sql` are safe to repeat. The server runs them itself on a database on your own computer. On the live one, run them by hand before deploying a version that needs them:

```bash
node --env-file=.env.online --import tsx scripts/migrate.ts
```
