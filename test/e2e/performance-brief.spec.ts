import { expect, test } from './fixtures'

test('opens a dashboard brief with AI disabled and shows its KPI evidence', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00Z'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Last month', exact: true }).click()
  await page.getByRole('button', { name: 'Open brief' }).click()
  const client = page.getByRole('combobox', { name: 'Brief client' })
  await expect(client).toBeEnabled()
  await client.press('ArrowDown')
  await page.getByRole('option', { name: 'Cedar Dental Studio' }).click()
  const location = page.getByRole('combobox', { name: 'Brief location' })
  await expect(location).toBeEnabled()
  await location.press('ArrowDown')
  await page.getByRole('option', { name: 'Cedar Downtown' }).click()
  await page.getByRole('button', { name: 'Generate brief' }).click()
  await expect(
    page.getByText('Deterministic summary', { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText('Synthetic showcase data', { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: /Missed calls moved from/ }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'View evidence', exact: true }).first(),
  ).toHaveAttribute('href', /\/reports\/kpi\?/)
})
