# People who are in the tree twice

The same person can come from two sources, or twice from one source that didn't recognize them. `plan.py` finds them, and `apply.ts` joins their records.

Two records are one person when the full name and the exact date of birth agree, and also the birthplace, the exact date of death or a parent. Nothing may speak against it: not the sex, the date of death or the name of a parent. The parents are joined too. If they can't be, because their names are spelled in another way for example, the pair is left alone, so that nobody ends up with two fathers.

```bash
python scripts/duplicates/plan.py postgres://… round/dup
node --env-file=.env.online --import tsx scripts/duplicates/apply.ts round/dup --try   # changes nothing
node --env-file=.env.online --import tsx scripts/duplicates/apply.ts round/dup
```

Every merge is an entry in [Recent changes](https://thehumantree.org/changes) and can be reverted there. The record that is kept gains details it lacked, and reverting takes them away again.

## 28 December 2026

46,183 pairs had the same name and exact date of birth. 24,154 were joined, with 4,475 of their parents: 28,629 merges.

How often does this happen by chance? Looking for the same name and birthplace on a day 15 to 40 days away, when it can't be the same person, finds about 120 pairs. On the same day there are 40,600. So about 1 in 300 is a coincidence. A pair with nothing but the birthplace in common is joined only if at most five people of that name were born there within five years.

15,245 pairs were left because the parents couldn't be joined. Most have names in two spellings, such as Josina Polhuijsen and Clasina Polhuizen.
