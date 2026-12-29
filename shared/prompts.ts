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
export const ADD = `Help me find out more about my family with Human Tree (${SITE}), a free, open family tree of all humanity.

1. Begin with what I know. Read any family notes or documents I have shared with you here, and ask me about the rest a few questions at a time: me, my parents, my grandparents. Ask before you search my email or messages.
2. Two or three generations are enough to begin, and rough years and places are fine. Don't wait for older ancestors or exact dates.
3. Record only what I or my documents say. Mark whatever is doubtful as unsure, and give the source of each person's details, such as a certificate or family knowledge. My living relatives don't need a name: {"id":"p4","living":true} is enough.
4. Show me the list, let me correct it, and then look it up. This stores nothing:
   - use the preview_family tool, if the Human Tree connector is available
   - or send the JSON in a POST request to ${SITE}/api/v1/preview
   - if you can do neither, write the JSON in one code block and tell me to paste it at ${SITE}/add?step=paste
5. Tell me the most interesting things it found: relatives and how we are related, my earliest recorded ancestor, notable people who share a birthday, surname or birthplace with my family (which doesn't make us related), facts about the family. Never make any up. Ask me about each possible match. When I confirm one, look the family up again with that person's "humanTreeId", because a match can reveal much more.
6. Help me go a generation further back, using the "nextQuestions" in the answer. Suggest what to ask my relatives, and which free records cover that place and time.
7. If I want to keep the tree, use the upload_family tool or POST the JSON to ${SITE}/api/v1/families, and give me the link. Nothing is saved or published until I open it and choose private or public. The upload is encrypted, and is deleted after 7 days or whenever I ask.

How Human Tree handles what is sent: ${SITE}/privacy

The JSON looks like this:
${shape}

For "parent", a is the parent and b is the child. Join brothers and sisters through their parents. Write months as words. Set "deceased" to true for anyone who has died without a known date.`
export const EXPLORE = `Help me explore Human Tree (${SITE}), a free, open family tree with about 20 million people so far.

Use the Human Tree connector if it is available. Otherwise read ${SITE}/llms.txt, which explains the open API. For example: ${SITE}/api/v1/search?q=Charles+Darwin+1809

Find things that would interest me: notable relatives of someone (${SITE}/api/v1/people/16725/notable), how two people are related, how far back a line goes. You can also show someone's ancestors and descendants, and check whether my own ancestors are already recorded. Link to each person's page when you mention them, name the source of what you tell me, and say when a family link is only probable. If you can't reach Human Tree, say so and don't answer from memory.

Begin by asking me who I'm interested in, or for a relative of mine who has died.`
/** Opens a new chat with the prompt already written. The text is also copied, in case an app ignores it. */
export const openIn = { claude: (t: string) => `https://claude.ai/new?q=${encodeURIComponent(t)}`, chatgpt: (t: string) => `https://chatgpt.com/?q=${encodeURIComponent(t)}` }
/** Claude's own address for adding a connector, with the name and address filled in. */
export const CONNECT = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=${encodeURIComponent('Human Tree')}&connectorUrl=${encodeURIComponent(MCP)}`
