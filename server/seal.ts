/** Locks away what a person has not made public. The key is made from a secret that only their browser or their link holds, and only a scrambled form of that secret is stored. So whoever reads the database, the people who run the site included, cannot read what is inside. */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { gunzipSync, gzipSync } from 'node:zlib'
type Use = 'draft' | 'tree'
const from = (use: Use, what: string, secret: string) => createHash('sha256').update(`human-tree ${use} ${what}:${secret}`).digest()
/** Where something is kept, worked out from the secret one way. */
export const placeOf = (use: Use, secret: string) => from(use, 'id', secret).toString('hex')
export function seal(use: Use, secret: string, x: unknown) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', from(use, 'key', secret), iv), body = Buffer.concat([c.update(gzipSync(JSON.stringify(x))), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]) }
export function unseal(use: Use, secret: string, b: Buffer) { const d = createDecipheriv('aes-256-gcm', from(use, 'key', secret), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(gunzipSync(Buffer.concat([d.update(b.subarray(28)), d.final()]), { maxOutputLength: 64 << 20 }).toString()) }
