const fs = require('node:fs')
const crypto = require('node:crypto')
const path = require('node:path')
const { payload, installer } = require('../desktop/updates.cjs')
const { version } = require('../desktop/package.json')
const dir = process.argv[2] || 'release'
const exe = fs.readFileSync(path.join(dir, installer))
const info = {
  version,
  size: exe.length,
  sha256: crypto.createHash('sha256').update(exe).digest('hex'),
}
const signature = crypto.sign(
  null,
  payload(info),
  fs.readFileSync(process.env.ACADEMY_SIGNING_KEY),
)
if (
  !crypto.verify(
    null,
    payload(info),
    fs.readFileSync(path.join(__dirname, '../desktop/update.pub')),
    signature,
  )
)
  throw Error('Signing key does not match the pinned release key')
fs.writeFileSync(
  path.join(dir, 'windows-x64.json'),
  JSON.stringify({ ...info, signature: signature.toString('base64') }) + '\n',
)
