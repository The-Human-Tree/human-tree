/** What people copy into Claude, ChatGPT or another AI. */
const SITE = 'https://thehumantree.org'
export const MCP = SITE + '/mcp'
/** A made-up family that shows the format. */
export const EXAMPLE = {
  title: 'Berg family', me: 'p1',
  people: [
    { id: 'p1', name: 'Ingrid Berg', sex: 'F', birthDate: '4 June 1962' },
    { id: 'p2', name: 'Erik Berg', sex: 'M', birthDate: '9 March 1931', birthPlace: 'Bergen, Norway', deathDate: '1998', occupation: 'Carpenter', source: 'Birth certificate, Bergen, 1931', unsure: [{ field: 'deathDate', why: 'Could be 1998 or 1999' }] },
    { id: 'p3', name: 'Marit Dahl', sex: 'F', birthDate: 'about 1935', deceased: true, source: 'Family knowledge' },
  ],
  relations: [{ type: 'parent', a: 'p2', b: 'p1' }, { type: 'parent', a: 'p3', b: 'p1' }, { type: 'spouse', a: 'p2', b: 'p3' }],
}
const shape = `{"title":${JSON.stringify(EXAMPLE.title)},"me":"p1","people":[\n${EXAMPLE.people.map(p => JSON.stringify(p)).join(',\n')}\n],"relations":[\n${EXAMPLE.relations.map(p => JSON.stringify(p)).join(',\n')}\n]}`
export const ADD = `Help me find out which notable people my family is related to and how far back it goes, by adding my family to Human Tree (${SITE}), a free, open family tree of all humanity.

1. Look for my family in the files, notes and messages you can see here. If there is nothing, ask me: begin with me, then my parents, grandparents and great-grandparents, a few questions at a time. Ancestors born before 1900, with a date and place of birth, are the most likely to connect to others.
2. Record only what I or my documents say. Don't add anything from general knowledge, mark whatever is doubtful as unsure, and give the source of each person's details, such as a certificate or family knowledge.
3. Show me a short list of the people and how they are related, and let me correct it.
4. Then send it to Human Tree in the first of these ways that you can use:
   - the upload_family tool, if the Human Tree connector is available
   - a POST request with the JSON to ${SITE}/api/v1/families
   - otherwise, write the JSON in one code block and tell me to paste it at ${SITE}/add?step=paste
5. The first two ways return discoveries. Tell me the best of them: notable relatives and how they are related, my earliest recorded ancestor, notable people born on the same day as someone in my family. Never make any up. Ask me about each possible match, and when I confirm one, send that person again with the "draft" code and their "humanTreeId", because each match can reveal more.
6. Give me the link. Nothing is saved or published until I open it, check the tree, and choose private or public.

The JSON looks like this:
${shape}

For "parent", a is the parent and b is the child. Join brothers and sisters through their parents. Write months as words. Set "deceased" to true for anyone who has died without a known date.`
export const EXPLORE = `Help me explore Human Tree (${SITE}), a free, open family tree with about 18 million people so far.

Use the Human Tree connector if it is available. Otherwise read ${SITE}/llms.txt, which explains the open API. For example: ${SITE}/api/v1/search?q=Charles+Darwin+1809

Find things that would interest me: notable relatives of someone (${SITE}/api/v1/people/16725/notable), how two people are related, how far back a line goes. You can also show someone's ancestors and descendants, and check whether my own ancestors are already recorded. Link to each person's page when you mention them, name the source of what you tell me, and say when a family link is only probable. If you can't reach Human Tree, say so and don't answer from memory.

Begin by asking me who I'm interested in, or for an ancestor of mine born before 1900.`
/** Opens a new chat with the prompt already written. The text is also copied, in case an app ignores it. */
export const openIn = { claude: (t: string) => `https://claude.ai/new?q=${encodeURIComponent(t)}`, chatgpt: (t: string) => `https://chatgpt.com/?q=${encodeURIComponent(t)}` }
/** Claude's own address for adding a connector, with the name and address filled in. */
export const CONNECT = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=${encodeURIComponent('Human Tree')}&connectorUrl=${encodeURIComponent(MCP)}`
