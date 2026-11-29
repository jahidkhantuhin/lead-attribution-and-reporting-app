import { useNuxtApp, useRouter } from '#app'
import { flushPromises } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import AddLocation from '~/pages/client-records/[client_id]/locations/add.vue'
import AddClient from '~/pages/client-records/add.vue'
import AssignLocations from '~/pages/location-settings/add.vue'
import AddMember from '~/pages/users/add.vue'
import {
  button,
  field,
  mockVisualViewport,
  select,
} from '../support/form-controls'
import { renderNuxt } from '../support/render-nuxt'

beforeAll(mockVisualViewport)
afterEach(() => vi.restoreAllMocks())
afterAll(() => vi.unstubAllGlobals())

it('validates a team member before sending the completed form', async () => {
  const create = vi.spyOn(useNuxtApp().$services.users, 'create')
  const view = await renderNuxt(AddMember, { route: '/users/add' })
  await flushPromises()
  await view.get('form').trigger('submit')
  await flushPromises()
  expect(view.text()).toContain('This field is required.')
  expect(create).not.toHaveBeenCalled()

  await field(view.element, 'First name').setValue('Example')
  await field(view.element, 'Last name').setValue('Operator')
  await field(view.element, 'Email address').setValue('operator@example.test')
  await select(view.element, 'Role', 'account manager')
  const password = 'Example123!'
  await field(view.element, 'New password').setValue(password)
  await field(view.element, 'Confirm new password').setValue(password)
  await view.get('form').trigger('submit')
  await flushPromises()

  expect(create).toHaveBeenCalledExactlyOnceWith({
    first_name: 'Example',
    last_name: 'Operator',
    email: 'operator@example.test',
    role_id: 2,
    password,
    password_confirmation: password,
  })
  await vi.waitFor(() =>
    expect(useRouter().currentRoute.value.path).toBe('/users'),
  )
})

it('validates client contact fields and sends the selected account manager', async () => {
  const create = vi.spyOn(useNuxtApp().$services.clients, 'create')
  const view = await renderNuxt(AddClient, { route: '/client-records/add' })
  await flushPromises()
  await view.get('form').trigger('submit')
  await flushPromises()
  expect(view.text()).toContain('Email is required')
  expect(create).not.toHaveBeenCalled()

  await field(view.element, 'First name *').setValue('Example')
  await field(view.element, 'Last name *').setValue('Client')
  await field(view.element, 'Email *').setValue('client@example.test')
  await field(view.element, 'Phone *').setValue('2025550116')
  await select(view.element, 'Account manager *', 'Jordan Lee')
  await view.get('form').trigger('submit')
  await flushPromises()

  expect(create).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      first_name: 'Example',
      last_name: 'Client',
      email: 'client@example.test',
      phone_number: '2025550116',
      account_manager_id: 2,
    }),
  )
  await vi.waitFor(() =>
    expect(useRouter().currentRoute.value.path).toMatch(
      /^\/client-records\/\d+$/,
    ),
  )
})

it('validates a new location and submits it under the routed client', async () => {
  const create = vi.spyOn(useNuxtApp().$services.locations, 'create')
  const view = await renderNuxt(AddLocation, {
    route: '/client-records/1/locations/add',
  })
  await flushPromises()
  await view.get('form').trigger('submit')
  await flushPromises()
  expect(view.text()).toContain('Website is required')
  expect(create).not.toHaveBeenCalled()

  for (const [label, value] of Object.entries({
    'Name *': 'Example Central',
    'Address *': '100 Example Avenue',
    'ZIP code *': '00000',
    'Website *': 'https://central.example.test',
    'Marchex ID *': 'DEMO-CENTRAL',
    'Reporting email *': 'central@example.test',
  })) {
    await field(view.element, label).setValue(value)
  }
  await select(view.element, 'Account manager *', 'Jordan Lee')
  await select(view.element, 'Status *', 'Paying Client')
  await view.get('form').trigger('submit')
  await flushPromises()

  expect(create).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      client_id: 1,
      name: 'Example Central',
      status: 'paying_client',
      website: 'https://central.example.test',
    }),
  )
  await vi.waitFor(() =>
    expect(useRouter().currentRoute.value.path).toBe('/client-records/1'),
  )
})

it('requires a client before assigning the location selected by the route', async () => {
  const assign = vi.spyOn(useNuxtApp().$services.locations, 'assignClient')
  const view = await renderNuxt(AssignLocations, {
    route: '/location-settings/add?id=5',
  })
  await flushPromises()
  expect(view.text()).toContain('Riverfront Intake')
  expect(button(view.element, 'Assign locations').element.disabled).toBe(true)
  await view.get('form').trigger('submit')
  await flushPromises()
  expect(assign).not.toHaveBeenCalled()

  await select(view.element, 'Client', 'Cedar Dental Studio')
  expect(button(view.element, 'Assign locations').element.disabled).toBe(false)
  await view.get('form').trigger('submit')
  await flushPromises()

  expect(assign).toHaveBeenCalledExactlyOnceWith({
    client_id: 1,
    location_ids: [5],
  })
  await vi.waitFor(() =>
    expect(useRouter().currentRoute.value.path).toBe('/location-settings'),
  )
})
