const { verify, createHash } = require('node:crypto')
const fs = require('node:fs/promises')
const path = require('node:path')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')

const base = 'https://github.com/Ryu-62/chess-academy/releases/'
const installer = 'ChessAcademy-Setup-x64.exe'
const hosts = new Set([
  'github.com',
  'release-assets.githubusercontent.com',
  'objects.githubusercontent.com',
])
const versionPattern = /^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/
function number(version) {
  if (typeof version !== 'string' || !versionPattern.test(version))
    throw Error('version')
  return version.split('.').reduce((n, v) => n * 10000 + Number(v), 0)
}

function payload({ version, size, sha256 }) {
  number(version)
  if (
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    size > 350 * 1024 * 1024 ||
    typeof sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(sha256)
  )
    throw Error('metadata')
  return Buffer.from(
    ['chess-academy/windows-x64', version, size, sha256].join('\n'),
  )
}

async function download(address, limit, consume, signal, request = fetch) {
  let url = new URL(address)
  for (let i = 0; i < 5; i++) {
    if (
      url.protocol !== 'https:' ||
      !hosts.has(url.hostname) ||
      url.port ||
      url.username ||
      url.password
    )
      throw Error('untrusted redirect')
    const response = await request(url, {
      redirect: 'manual',
      signal,
      credentials: 'omit',
    })
    if (response.status !== 200) {
      await response.body?.cancel()
      const target = response.headers.get('location')
      if (![301, 302, 303, 307, 308].includes(response.status) || !target)
        throw Error('HTTP ' + response.status)
      url = new URL(target, url)
      continue
    }
    let total = 0
    for await (const chunk of response.body) {
      total += chunk.length
      if (total > limit) throw Error('oversize')
      await consume(chunk)
    }
    return total
  }
  throw Error('redirect limit')
}

async function update({ current, key, temp, install, request, signal }) {
  const chunks = []
  await download(
    base + 'latest/download/windows-x64.json',
    4096,
    (c) => chunks.push(c),
    AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    request,
  )
  const info = JSON.parse(Buffer.concat(chunks).toString())
  if (!verify(null, payload(info), key, Buffer.from(info.signature, 'base64')))
    throw Error('signature')
  if (number(info.version) <= number(current)) return
  const dir = await fs.mkdtemp(path.join(temp, 'academy-update-'))
  try {
    const file = path.join(dir, installer)
    const handle = await fs.open(file, 'wx', 0o600)
    const hash = createHash('sha256')
    let size
    try {
      size = await download(
        base + 'download/v' + info.version + '/' + installer,
        info.size,
        async (chunk) => {
          await handle.writeFile(chunk)
          hash.update(chunk)
        },
        AbortSignal.any([signal, AbortSignal.timeout(300000)]),
        request,
      )
      await handle.sync()
    } finally {
      await handle.close()
    }
    if (size !== info.size || hash.digest('hex') !== info.sha256)
      throw Error('integrity')
    signal.throwIfAborted()
    await install(file)
    return info.version
  } finally {
    await fs
      .rm(dir, { recursive: true, force: true, maxRetries: 3 })
      .catch(() => {})
  }
}

async function check(app, win, log, runUpdate = update) {
  let active = false
  const mark = () => {
    active = true
  }
  const wc = win.webContents
  wc.on('before-input-event', mark)
  wc.on('before-mouse-event', mark)
  wc.on('did-navigate-in-page', mark)
  const controller = new AbortController()
  const stop = () => controller.abort()
  app.once('before-quit', stop)
  try {
    const version = await runUpdate({
      current: app.getVersion(),
      key: await fs.readFile(path.join(__dirname, 'update.pub')),
      temp: app.getPath('temp'),
      signal: controller.signal,
      install: (file) =>
        promisify(execFile)(file, ['/S'], { windowsHide: true }),
    })
    if (!version || controller.signal.aborted || win.isDestroyed()) return
    log('Installed ' + version)
    const execPath = path.join(
      path.dirname(process.execPath),
      '..',
      'app-' + version,
      'ChessAcademy.exe',
    )
    await fs.access(execPath)
    if (controller.signal.aborted || win.isDestroyed()) return
    if (!active && wc.getURL() === 'academy://local/' && win.isFocused()) {
      app.relaunch({ execPath, args: [] })
      app.quit()
    } else {
      win.setTitle(
        'CHESS ACADEMY — 次回ショートカットから起動時に v' +
          version +
          ' を使用',
      )
    }
  } catch (e) {
    log('Update skipped: ' + (e.code || e.name))
  } finally {
    app.off('before-quit', stop)
    wc.off('before-input-event', mark)
    wc.off('before-mouse-event', mark)
    wc.off('did-navigate-in-page', mark)
  }
}
module.exports = { check, update, payload, installer }
