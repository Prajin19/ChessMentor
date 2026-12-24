import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** Where the test mail server keeps what it received. */
export const mailFile = resolve(import.meta.dirname, '../node_modules/.tmp/e2e-mail.txt')

export function emailsTo(address: string) {
  return readFileSync(mailFile, 'utf8')
    .split(/^(?=Date: )/m)
    .filter((message) => message.includes(`To: ${address}`))
}
