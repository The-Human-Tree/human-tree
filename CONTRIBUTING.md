# Contributing to Human Tree

Thank you for giving this your time. Every kind of help counts, and most of it isn't code.

## Work on the tree

Do this on [thehumantree.org](https://thehumantree.org), not here:

- **[Review records](https://thehumantree.org/help).** Some pairs may be the same person, and some parents can't be right. [How records are judged](docs/evidence.md) helps you decide. Skipping is always fine.
- **[Add your family](https://thehumantree.org/add).** You choose whether it's private or public, and see what others will see before you publish.

Mistakes in a person's entry are corrected on that person's page.

## Suggest a source

If you know of an archive, a parish register or a dataset that others could use, [suggest it](docs/sources.md). You don't need to know how to import it.

## Report a problem or an idea

[Open an issue](https://github.com/The-Human-Tree/human-tree/issues/new/choose). Say what you did, what happened and what you expected. For an idea, say who it would help.

**Never put a living person's details in an issue.** Issues are public and get copied. Use the [contact page](https://thehumantree.org/contact) for anything about a real person, and for [security problems](SECURITY.md).

## Change the code

1. Pick something from [first tasks](docs/first-tasks.md) or the open issues, and comment that you're taking it. For anything large, open an issue first so you don't spend a week on something that won't fit.
2. Set up the project with the [README](README.md#run-it).
3. Make the change on your own fork, in a branch.
4. Run the checks:

   ```bash
   npm run typecheck
   npm test
   ```

5. Open a pull request. Say what changes for a visitor, and add a screenshot if the page looks different.

What makes a change easy to accept:

- It does one thing.
- It keeps the [rules the code keeps](docs/architecture.md#rules-the-code-keeps), above all the ones about living people.
- It has a test if it changes how dates, relationships, matching or hiding work.
- Its wording is neutral and plain, like an encyclopedia. See [the look](docs/architecture.md#the-look).
- Examples and tests use invented or long-dead people, never your own relatives.

You can use AI tools. You're responsible for what you send, so read it, run it and be able to explain it.

Your code is shared under the project's [MIT License](LICENSE), and you keep the copyright to it. There's nothing to sign.

## What happens next

A maintainer reviews each pull request. If you've heard nothing after two weeks, leave a comment: it was missed, not ignored. If a change isn't accepted, you'll be told why.

Everyone here follows the [code of conduct](CODE_OF_CONDUCT.md).
