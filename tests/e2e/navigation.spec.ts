import { test, expect } from '@playwright/test'

test('ホーム表示後に追加スクリプトの通信が切れても講義を開ける', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: '講義を始める' })).toBeVisible()
  await page.route('**/assets/*.js', route => route.abort())
  await page.getByRole('link', { name: '講義を始める' }).click()
  await expect(page.locator('.board').first()).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('link', { name: '講義を始める' })).toBeVisible()
})

test('移動先の描画エラーからホームに戻れる', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const read = Storage.prototype.getItem
    Storage.prototype.getItem = function (key) {
      if (key === 'academy-legal') throw Error('storage unavailable')
      return read.call(this, key)
    }
  })
  await page.getByRole('navigation').getByText('CPU対局').click()
  await expect(page.getByText('画面を表示できませんでした')).toBeVisible()
  await page.getByRole('link', { name: 'ホームに戻る' }).click()
  await expect(page.getByRole('link', { name: '講義を始める' })).toBeVisible()
})
