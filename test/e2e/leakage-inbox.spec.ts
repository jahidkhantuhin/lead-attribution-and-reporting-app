import { expect, test } from './fixtures'

test('opens the Leakage Inbox with scope controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/leakage-inbox')
  await expect(
    page.getByRole('heading', { name: 'Leakage Inbox', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('combobox', { name: 'Inbox client' }),
  ).toBeEnabled()
  await expect(
    page.getByRole('button', { name: 'Find leakage' }),
  ).toBeDisabled()
})

test('deduplicates, claims, and updates a scoped showcase Inbox item', async ({
  request,
}) => {
  const path = '/api/insights/inbox?clientId=1&locationId=1'
  const collect = {
    action: 'collect',
    startDate: '2026-11-08',
    endDate: '2026-11-08',
  }
  const initial = await request.post(path, { data: collect })
  expect(initial.status()).toBe(200)
  const initialBody: {
    data: { items: { id: string; topic: string }[]; synthetic: boolean }
  } = await initial.json()
  expect(initialBody.data.synthetic).toBe(true)
  const item = initialBody.data.items.find(
    ({ topic }) => topic === 'missedCalls',
  )
  expect(item).toBeDefined()
  const second = await request.post(path, { data: collect })
  expect(await second.json()).toEqual(initialBody)
  expect(
    (
      await request.post(path, {
        data: { action: 'status', id: item!.id, status: 'resolved' },
      })
    ).status(),
  ).toBe(409)
  expect(
    (
      await request.post(path, { data: { action: 'claim', id: item!.id } })
    ).status(),
  ).toBe(200)
  expect(
    (
      await request.post(path, {
        data: { action: 'status', id: item!.id, status: 'in-progress' },
      })
    ).status(),
  ).toBe(200)
  const note = await request.post(path, {
    data: { action: 'note', id: item!.id, note: 'evidence-reviewed' },
  })
  expect(note.status()).toBe(200)
  expect(await note.json()).toMatchObject({
    data: {
      items: expect.arrayContaining([
        expect.objectContaining({ id: item!.id, status: 'in-progress' }),
      ]),
    },
  })
  const other = path.replace('locationId=1', 'locationId=4')
  expect(
    (
      await request.post(other, { data: { action: 'claim', id: item!.id } })
    ).status(),
  ).toBe(404)
})
