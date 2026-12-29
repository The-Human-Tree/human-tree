import type { Sex } from './kinship.ts'
export type Card = {
  id: number; name: string; sex: Sex; born: string | null; died: string | null; est: number | null; fame: number
  image: string | null; description: string | null; private: boolean; mine?: boolean; /** Yours, and hidden from everyone else. */ masked?: boolean; source: string; living: boolean
}
export type Family = { parents: Rel[]; spouses: Rel[]; children: Rel[]; siblings: Rel[] }
export type Rel = Card & { status: string; linkId?: number; linkSource?: string; /** The original record of the relationship. */ linkCite?: string }
export type Person = Card & {
  extId: string | null; birthPlace: string | null; deathPlace: string | null; occupation: string | null; wikiTitle: string | null; /** Where a contributor says the details come from. */ cite?: string | null; /** Records from other sources that were merged into this one. */ also?: { source: string; extId: string }[]
  partial?: true; angle: number; records: number; family: Family; familySize: number; component: number
  nearest: { person: Card; steps: number }[]; flags: { id: number; other: Card; reason: string }[]; matches: number
}
export type PathResult = {
  found: boolean; a: Card; b: Card; ms: number; visited: number
  chain?: { people: (Card & { angle: number })[]; steps: number[]; /** The relationship in words, when it is short enough to follow. */ words?: string }
  blood?: { people: (Card & { angle: number })[]; steps: number[]; ancestor: number; words: string } | null
  sizeA?: number; sizeB?: number
}
export type TreeNode = Card & { gen: number; reach: number; angle: number; more: { up: number; down: number; spouse: number } }
export type Tree = { /** Sent while the server is still starting. The full answer follows. */ partial?: true; root: number; nodes: TreeNode[]; parents: [number, number, string][]; spouses: [number, number, string][] }
export type Change = { id: number; person: { id: number; name: string } | null; who: string; action: string; summary: string; at: string; reverted: boolean; canRevert: boolean }
export type MatchItem = { id: number; score: number; joins: [number, number] | null; a: Person; b: Person; status: string; /** What the automatic check made of it. */ note?: string | null }
export type Stats = { people: number; links: number; largest: number; families: number; flagged: number; openMatches: number; sources: { source: string; n: number }[]; edits: number; /** Entries hidden since the site was built. */ gone?: number[] }
/** What a family can learn from the tree. `of` is the key of someone in the family, when the relation isn't to the person asking. */
export type Finds = {
  relatives: { person: Card; steps: number; /** They share an ancestor. */ blood?: boolean; words?: string; of?: string; probable?: true }[]; /** How many more were found. */ more: number
  line: { ancestors: number; /** Everyone who shares an ancestor with the family, up to about 5,000. */ relatives: number; oldest: Card; words?: string; of?: string } | null
  birthdays: { key: string; person: Card }[]
  /** Notable people who share a surname or a birthplace with the family. That says nothing about being related. */ names: { name: string; people: number; person: Card }[]; places: { place: string; key: string; people: number; person: Card }[]
}
