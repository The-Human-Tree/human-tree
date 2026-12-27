/** Turns a chain of steps into plain words. 1 = parent, 2 = child, 3 = spouse, 4 = sibling. */
export type Sex = 'M' | 'F' | 'U'
const pick = (s: Sex, m: string, f: string, u: string) => (s === 'M' ? m : s === 'F' ? f : u)
export const ordinal = (n: number) => { const v = n % 100; return n + (v > 10 && v < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th') }
const greats = (n: number) => (n <= 0 ? '' : n <= 3 ? 'great-'.repeat(n) : `${n}× great-`)

/** Blood relation of someone reached by going `up` generations then `down`. `half`: through only one shared parent. */
export function bloodName(up: number, down: number, sex: Sex, half = false): string {
  if (half && up && down) { const x = bloodName(up, down, sex); return up > 1 && down > 1 ? `half ${x}` : x === 'niece or nephew' || x === 'aunt or uncle' ? x.replace(/(\S+) or (\S+)/, 'half-$1 or half-$2') : `half-${x}` }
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
/** What the steps alone don't say, by position in the chain. */
export type Known = { /** The children of the person here share only that parent. */ half?: (i: number) => boolean; /** Both parents of the person here are recorded, so another partner of a parent is a step-parent. */ parents?: (i: number) => boolean }
/** Relations by marriage that have a name of their own, and how many steps they take up. */
function byMarriage(s: number[], i: number, sexes: Sex[], known: Known): [string, number] | null {
  const [a, b, c, d] = s.slice(i, i + 4), full = known.parents ?? (() => false), at = (n: number, m: string, f: string, u: string, end: string, front = '') => [front + pick(sexes[i + n], m, f, u) + end, n] as [string, number]
  if (a === 1 && b === 3 && full(i)) return c === 2 && d !== 1 && full(i + 3) ? at(3, 'brother', 'sister', 'sibling', '', 'step') : at(2, 'father', 'mother', 'parent', '', 'step')
  if (a === 3 && b === 2 && c !== 1 && full(i + 2)) return at(2, 'son', 'daughter', 'child', '', 'step')
  if (a === 3 && b === 1 && c === 2 && d !== 2 && d !== 1) return at(3, 'brother', 'sister', 'sibling', '-in-law')
  if (a === 3 && b === 4 && c !== 2) return at(2, 'brother', 'sister', 'sibling', '-in-law')
  if (a === 3 && b === 1 && c !== 1 && c !== 2 && c !== 4) return at(2, 'father', 'mother', 'parent', '-in-law')
  if (a === 2 && b === 3) return at(2, 'son', 'daughter', 'child', '-in-law')
  if (a === 1 && b === 2 && c === 3) return at(3, 'brother', 'sister', 'sibling', '-in-law')
  if (a === 4 && b === 3) return at(2, 'brother', 'sister', 'sibling', '-in-law')
  return null
}
/** Groups a chain into the fewest named legs: "father's brother's wife" becomes "uncle", then "wife". */
export function legs(steps: number[], sexes: Sex[], known: Known = {}): Leg[] {
  const out: Leg[] = []; let i = 0
  while (i < steps.length) {
    const from = i, law = byMarriage(steps, i, sexes, known)
    if (law) { i += law[1]; out.push({ words: law[0], from, to: i }); continue }
    if (steps[i] === 3) { i++; out.push({ words: pick(sexes[i], 'husband', 'wife', 'spouse'), from, to: i }); continue }
    let up = 0, down = 0, sib = false
    while (steps[i] === 1) { up++; i++ }
    if (steps[i] === 4) { up++; down++; i++; sib = true }
    while (steps[i] === 2) { down++; i++ }
    if (!up && down === 1 && steps[i] === 1) { i++; out.push({ words: pick(sexes[i], 'co-parent', 'co-parent', 'co-parent'), from, to: i }); continue }
    // stop before "child's other parent" so it can be named on its own
    if (steps[i] === 1 && down > 1) { down--; i-- }
    else if (steps[i] === 1 && up && down === 1 && !sib) { down--; i-- }
    out.push({ words: bloodName(up, down, sexes[i], !sib && !!known.half?.(from + up)), from, to: i })
  }
  return out
}
export const phrase = (l: Leg[]) => l.map(x => x.words).join('’s ')
