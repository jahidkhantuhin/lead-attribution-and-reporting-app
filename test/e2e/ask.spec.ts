import { expect, test } from './fixtures'

test('opens Ask LeadLens and compares a scoped showcase metric', async ({
  page,
  request,
}) => {
  await page.goto('/search')
  await expect(
    page.getByRole('heading', { name: 'Ask LeadLens', exact: true }),
  ).toBeVisible()
  const path = '/api/insights/ask'
  const data = {
    question: 'Compare missed calls',
    clientId: '1',
    locationId: '1',
    startDate: '2026-11-08',
    endDate: '2026-11-08',
  }
  const response = await request.post(path, { data })
  expect(response.status()).toBe(200)
  expect(await response.json()).toMatchObject({
    data: {
      synthetic: true,
      rows: [{ value: 9 }, { value: 3 }],
      evidence: expect.stringContaining('/reports/kpi?'),
    },
  })
  expect(
    (
      await request.post(path, { data: { ...data, locationId: '99' } })
    ).status(),
  ).toBe(403)
  const unsupported = await request.post(path, {
    data: { ...data, question: 'Compare the revenue of every client' },
  })
  expect(await unsupported.json()).toMatchObject({
    data: { answer: expect.stringContaining('Choose one metric') },
  })
  const client = page.getByRole('combobox', { name: 'Ask client' })
  await expect(client).toBeEnabled()
  await client.press('ArrowDown')
  await page.getByRole('option', { name: 'Cedar Dental Studio' }).click()
  const location = page.getByRole('combobox', { name: 'Ask location' })
  await expect(location).toBeEnabled()
  await location.press('ArrowDown')
  await page.getByRole('option', { name: 'Cedar Downtown' }).click()
  await page.getByLabel('Start date', { exact: true }).fill(data.startDate)
  await page.getByLabel('End date', { exact: true }).fill(data.endDate)
  await page.getByLabel('Question', { exact: true }).fill(data.question)
  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(
    page.getByRole('table').getByRole('cell', { name: '9', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'View KPI report' }),
  ).toHaveAttribute('href', /\/reports\/kpi\?/)
})
