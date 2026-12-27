# Hosting the live site

For whoever deploys thehumantree.org, or runs a copy of their own. You don't need any of this to contribute.

The site is at https://thehumantree.org. It runs on Vercel: a static website and one function, with a Postgres database. The function starts from `graph.bin`, a compressed copy of everyone's relationships made with the database (84 MB; Vercel's free plan accepts 100 MB), then follows the `revision` table, so that several copies stay in step.

1. Make a clean copy of the database, without entries added by contributors and without the details of people who are hidden. No changes may be recorded in it yet.
2. Copy `.cache/angle.bin` and `.cache/ring.bin` to `.cache/web`, then run `DATABASE_URL=... DATA_DIR=.cache/web node --max-old-space-size=8192 --import tsx scripts/graph-file.ts`.
3. Load that same copy into the online database, and set `DATABASE_URL` in the Vercel project.
4. If the people have changed, make the homepage diagram again: `scripts/ring-pack.ts` with the same two settings, then `node scripts/ring-poster.ts` with `npm run dev` running.
5. Run `scripts/build-online.sh`, then `npx vercel deploy --prebuilt --prod --scope <team>`.

If the online database is ever loaded afresh, make `graph.bin` and `start.json` again from the same copy.

How it stays fast:

- **Pages made in advance.** `scripts/home-data.ts` saves the homepage's data from the live site, and `scripts/prerender.ts` turns the common pages into finished HTML. The browser shows them at once, then asks for newer data.
- **Shared answers.** Vercel keeps answers that are the same for everyone (`server/cache.ts`) and drops them all when the public tree changes. Requests from a contributor carry `me=1` and are never kept.
- **A cold start.** The whole tree takes about 5 seconds to open. Until then, a person's page is read from the database (`server/nearby.ts`), marked `partial`, and completed a moment later.

The names in the homepage diagram are files in the site itself (`src/ring`). When an administrator hides someone, their name is left out at once. Make the diagram again and deploy from time to time, so that the name also leaves the file.

Document reading online needs `ANTHROPIC_API_KEY` in the Vercel project. Spending stops at `READING_BUDGET` dollars in total and `READING_BUDGET_PER_VISITOR` a day, both counted in the `reading` table.

## Database changes

`db/trees.sql` and `db/safety.sql` are safe to repeat. The server runs them itself on your own computer. Online, run them by hand before deploying a version that needs them:

```bash
node --env-file=.env.online --import tsx scripts/migrate.ts
```
