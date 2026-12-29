# Contributing to Human Tree

People bring family records, knowledge and ideas. Most of the software is built and maintained by AI, so you don't need to know how to program, and there's no list of chores here.

## Add what you know

Do this on [thehumantree.org](https://thehumantree.org), not here:

- **[Add your family](https://thehumantree.org/add)**, from a document, a family tree file or by hand. You choose whether it's private or public, and see what others will see before you publish.
- **Correct a mistake** on the page of the person it's about.
- **[Say whether two records are the same person](https://thehumantree.org/help).** [How records are judged](docs/evidence.md) helps you decide. Skipping is always fine. Programs settle the certain ones and may say what they make of the rest, but [you can overrule them](GOVERNANCE.md#what-programs-decide).

## Tell us what's missing

[Open an issue](https://github.com/The-Human-Tree/human-tree/issues/new/choose) to report a problem or suggest an idea. Say what you did, what happened and what you expected. You don't need to say how to fix it.

Some things can only come from people who know them. These help most:

- **Records.** An archive, a parish register or a dataset, above all from Africa, Asia, Latin America and Indigenous communities. [What makes a good source](docs/sources.md).
- **Names.** What goes wrong when you enter a name from your culture: patronymics, clan names, several surnames or another script.
- **Family words.** What relatives are called in your language, such as different words for a mother's brother and a father's brother.
- **First impressions.** Where you hesitated when you added a family.

**Never put a living person's details in an issue.** Issues are public and get copied. Write to [thehumantreeorg@gmail.com](mailto:thehumantreeorg@gmail.com) for anything about a real person, and for [security problems](SECURITY.md).

## Change the code

An issue is enough. If you'd rather make the change yourself, with or without AI tools, pull requests are welcome:

1. Set up the project with the [README](README.md#run-it). For anything large, open an issue first.
2. Make the change on your own fork, and run `npm run typecheck` and `npm test`.
3. Open a pull request. Say what changes for a visitor, and add a screenshot if the page looks different.

A change is easy to accept when it:

- does one thing
- keeps the [rules the code keeps](docs/architecture.md#rules-the-code-keeps), above all the ones about living people
- has a test if it changes how dates, relationships, matching or hiding work
- uses neutral, plain wording, like an encyclopedia. See [the look](docs/architecture.md#the-look)
- uses invented or long-dead people in examples and tests, never your own relatives

Your code is shared under the project's [MIT License](LICENSE), and you keep the copyright to it. There's nothing to sign.

Everyone here follows the [code of conduct](CODE_OF_CONDUCT.md).
