/** Turns a chain of steps into plain words. 1 = parent, 2 = child, 3 = spouse, 4 = sibling. */
export type Sex = 'M' | 'F' | 'U'
const pick = (s: Sex, m: string, f: string, u: string) => (s === 'M' ? m : s === 'F' ? f : u)
export const ordinal = (n: number) => { const v = n % 100; return n + (v > 10 && v < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th') }
const greats = (n: number) => (n <= 0 ? '' : n <= 3 ? 'great-'.repeat(n) : `${n}× great-`)

/** Blood relation of someone reached by going `up` generations then `down`. */
export function bloodName(up: number, down: number, sex: Sex): string {
  if (!up && !down) return 'self'
  if (!down) return up === 1 ? pick(sex, 'father', 'mother', 'parent') : greats(up - 2) + pick(sex, 'grandfather', 'grandmother', 'grandparent')
  if (!up) return down === 1 ? pick(sex, 'son', 'daughter', 'child') : greats(down - 2) + pick(sex, 'grandson', 'granddaughter', 'grandchild')
  if (up === 1 && down === 1) return pick(sex, 'brother', 'sister', 'sibling')
  if (up === 1) return greats(down - 2) + pick(sex, 'nephew', 'niece', 'niece or nephew')
  if (down === 1) return greats(up - 2) + pick(sex, 'uncle', 'aunt', 'aunt or uncle')
  const degree = Math.min(up, down) - 1, removed = Math.abs(up - down)
  return `${ordinal(degree)} cousin${removed ? ` ${removed === 1 ? 'once' : removed === 2 ? 'twice' : removed + ' times'} removed` : ''}`
}
export type Leg = { words: string; from: number; to: number }
/** Groups a chain into the fewest named legs: "father's brother's wife" becomes "uncle", then "wife". */
export function legs(steps: number[], sexes: Sex[]): Leg[] {
  const out: Leg[] = []; let i = 0
  while (i < steps.length) {
    const from = i
    if (steps[i] === 3) { i++; out.push({ words: pick(sexes[i], 'husband', 'wife', 'spouse'), from, to: i }); continue }
    let up = 0, down = 0, sib = false
    while (steps[i] === 1) { up++; i++ }
    if (steps[i] === 4) { up++; down++; i++; sib = true }
    while (steps[i] === 2) { down++; i++ }
    if (!up && down === 1 && steps[i] === 1) { i++; out.push({ words: pick(sexes[i], 'co-parent', 'co-parent', 'co-parent'), from, to: i }); continue }
    // stop before "child's other parent" so it can be named on its own
    if (steps[i] === 1 && down > 1) { down--; i-- }
    else if (steps[i] === 1 && up && down === 1 && !sib) { down--; i-- }
    out.push({ words: bloodName(up, down, sexes[i]), from, to: i })
  }
  return out
}
export const phrase = (l: Leg[]) => l.map(x => x.words).join('’s ')
