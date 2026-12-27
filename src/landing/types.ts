import type { Card } from '../../shared/types.ts'
/** A person as shown on a page made in advance. `page` is the address of their own family tree page, if they have one. */
export type Who = Pick<Card, 'id' | 'name' | 'sex' | 'born' | 'died' | 'est' | 'image' | 'description'> & { page?: string; living?: boolean }
export type Kinsman = { p: Who; words: string }
export type Link = { to: string; text: string; note?: string }
type Common = { /** Its address, beginning with a slash. */ path: string; title: string; about: string; /** Everyone named on the page. An index is mended instead of taken down, so it lists nobody. */ names?: number[] }
export type PersonPage = Common & { kind: 'person'; dates: string; p: Who; full: string; qid: string; wiki: string; parents: Who[]; siblings: Kinsman[]; marriages: { spouse: Who | null; /** False for the other parent of a child when no marriage is recorded. */ wed?: boolean; children: Who[] }[]; grandchildren: Who[]; chart: { people: Who[]; links: { type: 'P' | 'S'; a: string; b: string }[] }
  /** Descendants on record in each generation, and how many of them may be living and are not named. */ generations: number[]; living: number; /** Close relatives left out because they may be living. */ omitted: number; ancestors: number; /** More than two parents are recorded. */ unsure: boolean; charlemagne?: { words: string; steps: number }; notable: Kinsman[]; heirs: Kinsman[]; related: Link[] }
export type Route = { top: Who[]; left: Who[]; right: Who[]; /** What the second person was to the first, and the first to the second. */ words: string; back: string; early: boolean; /** Before about 500, adopted children are often recorded as children by birth. */ adopted: boolean; /** People on the line with more than two recorded parents. */ unsure: Who[] }
export type PairPage = Common & { kind: 'pair'; a: Who; b: Who; routes: Route[]; chain?: { people: Who[]; steps: number[] }; related: Link[] }
export type Branch = { p: Who; spouses: string[]; children: Branch[] }
export type HousePage = Common & { kind: 'house'; name: string; root: Branch; people: number; shown: number; /** Not only the male line. */ whole: boolean; note: string; related: Link[] }
export type ListPage = Common & { kind: 'list'; intro: string; sections: { heading: string; note?: string; pairs?: { a: Who; b: Who; words: string; via?: string; to?: string }[]; people?: Kinsman[] }[]; related: Link[] }
export type IndexPage = Common & { kind: 'index'; intro: string; faces: Who[]; groups: { heading: string; links: Link[] }[] }
export type Page = PersonPage | PairPage | HousePage | ListPage | IndexPage
