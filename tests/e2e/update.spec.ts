import { test, expect } from '@playwright/test'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

test('アプリの更新待ちから切り替えた後も端末の進捗を保持する', async ({
  page,
  context,
}) => {
  // Keep the same origin and DB, serving two cache generations on loopback.
  let version = 1
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url || '/', 'http://localhost').pathname
      const upstream = await fetch('http://127.0.0.1:4174' + path)
      const type =
        upstream.headers.get('content-type') || 'application/octet-stream'
      res.writeHead(upstream.status, {
        'Content-Type': type,
        'Cache-Control': 'no-store',
      })
      if (path === '/sw.js') {
        const sw = await upstream.text()
        res.end(
          sw.replace(
            'const cacheName="chess-academy-',
            'const cacheName="chess-academy-v' + version + '-',
          ),
        )
      } else res.end(Buffer.from(await upstream.arrayBuffer()))
    } catch {
      res.writeHead(500)
      res.end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  try {
    await page.goto(origin + '/settings')
    page.once('dialog',d=>d.accept())
    await page.locator('input[type=file]').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({version:1,games:[],review:[],attempts:[],progress:[{id:1,step:3,board:false,complete:true,manual:true,answers:[],seconds:0,updated:1,version:1}]}))})
    await expect(page.getByText('復元しました。')).toBeVisible()
    await page
      .getByRole('button', { name: 'オフライン教材を準備・更新' })
      .click()
    await expect(
      page.getByText('講義・演習・CPU対局のオフライン準備が完了しました。'),
    ).toBeVisible()
    await page.reload()
    version = 2
    await page
      .getByRole('button', { name: 'オフライン教材を準備・更新' })
      .click()
    await expect(page.getByText(/更新を受信しました/)).toBeVisible()
    await page.close()
    const reopened = await context.newPage()
    await reopened.goto(origin + '/history')
    await expect(reopened.getByText('手動修了', { exact: false })).toBeVisible()
    await expect
      .poll(() =>
        reopened.evaluate(async () =>
          (await caches.keys())
            .filter((k) => k.startsWith('chess-academy-v'))
            .map((k) => k.slice(0, 16)),
        ),
      )
      .toEqual(['chess-academy-v2'])
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})
