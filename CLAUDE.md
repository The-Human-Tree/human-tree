# Working on Human Tree

**Development runs on the production database.** There is no local copy. `npm run dev` connects to the Neon database behind thehumantree.org, so anything saved on localhost is public at once, and anything deleted is gone from the live site.

## Taking care of the data

- **Never delete people, links, contributors or history**, and never run `truncate`, `drop`, `db/reset.sql` or `scripts/03-load.sh` against the live database. Ask the owner first if something seems to need it.
- **Look before you write.** Run the `select` with the same `where` first and check the count. Make the change in one transaction that stops if the count is different.
- **Keep changes undoable.** Changes to the public tree go through the `revision` table, so that they show in Recent changes and can be reverted. For a large correction, save the old values to a file first.
- **Use the spare database for tests.** `npm run test:site` loads the sample into the database named in `.env.test`, whose name ends in `_test`, and tries every kind of contribution there. Don't add test entries on localhost otherwise.
- **Try large imports first**: with `--try` where a script has it, which puts everything back, or on a temporary Neon branch. A branch starts as a full copy, and costs only for what changes and for the time it runs. Delete it afterwards.
- **Keep large changes away from 04:20 UTC**, when the daily upkeep runs.
- If something goes wrong, Neon can restore the database to any moment in the last 24 hours. Stop, and say so quickly.

`LIVE` in `server/db.ts` says whether the live database is in use, and `notLive()` stops programs that fill or rebuild a database. Call it in any new one. Beside the live database the server doesn't apply `db/*.sql` by itself: run `scripts/migrate.ts` when a change is ready.

## Setting up

- `.env` holds `DATABASE_URL`, the live address. Git ignores it. Never print it or put it in a command.
- Copy `graph.bin`, `start.json` and `angle.bin` to `.cache/web`. The server starts from them in seconds and then takes in newer changes. Without them it reads everyone's relationships from Neon, which takes about half an hour.
- [Hosting](docs/hosting.md) covers remaking those files and deploying. [How it works](docs/architecture.md) has the rules the code keeps, and [GOVERNANCE.md](GOVERNANCE.md) says what programs may change on their own.

The repository is public. Never commit anyone's personal details, addresses of databases, or keys.
