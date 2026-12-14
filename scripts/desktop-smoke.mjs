import { _electron as electron, expect } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
const [binary, images] = process.argv.slice(2)
if (!binary || !images)
  throw Error('Usage: node scripts/desktop-smoke.mjs EXECUTABLE SNAPSHOT_DIR')
await mkdir(images, { recursive: true })
const testId = randomBytes(16).toString('hex')
const args = ['--academy-test-profile=' + testId]
if (process.env.CHESS_TEST_HEADLESS) args.push('--ozone-platform=headless')
const errors = []
async function offlineWindow(instance) {
  const userData = await instance.evaluate(({ app }) => app.getPath('userData'))
  expect(userData.endsWith('ChessAcademy-test-' + testId)).toBe(true)
  const page = await instance.firstWindow()
  page.on('pageerror', (error) => errors.push(error.message))
  await expect(page.getByRole('heading', { name: '学習ホーム' })).toBeVisible()
  await page.context().setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: '学習ホーム' })).toBeVisible()
  return page
}
async function navigate(page, route) {
  const menu = page.getByRole('button', { name: 'メニュー', exact: true })
  if (await menu.isVisible()) await menu.click()
  await page.locator('.navItem[href="/' + route + '"]').click()
}
async function checkSpecialMoves(page) {
  const button = (name) => page.getByRole('button', { name, exact: true })
  const square = (s) => page.locator('[data-square=' + s + ']')
  const startPosition = async (fen) => {
    await page.getByPlaceholder('標準初期局面').fill(fen)
    await button('対局を始める').click()
    await expect(page.getByRole('alert')).toHaveCount(0)
  }
  const play = async (from, to) => {
    await square(from).click()
    await expect(square(to).locator('.legal')).toHaveCount(1)
    await square(to).click()
  }
  await page.goto('academy://local/play')
  await page.evaluate(() => {
    window.confirm = () => true
  })
  await startPosition('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')
  await button('盤を反転').click()
  await expect(page.locator('[data-square]').first()).toHaveAttribute(
    'data-square',
    'h1',
  )
  await play('e1', 'g1')
  await expect(page.getByText(/^O-O/).first()).toBeVisible()
  await startPosition('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2')
  await play('e5', 'd6')
  await expect(page.getByText(/^exd6/).first()).toBeVisible()
  await startPosition('7k/P7/8/8/8/8/8/K7 w - - 0 1')
  await play('a7', 'a8')
  await button('ナイト').click()
  await expect(
    page.getByRole('heading', { name: '引き分け（戦力不足）' }),
  ).toBeVisible()
  await startPosition('7k/8/5KQ1/8/8/8/8/8 w - - 0 1')
  await play('g6', 'g7')
  await expect(
    page.getByRole('heading', { name: '白の勝ち（チェックメイト）' }),
  ).toBeVisible()
  await startPosition('7k/5K2/6Q1/8/8/8/8/8 b - - 0 1')
  await expect(
    page.getByRole('heading', { name: '引き分け（ステイルメイト）' }),
  ).toBeVisible()
  await startPosition('')
  await square('e2').dragTo(square('e4'))
  await expect(page.getByText(/^e4\s/).first()).toBeVisible({ timeout: 18000 })
  await button('投了する').click()
  await page.getByRole('link', { name: 'この棋譜を分析する' }).click()
  await button('全手を解析').click()
  await button('中止').click()
  await expect(button('全手を解析')).toBeEnabled()
  await button('この局面を解析').click()
  await expect(page.locator('.variation')).toHaveCount(3, { timeout: 25000 })
}

const start = () =>
  electron.launch({
    executablePath: binary,
    args,
    chromiumSandbox: true,
    timeout: 30000,
  })
let app = await start()
try {
  let page = await offlineWindow(app)
  for (const route of [
    'lessons',
    'drills',
    'play',
    'analysis',
    'review',
    'history',
    'settings',
  ]) {
    await navigate(page, route)
    await expect(page).toHaveURL('academy://local/' + route)
    await expect(page.locator('h1').first()).toBeVisible()
    await expect(page.getByText('再読み込み', { exact: true })).toHaveCount(0)
    if (route === 'settings') {
      await page.getByText('ライセンスを読む').click()
      await expect(page.locator('.engineNotice').first()).toContainText(
        'GNU GENERAL PUBLIC LICENSE',
      )
      await page.getByText('対応するソースコード').click()
      await expect(page.locator('.engineNotice').last()).toContainText(
        'stockfish-source.tar.gz',
      )
    }
    await navigate(page, '')
    await expect(
      page.getByRole('heading', { name: '学習ホーム' }),
    ).toBeVisible()
  }
  await page.getByRole('link', { name: '講義を始める' }).click()
  await expect(page.locator('.board').first()).toBeVisible()
  for (const [width, height, zoom] of [
    [1280, 720, 1],
    [1920, 1080, 1.25],
    [2560, 1440, 1.5],
  ]) {
    await app.evaluate(
      ({ BrowserWindow }, [w, h, z]) => {
        const win = BrowserWindow.getAllWindows()[0]
        win.setSize(w, h)
        win.webContents.setZoomFactor(z)
      },
      [width, height, zoom],
    )
    await page.getByRole('button', { name: '次の手' }).click()
    await page.getByRole('button', { name: '前の手' }).click()
    const squares = page.locator('.board').first().locator('[data-square]')
    await expect(squares).toHaveCount(64)
    expect(
      await squares.evaluateAll((nodes) =>
        nodes.every((node) => {
          const { width, height } = node.getBoundingClientRect()
          return width > 0 && Math.abs(width - height) <= 1
        }),
      ),
    ).toBe(true)
  }
  await page.screenshot({ path: images + '/lesson.png' })
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(1),
  )
  async function move(from, to) {
    for (const square of [from, to])
      await page.locator('[data-square=' + square + ']').click()
  }
  await expect(page.locator('.steps button').last()).toBeDisabled()
  await page.getByRole('button', { name: '演習へ進む' }).click()
  await move('e2', 'e3')
  await expect(page.getByRole('status')).toContainText('合法手')
  await page.getByRole('button', { name: /ヒント/ }).click()
  await move('e2', 'e4')
  await page.getByRole('button', { name: '応用実習へ' }).click()
  await move('d2', 'd4')
  await expect(page.getByRole('status')).toContainText('応手')
  await move('c2', 'c4')
  await page.getByRole('button', { name: '理解度確認に進む' }).click()
  await expect(page.getByText('0 / 6 問回答済み')).toBeVisible()
  await expect(page.locator('.steps button').last()).toBeDisabled()
  for (let i = 1; i <= 48; i++) {
    await page.goto('academy://local/lesson/' + i)
    await expect(page.locator('h1')).toBeVisible()
    await expect(page.locator('.board').first()).toBeVisible()
  }
  await page.goto('academy://local/play')
  await page.getByRole('button', { name: '対局を始める' }).click()
  await move('e2', 'e4')
  await expect(page.getByText(/^e4\s/)).toBeVisible({ timeout: 35000 })
  await expect(
    page.getByRole('heading', { name: 'あなたの手番' }),
  ).toBeVisible()
  await page.evaluate(() => {
    window.confirm = () => true
  })
  await page.getByRole('button', { name: '投了する' }).click()
  await page.getByRole('link', { name: 'この棋譜を分析する' }).click()
  const gameUrl = page.url()
  await page.getByRole('button', { name: 'この局面を解析' }).click()
  await expect(page.locator('.variation')).toHaveCount(3, { timeout: 35000 })
  await page.screenshot({ path: images + '/analysis.png' })
  await page.getByRole('button', { name: '復習に保存' }).click()
  await expect(page.getByRole('status')).toContainText('保存')
  await app.close()
  app = await start()
  page = await offlineWindow(app)
  await page.goto('academy://local/lesson/1')
  await expect(page.getByText('0 / 6 問回答済み')).toBeVisible()
  await page.goto(gameUrl)
  await expect(page.locator('.variation')).toHaveCount(3)
  await page.goto('academy://local/review')
  await expect(
    page.getByRole('button', { name: /棋譜から保存した局面/ }).first(),
  ).toBeVisible()
  await page.goto('academy://local/play')
  await page.getByRole('combobox', { name: '手番' }).selectOption('b')
  await page.getByRole('combobox', { name: 'CPU の強さ' }).selectOption('3')
  await page.getByRole('button', { name: '対局を始める' }).click()
  await expect(page.getByRole('heading', { name: 'あなたの手番' })).toBeVisible(
    { timeout: 35000 },
  )
  await move('e7', 'e5')
  await expect(page.getByText(/\se5\s/)).toBeVisible({ timeout: 35000 })
  await page.goto('academy://local/settings')
  const profile = await app.evaluate(({ app }) => app.getPath('userData'))
  const backup = join(profile, 'acceptance.json')
  await app.evaluate(({ session }, destination) => {
    session.defaultSession.once('will-download', (_event, item) => {
      item.setSavePath(destination)
    })
  }, backup)
  await page.getByRole('button', { name: 'JSON を書き出す' }).click()
  await expect
    .poll(() => readFile(backup, 'utf8').catch(() => ''))
    .toContain('"version":1')
  const data = JSON.parse(await readFile(backup, 'utf8'))
  expect(data.games.some((game) => game.analysis)).toBe(true)
  expect(
    data.progress.some((lesson) => lesson.id === 1 && lesson.labSolved),
  ).toBe(true)
  expect(data.review.length).toBeGreaterThan(0)
  await page.evaluate(() => {
    window.confirm = () => true
  })
  await page.locator('input[type=file]').setInputFiles(backup)
  await expect(page.getByRole('status')).toContainText('復元しました')
  await page.goto(gameUrl)
  await expect(page.locator('.variation')).toHaveCount(3)
  await checkSpecialMoves(page)
  expect(errors).toEqual([])
  console.log(
    'Passed: 48 lessons, board navigation, three window sizes, CPU game, analysis and persistence after restart',
  )
} finally {
  await app.close()
}
