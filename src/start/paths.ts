// Goethe–Kennedy, Obama–Washington, Napoleon–Elizabeth II, Tolstoy–Marx, Shakespeare–Washington, Napoleon–Kant. Chosen because each path crosses between distant branches once, so the line is easy to follow.
const pairs = [['Q5879', 'Q9696'], ['Q76', 'Q23'], ['Q517', 'Q9682'], ['Q7243', 'Q9061'], ['Q692', 'Q23'], ['Q517', 'Q9312']]
// Leonardo, Bach, Mandela, Michelangelo, Mozart, Beethoven, Kahlo, King, Turing, Galileo, Gandhi, Aristotle: shown until someone connects them
const lonely = ['Q762', 'Q1339', 'Q8023', 'Q5592', 'Q254', 'Q255', 'Q5588', 'Q8027', 'Q7251', 'Q307', 'Q1001', 'Q868']
// Where to start: Darwin, Victoria, Van Gogh, Beyoncé, Einstein
const start = ['Q1035', 'Q9439', 'Q5582', 'Q36153', 'Q937']
/** What the main page asks for. */
export const HOME = { pairs, start, stats: '/stats', known: `/by-ext?ids=${[...new Set([...start, ...pairs.flat()])].join(',')}`, lonely: `/by-ext?ids=${lonely.join(',')}` }
/** Which page was built in advance for an address, if any. Must agree with the addresses in scripts/build-online.sh. */
export function built(path: string, search: string): string | null {
  const q = new URLSearchParams(search), p = path.replace(/(.)\/$/, '$1')
  if (/^\/(family-trees|related|lists)(\/[a-z0-9-]+)?$/.test(p)) return 'made'
  if (p === '/') return q.has('at') ? null : 'index'
  if (/^\/person\/\d+$/.test(p)) return 'person'
  if (p === '/help') return q.has('person') ? null : q.has('show') ? { doubtful: 'help-doubtful', missing: 'help-missing' }[q.get('show')!] ?? null : 'help'
  if (p === '/add') return q.has('step') ? null : 'add'
  if (p === '/connect') return q.has('a') || q.has('b') ? null : 'connect'
  return p === '/about' ? 'about' : p === '/ai' ? 'ai' : /^\/(developers|privacy|terms)$/.test(p) ? p.slice(1) : p === '/changes' ? 'changes' : null
}
export const PAGES: Record<string, string> = { index: '/', person: '/person/0', help: '/help', 'help-doubtful': '/help?show=doubtful', 'help-missing': '/help?show=missing', add: '/add', connect: '/connect', about: '/about', ai: '/ai', developers: '/developers', privacy: '/privacy', terms: '/terms', changes: '/changes' }
