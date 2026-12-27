# First tasks

Small, real jobs that don't need you to understand the whole project. Comment on the matching issue before you start, or open one if there isn't one yet.

## No code

- **Review ten pairs of records** on the [Review page](https://thehumantree.org/help), and tell us where you had to guess. That shows us what the page should display.
- **Try adding a family** using the sample document on the [Add page](https://thehumantree.org/add), and write down every moment you hesitated.
- **Find one open source of records** for a country that has few people in the tree. See [suggesting a source](sources.md).
- **Check how names work in your culture.** The forms ask for one name in one field. Tell us what goes wrong with patronymics, clan names, several surnames, or names in another script.

## Languages

The site is only in English, and its words are written inside the pages. Before anyone can translate it:

- **Propose how to do it.** Compare two or three ways to move the wording into language files. Pages are made in advance by `scripts/prerender.ts`, so that has to keep working. *Medium, start with an issue.*
- **Describe family words in your language.** `shared/kinship.ts` turns a route into words such as "10th cousin twice removed". Many languages separate a mother's brother from a father's brother, or older from younger. A clear written table is useful even without code. *Small.*
- **Read dates in another language.** `shared/dates.ts` knows only English month names. Add another language's, with tests. *Small.*

## Code that needs no database

- **Test more GEDCOM files.** `shared/gedcom.ts` reads family tree files from other programs. Add tests for date ranges (`BET 1850 AND 1860`), other calendars and notes that run over several lines, and fix what breaks. *Small.*
- **Test more relationships.** `tests/kinship.test.ts` covers direct lines, cousins and simple chains. Add half-siblings, step-families and in-laws. *Small.*
- **Make the Dutch extraction repeatable.** Two steps in `scripts/dutch` have no script, so nobody else can rebuild that part of the tree. *Large, start with an issue.*
- **Make the archive download work on Linux.** `scripts/02-fetch-openarchives.sh` uses `stat -f%z`, which only works on a Mac. *Small.*

## Code that needs the database

- **Use the site with only a keyboard or a screen reader**, and fix one thing that gets in the way. Start with the tree on a person's page, in `src/ui/TreeView.tsx`. *Medium.*
- **Show what each source covers** by country and century, so people can see where the gaps are. *Medium, start with an issue.*
