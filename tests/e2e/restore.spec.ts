import { expect, test } from '@playwright/test'

test('復元時に進行中の対局は保持し、置き換えた終局記録は再登録しない', async ({ page }) => {
  async function restore(valid = true) {
    await page.goto('/settings')
    page.once('dialog', (d) => d.accept())
    await page.locator('input[type=file]').setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({
        version: 1, games: [], review: [], attempts: [],
        progress: valid ? [] : [{
          id: 1, step: 1, board: true, basicMove: '', complete: false,
          manual: false, answers: [], seconds: 0, updated: 1, version: 1,
        }],
      })),
    })
    await expect(page.getByRole('status')).toContainText(valid ? '復元しました' : '保持')
    await page.goto('/play')
  }

  await page.goto('/play')
  await page.getByRole('button', { name: '対局を始める' }).click()
  const resign = page.getByRole('button', { name: '投了する' })
  await expect(resign).toBeVisible()
  await restore()
  page.once('dialog', (d) => d.accept())
  await resign.click()
  const saved = page.getByRole('link', { name: /投了/ })
  await expect(saved).toBeVisible()
  await restore(false)
  await expect(saved).toBeVisible()
  const analysis = page.getByRole('link', { name: 'この棋譜を分析する' })
  await expect(analysis).toBeVisible()
  await restore()
  await expect(page.getByText('対局を終えると、ここから棋譜を開けます。')).toBeVisible()
  await expect(analysis).toHaveCount(0)
  await expect(saved).toHaveCount(0)
})
