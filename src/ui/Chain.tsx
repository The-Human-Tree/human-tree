import { Link } from 'react-router'
import type { Card } from '../../shared/types.ts'
import type { Sex } from '../../shared/kinship.ts'
import { life } from '../lib.ts'
import { Face } from './bits.tsx'
export const word = (k: number, s: Sex) => k === 1 ? { M: 'father', F: 'mother', U: 'parent' }[s] : k === 2 ? { M: 'son', F: 'daughter', U: 'child' }[s] : k === 3 ? { M: 'husband', F: 'wife', U: 'spouse' }[s] : { M: 'brother', F: 'sister', U: 'sibling' }[s]
export const whose = (s: Sex) => ({ M: 'His', F: 'Her', U: 'Their' })[s]
export function Chain({ people, steps, mark }: { people: Card[]; steps: number[]; mark?: number }) {
  return (
    <ol className="chain">
      {people.map((p, i) => (
        <li key={i} className={`${i === 0 || i === people.length - 1 ? 'end' : ''} ${p.id === mark ? 'mark' : ''} k${steps[i - 1] ?? 0}`} style={{ animationDelay: `${Math.min(i * 60, 1500)}ms` }}>
          {i > 0 && <span className="step-word">{whose(people[i - 1].sex)} {word(steps[i - 1], p.sex)}</span>}
          <Link to={`/person/${p.id}`} className="chain-person"><Face p={p} size={i === 0 || i === people.length - 1 ? 68 : 48} /><span className="row-text"><span className="row-name">{p.name}</span><span className="row-sub">{life(p)}{!p.private && p.description ? `, ${p.description.replace(/\s*\([^)]*\d[^)]*\)\s*$/, '')}` : ''}</span>{p.id === mark && <span className="tag">Common ancestor</span>}</span></Link>
        </li>
      ))}
    </ol>
  )
}
