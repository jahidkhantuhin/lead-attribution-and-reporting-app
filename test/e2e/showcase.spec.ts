import { expect, test } from './fixtures'

test('opens the showcase dashboard without a backend', async ({ page }) => {
  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: 'Dashboard', exact: true }),
  ).toBeVisible()
})
