import { expect, it } from 'vitest'
import RecordFacts from '~/components/records/RecordFacts.vue'
import { makeClient } from '../support/factories'
import { renderNuxt } from '../support/render-nuxt'

it('renders a synthetic client name and an empty-field fallback in Nuxt', async () => {
  const client = makeClient({ name: 'Example Dental Office' })
  const view = await renderNuxt(RecordFacts, {
    props: {
      fields: [{ label: 'Client', value: client.name }, { label: 'Phone' }],
    },
  })

  expect(view.text()).toContain('Example Dental Office')
  expect(view.text()).toContain('—')
})
