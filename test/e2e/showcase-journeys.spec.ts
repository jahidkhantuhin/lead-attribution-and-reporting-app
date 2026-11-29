import { expect, test } from './fixtures'

const attributionPath =
  '/reports/lead-details-report?client=1&location_ids=1&dates=2026-11-01&dates=2026-11-15'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-18T12:00:00Z'))
})

test('signs in with showcase credentials and follows the requested next page', async ({
  page,
}) => {
  await page.goto('/login?redirect=%2Freports')
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  const submit = page.getByRole('button', { name: 'Sign in', exact: true })
  await expect(submit).toBeDisabled()
  await page.getByLabel('Email address').fill('operator@example.test')
  await page.getByLabel('Password', { exact: true }).fill('example-password')
  await submit.click()
  await expect(page).toHaveURL(/\/reports$/)
  await expect(
    page.getByRole('heading', { name: 'Reporting Hub', exact: true }),
  ).toBeVisible()
})

test('applies attribution dates and opens a lead record', async ({ page }) => {
  await page.goto(attributionPath)
  await expect(page.getByText('Total leads', { exact: true })).toBeVisible()
  await page.getByLabel('End date', { exact: true }).fill('2026-11-17')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.getAll('dates').join(',') === '2026-11-01,2026-11-17',
  )
  const activity = page.getByRole('tab', { name: 'Lead Activity' })
  await activity.click()
  await expect(activity).toHaveAttribute('aria-selected', 'true')
  const row = page
    .getByRole('row')
    .filter({
      has: page.getByRole('button', { name: 'View details' }),
    })
    .first()
  await row.getByRole('button', { name: 'View details' }).click()
  const detail = page.getByRole('dialog')
  await expect(detail).toBeVisible()
  await expect(detail.getByText('Procedure', { exact: true })).toBeVisible()
  await detail.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(detail).toBeHidden()
})

test('exports the attribution report to the local showcase file', async ({
  page,
  request,
}) => {
  await page.goto(attributionPath)
  await page.getByRole('button', { name: 'Export to Drive' }).click()
  const dialog = page.getByRole('dialog')
  await expect(
    dialog.getByText('Report uploaded to Google Drive'),
  ).toBeVisible()
  const file = dialog.getByRole('link', { name: 'Open File' })
  await expect(file).toHaveAttribute('href', '/showcase-report.txt')
  const result = await request.get('/showcase-report.txt')
  expect(result.ok()).toBe(true)
  expect(await result.text()).toContain('synthetic showcase export placeholder')
})

test('edits a client and shows the saved value on its details page', async ({
  page,
}) => {
  await page.goto('/client-records/1')
  await page.getByRole('link', { name: 'Edit client' }).click()
  await expect(page).toHaveURL(/\/client-records\/1\/edit$/)
  await page
    .getByLabel('Email *', { exact: true })
    .fill('updated-client@example.test')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page).toHaveURL(/\/client-records\/1$/)
  await expect(
    page.getByText('updated-client@example.test', { exact: true }),
  ).toBeVisible()
})
