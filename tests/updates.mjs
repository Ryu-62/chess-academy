import { test } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { check, update, payload, installer } from '../desktop/updates.cjs'
const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519')
const bytes = Buffer.from('fixture bytes only')
const info = {
  version: '0.10.0',
  size: bytes.length,
  sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
}
const signed = {
  ...info,
  signature: crypto.sign(null, payload(info), privateKey).toString('base64'),
}
async function run(t, changes = {}) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'updater-test-'))
  let installs = 0
  t.after(async () => {
    assert.deepEqual(await fs.readdir(temp), [])
    await fs.rmdir(temp)
    assert.equal(installs, changes.expected ?? 0)
  })
  return update({
    current: '0.9.9',
    key: publicKey,
    temp,
    signal: new AbortController().signal,
    request: async (url) => {
      if (url.pathname.endsWith('.json'))
        return new Response(JSON.stringify(signed))
      assert.equal(
        url.href,
        'https://github.com/Ryu-62/chess-academy/releases/download/v0.10.0/' +
          installer,
      )
      return new Response(changes.bytes ?? bytes)
    },
    install: async (file) => {
      installs++
      assert.deepEqual(await fs.readFile(file), bytes)
    },
    ...changes,
  })
}
test('verified newer version only', async (t) =>
  assert.equal(await run(t, { expected: 1 }), '0.10.0'))
for (const current of ['0.10.0', '1.0.0'])
  test('skip ' + current, async (t) =>
    assert.equal(await run(t, { current }), undefined),
  )
for (const bytes of [
  'short',
  Buffer.alloc(info.size),
  'x'.repeat(info.size + 1),
])
  test('corrupted installer ' + bytes.length, (t) =>
    assert.rejects(run(t, { bytes }), /integrity|oversize/),
  )
test('forged metadata', (t) =>
  assert.rejects(
    run(t, {
      request: async () => Response.json({ ...signed, version: '9.0.0' }),
    }),
    /signature/,
  ))
test('unexpected redirect', (t) =>
  assert.rejects(
    run(t, { request: async () => Response.redirect('https://example.org') }),
    /untrusted/,
  ))
test('offline', (t) =>
  assert.rejects(
    run(t, {
      request: async () => {
        throw Error('offline')
      },
    }),
    /offline/,
  ))
test('installer error', (t) =>
  assert.rejects(
    run(t, {
      install: async () => {
        throw Error('installer error')
      },
    }),
    /installer error/,
  ))

for (const quitDuring of ['install', 'access', 'never']) {
  test('startup update, quit during ' + quitDuring, async (t) => {
    const events = []
    const app = Object.assign(new EventEmitter(), {
      getVersion: () => '0.9.9',
      getPath: () => os.tmpdir(),
      relaunch: () => events.push('relaunch'),
      quit: () => events.push('quit'),
    })
    const win = {
      isDestroyed: () => false,
      isFocused: () => true,
      webContents: Object.assign(new EventEmitter(), {
        getURL: () => 'academy://local/',
      }),
    }
    t.mock.method(fs, 'access', async () => {
      if (quitDuring === 'access') app.emit('before-quit')
    })
    await check(app, win, (line) => {
      if (!line.startsWith('Installed ')) events.push(line)
    }, async ({ signal }) => {
      if (quitDuring === 'install') {
        app.emit('before-quit')
        assert.ok(signal.aborted)
      }
      return info.version
    })
    assert.deepEqual(events, quitDuring === 'never' ? ['relaunch', 'quit'] : [])
    assert.deepEqual(win.webContents.eventNames(), [])
    assert.deepEqual(app.eventNames(), [])
  })
}

for (const field of [{ size: info.size + 1 }, { sha256: '0'.repeat(64) }]) {
  test('reject changed ' + Object.keys(field)[0] + ' before download', (t) =>
    assert.rejects(
      run(t, {
        request: async (url) => {
          assert.ok(url.pathname.endsWith('.json'))
          return Response.json({ ...signed, ...field })
        },
      }),
      /signature/,
    ))
}

test('quit while receiving the final installer chunk', async (t) => {
  const controller = new AbortController()
  await assert.rejects(
    run(t, {
      signal: controller.signal,
      request: async (url) => {
        if (url.pathname.endsWith('.json')) return Response.json(signed)
        controller.abort()
        return new Response(bytes)
      },
    }),
    { name: 'AbortError' },
  )
})
