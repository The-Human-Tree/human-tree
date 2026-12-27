/** Makes a contributor an administrator, or takes that away. The number is shown on the /admin page in the contributor's own browser.
 *  Run: node --import tsx scripts/admin.ts 12        (or: 12 off) */
import { one, pool } from '../server/db.ts'
const id = Number(process.argv[2]), off = process.argv[3] === 'off'; if (!Number.isInteger(id) || id < 1) { console.error('Give the contributor number'); process.exit(1) }
const c = await one(`update contributor set role=$2 where id=$1 returning id, name`, [id, off ? 'new' : 'admin'])
console.log(c ? `Contributor ${c.id} (${c.name || 'unnamed'}) is ${off ? 'no longer' : 'now'} an administrator` : 'No such contributor exists'); await pool.end()
