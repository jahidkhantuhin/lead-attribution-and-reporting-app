import { expect, test } from './fixtures'

const path =
  '/api/insights/findings?clientId=1&locationId=1&startDate=2026-11-08&endDate=2026-11-08'
const evidencePath =
  '/reports/kpi?client_id=1&location_ids=1&dates=2026-11-08&dates=2026-11-08&type=daily'

test('returns a synthetic finding and opens the daily KPI evidence', async ({
  request,
  page,
}) => {
  const response = await request.get(path)
  expect(response.status()).toBe(200)
  expect(response.headers()['cache-control']).toBe('private, no-store')
  const body: unknown = await response.json()
  expect(body).toMatchObject({
    data: {
      synthetic: true,
      findings: expect.arrayContaining([
        expect.objectContaining({
          type: 'missedCalls',
          current: 9,
          previous: 3,
          delta: 6,
          evidence: expect.objectContaining({
            current: expect.objectContaining({ href: evidencePath }),
          }),
        }),
      ]),
    },
  })
  await page.goto(evidencePath)
  await expect(
    page.getByRole('heading', { name: 'Daily Performance' }),
  ).toBeVisible()
  await expect(
    page.getByRole('table').getByText('2026-11-08', { exact: true }),
  ).toBeVisible()
})

test('maps invalid filters and denied scope to safe errors', async ({
  request,
}) => {
  let response = await request.get(path + '&unknown=value')
  expect(response.status()).toBe(400)
  expect(await response.json()).toMatchObject({
    error: { code: 'invalid-query', requestId: expect.any(String) },
  })
  response = await request.get(path.replace('locationId=1', 'locationId=99'))
  expect(response.status()).toBe(403)
  expect(await response.json()).toMatchObject({ error: { code: 'forbidden' } })
})
