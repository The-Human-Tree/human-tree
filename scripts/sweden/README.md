# Families from Swedish parish registers

The [Swedish National Archives](https://sok.riksarkivet.se/data-api/nedladdningsbara-datamangder/fodelse-vigsel-och-dodbocker) publish transcriptions of parish registers under CC0: 1,364,485 births to 1914, 313,224 marriages to 1929 and 882,905 deaths to 1951. They cover Skåne, Blekinge, Jämtland and parts of Halland and Västernorrland. Most come from the Demographic Database for Southern Sweden.

The registers list events, not families. These programs join them into 2,497,660 people and 2,952,766 family links. Every link is marked probable. The registers name the parents of a child, so that much is recorded. That two entries are about the same person is worked out.

```bash
sh fetch.sh
python births.py && python other.py      # read the entries, and put names, dates and places in one form
python couples.py 1000                   # births to the same couple
python join1.py                          # marriages of those couples, and the deaths of parents and children
python join2.py && python join3.py       # adults to their own births
python people.py                         # put each person together, and take apart what contradicts itself
python match.py                          # people who are in the tree already
python number.py . angle.bin <first person> <first link> <first family> out
node --env-file=.env.online --import tsx scripts/sweden/change.ts out
node --env-file=.env.online --import tsx scripts/records/join.ts out sweden
```

`match.py` and `number.py` also read `here.tsv` and `herelinks.tsv`, a copy of the people and links from Wikidata, the German National Library and contributors.

## How entries are joined, and how that was tested

A test moves one of the two sets by 40 years, or by a few days, and counts how many still join. Those can only be chance.

| What is joined | By | Joined | By chance |
| --- | --- | --- | --- |
| Births to one couple | Names of both parents, with the village, the mother's age and how rare the names are. The evidence must make one couple 1,000 times likelier than two | 497,000 couples | About 1.3% of births, estimated from impossible intervals between children |
| A marriage to a couple | Names of both, and the time of the first birth | 139,689 | Under 100 |
| The death of a child | Names of the child and the parents, date of birth or age | 148,234 | Under 100 |
| The death of a married parent | Names of both, age, place | 25,301 | Up to 1,000 |
| An adult to their own birth | Exact date of birth, first name, and a surname that is the father's or is made from his first name | 55,923 | 0.2%, or 0.4% for deaths |
| A parent to their own birth | Age, parish, name, and only one birth that fits | 15,154 | 3% |

The last two could be compared for 4,338 people who were found both ways. The answer was the same for 4,321. Of the people joined to a birth, 0.2% or fewer had an entry saying that they died as a child.

Of the 50,686 people joined to a birth or another record this way, 696 (1.4%) contradicted themselves, mostly by having two families at once. All their uncertain joins were taken apart.

## What the entries look like in the tree

- **Names.** Many Swedes had a patronymic: Nils, the son of Per, was Nils Persson. Later, families began to keep one surname. A child who is known only from a birth has a first name and a description such as "Son of Per Olsson and Elna Nilsdotter". No surname is guessed. An adult has the form used most often.
- **Dates.** The date is left out where the register gives only a baptism or burial, and the year is kept.
- **Occupations** are in Swedish, as written.
- **Children whose father isn't named** are linked to their mother.
- **Causes of death** are in the registers but not in the tree.

## What is left out

- Children who were stillborn or have no name
- Entries that give only a father, or parents without full names
- Deaths that could not be connected to a family: most of them
- Marriages that fit more than one couple

`person.cite` holds the entries behind each person as `kind:number:scan:parish:volume:page`. `shared/sources.ts` turns this into words, with a link to the scan.
