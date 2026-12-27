import type { Draft } from '../shared/tree.ts'
import type { Doc } from './ui/Review.tsx'
/** A fictional family page with the reading that goes with it, so anyone can see how it works without sending a document. */
export const SAMPLE_DOC: Doc = { name: 'Family page (sample)', type: 'image/jpeg', url: '/sample-page.jpg' }
const P = (key: string, name: string, sex: string, quote: string, x: Partial<Draft['people'][number]> = {}) => ({ key, name, sex, birthDate: '', deathDate: '', birthPlace: '', deathPlace: '', occupation: '', source: { file: 0, page: null, quote }, ...x })
export const SAMPLE: Draft = {
  title: 'Halloran family', sample: true, me: 'p11', unread: null,
  people: [
    P('p1', 'Thomas Halloran', 'M', 'Thomas Halloran, blacksmith, b. 3 March 1861 Ennis, d. 17 Nov 1929', { birthDate: '3 March 1861', birthPlace: 'Ennis', deathDate: '17 November 1929', occupation: 'Blacksmith' }),
    P('p2', 'Honora Keane', 'F', 'm. 1887 Honora Keane, b. abt 1866 Kilrush, d. 1941', { birthDate: 'about 1866', birthPlace: 'Kilrush', deathDate: '1941' }),
    P('p3', 'Michael Halloran', 'M', 'Michael b. 9 June 1889, d. 191?', { birthDate: '9 June 1889', deathDate: '1917', unsure: [{ field: 'deathDate', why: 'The last digit is stained and could be 1 or 7' }] }),
    P('p4', 'Bridget Halloran', 'F', 'Bridget b. 1 Feb 1892, d. 1974', { birthDate: '1 February 1892', deathDate: '1974' }),
    P('p5', 'Patrick Halloran', 'M', 'Patrick b. 4.7.1895, d. 1968', { birthDate: '4.7.1895', deathDate: '1968', unsure: [{ field: 'birthDate', why: 'Day and month could be swapped' }] }),
    P('p6', 'Ellen Moran', 'F', 'm. Ellen Moran, b. 1901, d. 1983', { birthDate: '1901', deathDate: '1983' }),
    P('p7', 'Thomas Halloran', 'M', 'Thomas b. 1929, d. 2004', { birthDate: '1929', deathDate: '2004' }),
    P('p8', 'Nora Halloran', 'F', 'Nora b. 1932', { birthDate: '1932' }),
    P('p9', 'Peter Lind', 'M', 'm. Peter Lind, b. 1930, d. 2011', { birthDate: '1930', deathDate: '2011' }),
    P('p10', 'Karin Lind', 'F', 'Karin b. 1958', { birthDate: '1958' }), P('p11', 'Anna Lind', 'F', 'and me, Anna, b. 12 Aug 1961', { birthDate: '12 August 1961' }),
  ],
  links: [{ type: 'S', a: 'p1', b: 'p2' }, { type: 'S', a: 'p5', b: 'p6' }, { type: 'S', a: 'p9', b: 'p8' }, ...['p3', 'p4', 'p5'].flatMap(b => [{ type: 'P' as const, a: 'p1', b }, { type: 'P' as const, a: 'p2', b }]), ...['p7', 'p8'].flatMap(b => [{ type: 'P' as const, a: 'p5', b }, { type: 'P' as const, a: 'p6', b }]), ...['p10', 'p11'].flatMap(b => [{ type: 'P' as const, a: 'p9', b }, { type: 'P' as const, a: 'p8', b }])],
}
