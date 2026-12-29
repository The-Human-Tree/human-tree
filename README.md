# Human Tree

A free, open project to map everyone who has ever lived in a single family tree: [thehumantree.org](https://thehumantree.org)

An estimated 117 billion people have ever been born. Human Tree has records of about 20 million of them so far, from Wikidata, the civil records of the Netherlands, Belgium and Suriname, and the church registers of Sweden. Anyone can add their family, correct a mistake or join two records of the same person.

There are no ads, nothing is for sale, and the code is open. Read [what we promise](GOVERNANCE.md#what-we-promise).

## Take part

People bring family records, knowledge and ideas. Most of the software is built and maintained by AI, so you don't need to write code.

| If you have | You can |
| --- | --- |
| Two minutes | [Decide whether two records are the same person](https://thehumantree.org/help) |
| A family story | [Add your family](https://thehumantree.org/add), from a document or by hand |
| An AI assistant, such as Claude or ChatGPT | [Have it prepare your family tree](https://thehumantree.org/ai) from your files and notes |
| A local archive or a set of records | [Suggest a source](docs/sources.md) |
| A problem or an idea | [Open an issue](https://github.com/The-Human-Tree/human-tree/issues/new/choose) |

About three in four of the people recorded come from Dutch records. Sources from Africa, Asia, Latin America and Indigenous communities are what the tree needs most.

[CONTRIBUTING.md](CONTRIBUTING.md) says what helps most.

## Run it

You need [Node.js](https://nodejs.org) 22 or later.

```bash
npm install
npm test
```

The tests need no database, so this is enough to work on dates, relationship names, GEDCOM files and the layout of a family.

To see the whole site, load the sample: about 9,000 people who have died, with some records to review. It needs [Docker](https://www.docker.com/get-started/), or any empty Postgres 17 database named in `DATABASE_URL`.

```bash
npm run sample
npm run dev
```

Then open http://localhost:5180. `npm run db:stop` stops the database.

If `DATABASE_URL` in `.env` is the live database, `npm run dev` shows the live tree, and whatever you change is public at once. [CLAUDE.md](CLAUDE.md) says how to work on it safely.

The homepage diagram shows people from the full tree, so most of its points lead to entries that the sample doesn't have.

The full set of 20 million people takes about 20 GB of disk. [Loading the full data](docs/architecture.md#loading-the-full-data) explains what you can rebuild yourself today.

### Reading documents

Photographs, PDF files and text are read by Claude. Everything else works without it. To turn it on, copy `.env.example` to `.env`, add a key, and restart. Git ignores `.env`.

## Use the data

The whole public tree can be [downloaded](https://github.com/The-Human-Tree/human-tree/releases). It can also be read without a key or an account: through an [open API](https://thehumantree.org/developers), or in Claude, ChatGPT and other AI apps with the MCP server at `https://thehumantree.org/mcp`. [Use with AI](https://thehumantree.org/ai) has the steps and a prompt to copy.

## Find your way around

- [How it works](docs/architecture.md): where things are, and the rules the code keeps
- [How records are judged](docs/evidence.md)
- [Where the records come from](docs/data.md)
- [Suggesting a source](docs/sources.md)
- [Hosting](docs/hosting.md)
- [How decisions are made](GOVERNANCE.md)

## Living people

Anyone who may be living is hidden from other visitors, except adults with an English Wikipedia article. To have yourself or a relative removed, write to [thehumantreeorg@gmail.com](mailto:thehumantreeorg@gmail.com). Please don't post anyone's details in a public issue.

## Licenses

The code is under the [MIT License](LICENSE), so you can use it for anything. The data has [its own licenses](DATA-LICENSE.md): Wikidata, the German National Library and the Swedish registers are CC0, records at Open Archives are CC BY 4.0, and the reconstructed Dutch families, the Surinamese records and people's contributions are CC BY-SA 4.0.
