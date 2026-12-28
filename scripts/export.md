# The public tree of Human Tree

Everything that a visitor to https://thehumantree.org can see, as it was on {made}.

## Files

- `people.jsonl.gz`: one person on each line, as JSON. Empty fields are left out.
- `links.csv.gz`: family links, with the columns `type`, `a`, `b`, `status`, `source` and `citation`, the original record of the link where the source names it. A link to a parent with the source `records` and no `citation` rests on the child's own record. For `parent`, `a` is the parent and `b` is the child.
- `about.json`: totals and sources.

`id` is the number of the person's page: https://thehumantree.org/person/16725. The other fields are described at https://thehumantree.org/developers.

A link is `recorded` in its source, `probable` when a program matched it, or `disputed` when the dates conflict. Disputed links are left out of the tree on the site.

## Living people

People whose details are hidden on the site have only an `id` and `"private": true`. Do not try to work out who they are. Living people are named only if they are public figures: adults with an English Wikipedia article. For them only the year of birth is given.

Entries can be corrected or removed after a file is made. If you republish the data, use the newest file, and respect removals: https://thehumantree.org/contact?for=remove

## Sources and licenses

{sources}

Each person and each link names its source in `source`, and `sourceId` is the number of the original record. For `records` it is the kind of record, the archive and the number there, such as `bsg:zar:0c0b…`, which is shown at `https://www.openarchieven.nl/zar:0c0b…`. For `gnd` it is `gnd:` and the number, which is shown at `https://d-nb.info/gnd/1223031217`. Credit the sources you use, with the authors named at https://github.com/The-Human-Tree/human-tree/blob/main/docs/data.md. If you use them together, treat the whole as [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Photographs on Wikimedia Commons have their own licenses.
