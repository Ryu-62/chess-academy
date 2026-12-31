import { test, expect, type Page } from '@playwright/test'
import { assessment } from '../../src/content/assessment'
import { workshops } from '../../src/content/workshops'
import { lessons } from '../../src/content/lessons'
import { position } from '../../src/domain'
async function play(page: Page, from: string, to: string) {
  await page.locator('[data-square="' + from + '"]').click()
  await page.locator('[data-square="' + to + '"]').click()
}
async function currentQuestion(
  page: Page,
  index: number,
  questions: ReturnType<typeof assessment>['questions'],
) {
  await expect(
    page.getByText(index + ' / ' + (questions.length + 1) + ' 問回答済み', {
      exact: true,
    }),
  ).toBeVisible()
  const current = await page
    .locator('.workbench .answers')
    .locator('..')
    .locator('h3')
    .innerText()
  const q = questions.find((q) => q.question === current)
  if (!q) throw Error('未登録の設問 ' + current)
  return q
}
async function workshop(page: Page, id: number) {
  await page.getByRole('button', { name: '応用実習へ' }).click()
  const w = workshops[id - 1],
    g = position(w.fen),
    line = w.paths[0]
  for (const [i, san] of line.entries()) {
    const m = g.move(san)
    if (i % 2 === 0) {
      await play(page, m.from, m.to)
      if (m.promotion) {
        const names: Record<string, string> = {
          q: 'クイーン',
          n: 'ナイト',
          r: 'ルーク',
          b: 'ビショップ',
        }
        await page
          .getByRole('button', { name: names[m.promotion], exact: true })
          .click()
      }
    }
  }
  if ([45, 46, 48].includes(id)) {
    await page
      .getByLabel('実戦PGN')
      .fill(
        id === 45
          ? '[Result "1-0"]\n\n1. e4 e5 2. Nf3 1-0'
          : id === 46
            ? '[Black "Learner"]\n[Result "0-1"]\n\n1. d4 d5 2. c4 0-1'
            : '[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1',
      )
    if (id === 46) {
      await page.getByLabel('外部PGNの自分の黒番名').fill('Learner')
      await page.getByLabel('重要局面（').fill('2')
    }
    await page.getByLabel('その局面での候補手').fill(id === 46 ? 'Nf6' : 'e4')
    await page.getByLabel('想定した応手').fill(id === 46 ? 'c4' : 'e5')
    await page
      .getByLabel('判断理由')
      .fill('g4 は e1 への斜線を開けた。先に相手の王手を確認する。')
    await page.getByRole('button', { name: 'ノートを保存' }).click()
  }
  await page.getByRole('button', { name: '理解度確認に進む' }).click()
}
test('ホームから講義、誤答・ヒント、修了、再開と復習', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.getByRole('link', { name: '講義を始める' }).click()
  await page.getByRole('button', { name: '次の手' }).click()
  await expect(page.locator('[data-square="e4"]')).toHaveAccessibleName(
    'e4 白ポーン',
  )
  await page.getByRole('button', { name: '演習へ進む' }).click()
  await play(page, 'e2', 'e3')
  await expect(page.getByRole('status')).toContainText('合法手')
  await page.getByRole('button', { name: /ヒント/ }).click()
  await play(page, 'e2', 'e4')
  await workshop(page, 1)
  await page.reload()
  const expected: Record<string, string> = {
    '白から見て右手前のマスは？': 'h1・明色',
    '盤を反転した直後、e4 にいた白ポーンはどこにいる？': 'e4 のまま',
    'e2 から e3 に変わるものは？': '段だけ',
  }
  const form = assessment(lessons[0], 0)
  for (let i = 0; i < 5; i++) {
    const q = await currentQuestion(page, i, form.questions)
    await page
      .getByRole('button', {
        name: expected[q.question] ?? q.choices[q.correct],
        exact: true,
      })
      .click()
  }
  await expect(page.getByText('5 / 6 問回答済み')).toBeVisible()
  await play(page, 'e2', 'e3')
  await page.getByRole('button', { name: '修了を記録' }).click()
  await expect(page.getByText('講義を修了しました')).toBeVisible()
  await page.goto('/review')
  await page.getByRole('button', { name: /チェスとは何か/ }).click()
  await play(page, 'e2', 'e4')
  await expect(page.getByRole('status')).toContainText('正解')
  await page.goto('/history')
  await expect(page.getByText('1 / 48')).toBeVisible()
  expect(errors).toEqual([])
})
test('全章の講義と章末試験を受講', async ({ page }) => {
  test.setTimeout(300000)
  await page.goto('/lesson/1')
  for (const l of lessons) {
    await expect(
      page.getByRole('heading', { level: 1, name: l.title, exact: true }),
    ).toBeVisible()
    await expect(page.locator('.lessonText .explain')).not.toBeEmpty()
    for (const san of l.line) {
      await page.getByLabel('次の手', { exact: true }).click()
      await expect(page.locator('.boardPanel .notation')).toContainText(san)
    }
    await page.getByRole('button', { name: '演習へ進む' }).click()
    await expect(
      page.getByText('駒を選び、移動先を選んでください。'),
    ).toBeVisible()
    const m = position(l.fen, [l.line[0]]).history({ verbose: true })[0]
    await play(page, m.from, m.to)
    if (m.promotion)
      await page.getByRole('button', { name: 'クイーン', exact: true }).click()
    await workshop(page, l.id)
    const form = assessment(l, 0)
    for (let i = 0; i < form.questions.length; i++) {
      const q = await currentQuestion(page, i, form.questions)
      await page
        .getByRole('button', { name: q.choices[q.correct], exact: true })
        .click()
    }
    const q = form.board
    await expect(
      page.getByRole('heading', { name: q.prompt, exact: true }),
    ).toBeVisible()
    const bm = position(q.fen, [q.san]).history({ verbose: true })[0]
    await play(page, bm.from, bm.to)
    if (bm.promotion)
      await page
        .getByRole('button', {
          name: bm.promotion === 'n' ? 'ナイト' : 'クイーン',
          exact: true,
        })
        .click()
    await page.getByRole('button', { name: '修了を記録' }).click()
    await expect(page.getByText('講義を修了しました')).toBeVisible()
    if (l.id < 48)
      await page.getByRole('link', { name: '次の講義', exact: true }).click()
  }
  await page.goto('/history')
  await expect(page.getByText('48 / 48')).toBeVisible()
})
test('CPU実応手・棋譜保存・Stockfish解析・復習作成', async ({ page }) => {
  await page.goto('/play')
  await page.getByRole('button', { name: '対局を始める' }).click()
  await play(page, 'e2', 'e4')
  await expect(page.getByRole('heading', { name: 'あなたの手番' })).toBeVisible(
    { timeout: 35000 },
  )
  await expect(page.getByText(/^e4\s/)).toBeVisible()
  await page.reload()
  await expect(page.getByText(/^e4\s/)).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: '投了する' }).click()
  await page.getByRole('link', { name: 'この棋譜を分析する' }).click()
  await expect(page.getByRole('button', { name: '次 →' })).toBeEnabled()
  await page.getByRole('button', { name: 'この局面を解析' }).click()
  await expect(page.locator('.variation')).toHaveCount(3, { timeout: 35000 })
  await page.getByRole('button', { name: '復習に保存' }).click()
  await expect(page.getByRole('status')).toContainText('保存')
  await page.getByRole('button', { name: '全手を解析' }).click()
  await expect(
    page.getByRole('heading', { name: '評価変化が大きい局面' }),
  ).toBeVisible()
  await expect(page.getByText('解析中…')).toHaveCount(0)
  await page.reload()
  await expect(
    page.getByRole('heading', { name: '評価変化が大きい局面' }),
  ).toBeVisible()
})
test('スマホの講義一覧・設定・異常PGN', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'メニュー' }).click()
  await page.getByRole('navigation').getByText('講義一覧').click()
  await expect(page.getByText('第1章　チェス入門')).toBeVisible()
  await page.goto('/settings')
  await page.getByRole('button', { name: 'ライトテーマに切り替え' }).click()
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'ダークテーマに切り替え' }),
  ).toBeVisible()
  await page.goto('/analysis')
  await page.getByLabel('PGN', { exact: true }).fill('1. not-a-move')
  await page.getByRole('button', { name: '棋譜を読み込む' }).click()
  await expect(page.getByRole('status')).toContainText('確認')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})

test('キーボードの盤面操作と合法な別解', async ({ page }) => {
  await page.goto('/drill/1')
  const first = page.locator('[data-square=e2]')
  await first.focus()
  await first.press('Enter')
  await first.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toContainText('正解')
  await page.goto('/lesson/4')
  await page.getByRole('button', { name: '演習へ進む' }).click()
  await play(page, 'd8', 'h4')
  await page.getByRole('button', { name: '応用実習へ' }).click()
  await play(page, 'e1', 'f1')
  await expect(
    page.getByRole('button', { name: '理解度確認に進む' }),
  ).toBeEnabled()
})
test('エンジン読込失敗後に再試行してCPUが着手', async ({ page }) => {
  await page.route('**/engine/stockfish-19-lite-single.js', (r) => r.abort())
  await page.goto('/play')
  await page
    .getByRole('combobox', { name: '手番', exact: true })
    .selectOption('b')
  await page.getByRole('button', { name: '対局を始める' }).click()
  await expect(page.getByRole('alert')).toContainText('Stockfish')
  await page.unroute('**/engine/stockfish-19-lite-single.js')
  await page.getByRole('button', { name: '再試行' }).click()
  await expect(page.getByRole('heading', { name: 'あなたの手番' })).toBeVisible(
    { timeout: 35000 },
  )
})
test('教材解説と不正バックアップでの記録保全', async ({ page }) => {
  await page.goto('/lesson/1')
  await page.getByText('講義について質問する').click()
  await page.getByRole('button', { name: '解説を読む' }).click()
  await expect(page.getByRole('status')).toContainText('20 手')
  await page.goto('/settings')
  page.once('dialog', (d) => d.accept())
  await page.locator('input[type=file]').setInputFiles({
    name: 'legacy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        games: [],
        review: [],
        attempts: [],
        progress: [
          {
            id: 1,
            step: 3,
            board: false,
            complete: true,
            manual: true,
            answers: [],
            seconds: 0,
            updated: 1,
            version: 1,
          },
        ],
      }),
    ),
  })
  await expect(page.getByText('復元しました。')).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.locator('input[type=file]').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":1,"progress":[]}'),
  })
  await expect(page.getByRole('status')).toContainText('保持')
  await page.goto('/history')
  await expect(page.getByText('手動修了')).toBeVisible()
})

test('2手メイトの全分岐を盤上で再現', async ({ page }) => {
  await page.goto('/lesson/13')
  await page.getByText('発展問題　白の2手で必ず詰むことを確かめる').click()
  const study = page
    .locator('details')
    .filter({ has: page.getByRole('combobox', { name: '調べる黒の応手' }) })
  for (const reply of ['Kh7', 'a5']) {
    await study.getByRole('combobox').selectOption(reply)
    for (const sq of ['f6', 'f7', 'e2', 'h5'])
      await study.locator('[data-square="' + sq + '"]').click()
    await expect(study.getByRole('status')).toContainText('詰みです')
  }
})

test('オフラインで講義とCPUを利用', async ({ page, context }) => {
  await page.goto('/settings')
  await page.getByRole('button', { name: 'オフライン教材を準備・更新' }).click()
  await expect(
    page.getByText('講義・演習・CPU対局のオフライン準備が完了しました。'),
  ).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await page.goto('/drill/1')
  await play(page, 'e2', 'e4')
  await expect(page.getByText(/^正解。/)).toBeVisible()
  await page.goto('/play')
  await page.getByRole('button', { name: '対局を始める' }).click()
  await play(page, 'e2', 'e4')
  await expect(page.getByText(/^e4\s/)).toBeVisible({ timeout: 35000 })
})
test('解説の途中再開と元の選択問題の復習', async ({ page }) => {
  await page.goto('/lesson/4')
  await page.getByRole('button', { name: /解説盤を開く/ }).click()
  await page.getByRole('button', { name: '詰みと手詰まり' }).click()
  await page.getByRole('button', { name: '縦から王手' }).click()
  await expect(page.locator('fieldset')).toContainText('もう一度')
  await page.reload()
  await expect(page.locator('fieldset')).toContainText('Qf7')
  await page.goto('/review')
  await page.getByRole('button', { name: /Qf7 の後/ }).click()
  await page.getByRole('button', { name: 'かかっていない' }).click()
  await expect(page.getByRole('status')).toContainText('正解')
})

test('スマホ盤の各段は駒の有無にかかわらず正方形', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/lesson/2')
  await expect(page.locator('[data-square=a1]')).toBeVisible()
  const squares = await page.locator('[data-square]').evaluateAll((nodes) =>
    nodes.map((n) => {
      const r = n.getBoundingClientRect()
      return Math.abs(r.width - r.height)
    }),
  )
  expect(Math.max(...squares)).toBeLessThan(1)
})
test('旧版の途中データから不合格・別局面で再試験', async ({ page }) => {
  const progress = {
    id: 6,
    step: 2,
    board: true,
    answers: Array(12).fill(false),
    complete: false,
    manual: false,
    updated: 100,
    seconds: 360,
    version: 1,
    labMoves: workshops[5].paths[0],
    labSolved: true,
  }
  await page.goto('/settings')
  page.once('dialog', (d) => d.accept())
  await page.locator('input[type=file]').setInputFiles({
    name: 'v1.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        progress: [progress],
        games: [],
        attempts: [],
        review: [],
      }),
    ),
  })
  await expect(page.getByText('復元しました。')).toBeVisible()
  await page.goto('/lesson/6')
  await expect(
    page.getByRole('heading', {
      name: 'ルークの通り道を調べ、c3 の敵を取る。',
    }),
  ).toBeVisible()
  await play(page, 'c1', 'c3')
  await page.getByRole('button', { name: '解説を読んでもう一度挑戦' }).click()
  const form = assessment(lessons[5], 1)
  for (let i = 0; i < form.questions.length; i++) {
    const q = await currentQuestion(page, i, form.questions)
    await page
      .getByRole('button', { name: q.choices[q.correct], exact: true })
      .click()
  }
  await expect(
    page.getByRole('heading', { name: 'ポーンで敵を取る。' }),
  ).toBeVisible()
  await play(page, 'd3', 'c4')
  await page.getByRole('button', { name: '修了を記録' }).click()
  await expect(page.getByText('講義を修了しました')).toBeVisible()
  await page.goto('/history')
  await expect(page.getByText('初回 8%')).toBeVisible()
  await expect(page.getByText('再挑戦 100%')).toBeVisible()
})

test('初回の盤と実演ボタンはスクロール不要。実演は採点しない', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await page.getByRole('link', { name: '最初の講義を始める' }).click()
  await expect(page.locator('.board').first()).toBeInViewport({ ratio: 1 })
  const start = page.getByRole('button', { name: '実演を見る' })
  await expect(start).toBeInViewport({ ratio: 1 })
  await start.click()
  await page.getByText('一時停止', { exact: true }).click()
  await play(page, 'e2', 'e4')
  await expect(page.locator('.lessonText h2')).toContainText('e2 → e4')
  await page.reload()
  await expect(page.locator('.lessonText h2')).toContainText('e2 → e4')
  await page.getByText('続きを再生').click()
  await expect(page.getByText('もう一度見る', { exact: true })).toBeVisible()
  await page.getByLabel('前の手', { exact: true }).click()
  await page.getByText('演習へ進む').click()
  await expect(page.getByText('応用実習へ')).toHaveCount(0)
  await play(page, 'e2', 'e3')
  await expect(page.getByRole('status')).toContainText('今の手は1マス')
})

test('第24講は王手になるルーク昇格も受け入れる', async ({ page }) => {
  await page.goto('/lesson/24')
  await page.getByText('演習へ進む').click()
  for (const piece of ['ナイト', 'ルーク']) {
    await play(page, 'c7', 'c8')
    await page.getByRole('button', { name: piece, exact: true }).click()
    await expect(page.getByRole('status')).toContainText(
      piece === 'ナイト' ? '合法手' : 'ルークも',
    )
  }
  await page.reload()
  await expect(page.getByText('ルークの横の利きで王手です。')).toBeVisible()
})

test('第24講の解説盤でルーク昇格の王手も正解になる', async ({ page }) => {
  await page.goto('/lesson/24')
  await page.getByRole('button', { name: /解説盤を開く/ }).click()
  await page.getByRole('button', { name: '昇格を急ぐ前に' }).click()
  const study = page.locator('.study').filter({ hasText: '解説とミニ演習' })
  await study.locator('[data-square="b7"]').click()
  await study.locator('[data-square="b8"]').click()
  await page.getByRole('button', { name: 'ルーク', exact: true }).click()
  await expect(study).toContainText('b8=R+ は条件を満たしています')
  await expect(study).toContainText('演習済み 1 /')
  await page.reload()
  await expect(study).toContainText('演習済み 1 /')
})
