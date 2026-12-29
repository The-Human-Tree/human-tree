# How Human Tree is run

## What we promise

1. **No ads, and nothing for sale.** Not the site, not the data and not anyone's details.
2. **Open code.** Everything that runs the site is in this repository, under the [MIT License](LICENSE).
3. **Open data.** The public tree belongs to nobody. All of it can be [downloaded](https://github.com/The-Human-Tree/human-tree/releases), so that anyone could carry on without us. The download has what every visitor can see, and nothing about people whose details are hidden.
4. **Living people come first.** When openness and someone's privacy pull in different directions, privacy wins. Public figures are the one exception: adults with an English Wikipedia article are shown by name, with only their year of birth, and anyone can ask to be removed.

These can be made stronger. They won't be weakened.

## Who does what

- **Contributors** are everyone who adds, corrects, reviews, translates, documents or codes. You're one as soon as you do something.
- **Maintainers** review changes, handle reports and keep the site running. They're invited from people who have contributed well for a while, in any of those ways.
- **The steward** keeps the project moving and settles a question when nobody else can. The project is new, so for now the steward is also the only maintainer.

The aim is to have three to five maintainers from different parts of the world. Once there are three, no one person decides alone, and the maintainers choose the steward.

## How decisions are made

Small changes are decided on the pull request.

Bigger ones start as an issue marked "Proposal": anything that changes what's public, how records are judged, which sources are used, a license, or this page.

1. Someone writes down the problem and what they suggest.
2. It stays open for at least 14 days so people in every time zone can answer.
3. The maintainers look for something everyone can live with. If there isn't one, the steward decides.
4. The decision and the reason are written on the issue, so anyone can read them later.

Emergencies, such as harmful content or a security hole, are fixed first and explained afterward.

## What programs decide

Programs look after much of the tree, because it is too large for people to check alone. Some follow fixed rules. Others ask an AI model.

**On their own, they may:**

- merge two records when the full name and exact birth date agree, something else does too, and nothing speaks against it;
- merge relatives of those records who have the same name, or the same name in another spelling, when their dates don't conflict. Dirk Melgers and Dirk Melchers may be merged. Josina and Clasina may not, because those are two first names;
- mark two records as different people when their dates rule it out;
- set aside a parent when the dates are impossible, and undo an edit that made them impossible;
- remove a date that belongs to someone else, and put back the relatives it had shut out;
- take newer dates and relationships from Wikidata, but never over a change made by a contributor.

**An AI model** is asked only when the rules can't tell. It sees the public records in question, chooses from fixed answers, and can do nothing else. Its answers are suggestions until it has been tested on at least 100 cases with known answers and was wrong in at most 1 of 100. A different model, or different instructions, must pass again. After that it may merge records, remove a wrong date and undo vandalism, except where a merge would join two large families.

**They may never** delete a person, show anyone who may be living, see or change a private tree, or block a contributor.

**You can always overrule them.** Everything they do is listed under Automatic in [Recent changes](https://thehumantree.org/changes), with the reason, and anyone can revert it. A merge that a contributor reverted is not made again. If an edit of yours was undone, make it again, and people will look at it instead. If a program keeps getting something wrong, [open an issue](https://github.com/The-Human-Tree/human-tree/issues/new/choose) or write to [thehumantreeorg@gmail.com](mailto:thehumantreeorg@gmail.com).

The steward introduced this in December 2026, when the project had one maintainer, and added names in another spelling on 28 December 2026 after [a test](scripts/duplicates/README.md#parents-whose-names-are-spelled-in-two-ways). Neither waited 14 days as a proposal. Giving programs more to decide is a bigger change, and needs a proposal.

## Money

The project makes none. If it ever accepts donations, what comes in and what it's spent on will be public, and giving money won't buy a say in decisions.
