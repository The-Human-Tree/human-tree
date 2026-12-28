/** The tests add and change entries, so they only run against a server whose database isn't the live one. */
export async function spare(api: string) {
  const r = await fetch(api + '/spare').catch(() => null)
  if (!r?.ok) throw new Error(`${api} ${r ? 'uses the live database, or is an older version' : "doesn't answer"}. Nothing was done. Run the tests with: npm run test:site`)
}
