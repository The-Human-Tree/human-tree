import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import type { Card, PathResult, Person } from '../../shared/types.ts'
import { millions, plural, useApi, useTitle, useWide } from '../lib.ts'
import { Rings } from '../ui/Rings.tsx'
import { Chain } from '../ui/Chain.tsx'
import { Climb } from '../ui/Climb.tsx'
import { Bone, Picker, Wait } from '../ui/bits.tsx'
import { IconButton } from '../ui/kit.tsx'
export default function Connect() {
  const [q, setQ] = useSearchParams(), nav = useNavigate(), a = q.get('a'), b = q.get('b'), wide = useWide(760), [blood, setBlood] = useState(false)
  const { data: r, error, isFetching } = useApi<PathResult>(a && b ? `/path?a=${a}&b=${b}` : null)
  const { data: pa } = useApi<Person>(a && !r ? `/person/${a}` : null), { data: pb } = useApi<Person>(b && !r ? `/person/${b}` : null)
  const A: Card | undefined = r?.a ?? pa, B: Card | undefined = r?.b ?? pb
  useTitle(A && B ? `${A.name} and ${B.name}` : 'Find a relationship'); useEffect(() => setBlood(false), [a, b])
  const set = (k: 'a' | 'b', p: Card) => { const x = new URLSearchParams(q); x.set(k, String(p.id)); setQ(x) }
  const view = blood && r?.blood ? r.blood : r?.chain
  const same = r?.blood && r.chain && r.blood.people.length === r.chain.people.length
  const people = view?.people ?? null
  return (
    <div className="connect">
      <div className="connect-top">
        <div className="connect-words">
          <div className="ask inline"><Picker label="First person" placeholder="First person" value={A} onPick={p => set('a', p)} autoFocus={!a} /><IconButton icon="swap" className="swap" label="Swap" disabled={!a || !b} onClick={() => setQ({ a: b!, b: a! })} /><Picker label="Second person" placeholder="Second person" value={B} onPick={p => set('b', p)} /></div>
          {error && <p className="error" role="alert">{(error as Error).message}</p>}
          {isFetching && !r && <Wait><h1 className="verdict"><Bone w="90%" h={34} /><Bone w="55%" h={34} /></h1><p><Bone w={280} /></p></Wait>}
          {!a || !b ? <><h1 className="verdict">Find a relationship</h1><p className="hint">This tool finds the shortest path between two people through parents, children and marriages.</p></> : null}
          {r?.found && view && <>
            <h1 className="verdict">{r.chain!.steps.length === 0 ? 'Both entries are the same person' : blood && r.blood ? <>{r.b.name} is {r.a.name}’s {r.blood.words}</> : <>{r.a.name} and {r.b.name} are {plural(r.chain!.steps.length, 'step')} apart</>}</h1>
            {!r.blood && r.chain!.words && <p>{r.b.name} is {r.a.name}’s {r.chain!.words}.</p>}
            {r.blood && r.chain!.steps.length > 0 && (same ? <p>They share a recorded ancestor. {r.b.name} is {r.a.name}’s {r.blood.words}.</p> : <div className="seg" role="group" aria-label="Path shown"><button aria-pressed={!blood} onClick={() => setBlood(false)}>Shortest path</button><button aria-pressed={blood} onClick={() => setBlood(true)}>Common ancestor</button></div>)}
            {!r.blood && r.chain!.steps.length > 0 && <p>They have no recorded common ancestor. The path includes at least one marriage.</p>}
            <p className="hint small">Each step is a parent, child or marriage. Genealogies from before about 800 are often legendary.</p>
          </>}
          {r && !r.found && <div className="gap"><h1 className="verdict">No recorded relationship</h1><p>{r.a.name} belongs to a connected family of {fam(r.sizeA)}, and {r.b.name} to a separate family of {fam(r.sizeB)}.</p><p><button className="btn" onClick={() => nav(`/person/${(r.sizeA ?? 0) < (r.sizeB ?? 0) ? r.a.id : r.b.id}`)}>Add a relative</button></p></div>}
        </div>
        <div className="connect-rings"><Rings thread={people} place={[0.5, 0.5, 0.47]} /></div>
      </div>
      {r?.found && view && view.steps.length > 0 && (wide ? <Climb key={String(blood) + a + b} people={view.people} steps={view.steps} mark={blood || same ? r.blood?.ancestor : undefined} /> : <div className="chain-wrap"><Chain key={String(blood) + a + b} people={view.people} steps={view.steps} mark={blood || same ? r.blood?.ancestor : undefined} /></div>)}
    </div>
  )
}
const fam = (x?: number) => (x && x > 1 ? (x > 1e6 ? millions(x) : x.toLocaleString('en')) + ' people' : 'unknown size')
