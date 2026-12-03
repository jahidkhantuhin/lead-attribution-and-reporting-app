<script setup lang="ts">
import type { RecordSummary } from '~/types/api'

definePageMeta({ middleware: 'is-authenticated' })
useHead({ title: 'Ask LeadLens' })
useWorkspaceStore().setPageHeading({
  pageTitle: 'Ask LeadLens',
  breadcrumbs: [
    { text: 'Dashboard', to: '/' },
    { text: 'Ask LeadLens', to: '/search', disabled: true },
  ],
})
const { $services } = useNuxtApp()
const session = useSessionStore()
const allowed = computed(
  () => session.isAllowed('view reports') || session.isAllowed('create report'),
)
const clients = ref<RecordSummary[]>([])
const locations = ref<RecordSummary[]>([])
const clientId = ref('')
const locationId = ref('')
const dates = ref<string[]>([])
const question = ref('')
const busy = ref(false)
const error = ref('')
interface Answer {
  answer: string
  metric?: string
  evidence?: string
  limited?: boolean
  synthetic?: boolean
  rows?: Array<{
    startDate: string
    endDate: string
    value: number | null
    freshness: string | null
  }>
}
const result = ref<Answer>()
watch([clientId, locationId, dates, question], () => {
  result.value = undefined
})

async function run(task: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await task()
  } catch {
    error.value = 'Ask LeadLens is unavailable for this selection. Try again.'
  } finally {
    busy.value = false
  }
}
onMounted(
  () =>
    allowed.value &&
    run(async () => {
      clients.value = (
        await $services.clients.list({ limit: -1 })
      ).data.data.result
    }),
)
async function changeClient() {
  locationId.value = ''
  locations.value = []
  if (clientId.value)
    await run(async () => {
      locations.value = (
        await $services.locations.byClient(clientId.value)
      ).data.data.result
    })
}
async function ask() {
  if (
    !clientId.value ||
    !locationId.value ||
    !dates.value[0] ||
    !dates.value[1] ||
    !question.value.trim()
  )
    return
  result.value = undefined
  await run(async () => {
    const response = await $fetch<{ data: Answer }>('/api/insights/ask', {
      method: 'POST',
      body: {
        clientId: String(clientId.value),
        locationId: String(locationId.value),
        startDate: dates.value[0],
        endDate: dates.value[1],
        question: question.value,
      },
      headers: session.accessToken
        ? { Authorization: `Bearer ${session.accessToken}` }
        : undefined,
    })
    result.value = response.data
  })
}
</script>

<template>
  <v-alert v-if="!allowed" type="warning"
    >You do not have access to Ask LeadLens.</v-alert
  >
  <div v-else class="d-grid ga-4">
    <v-card flat class="pa-4">
      <h2 class="text-h6 mb-2">Compare a supported metric</h2>
      <form @submit.prevent="ask">
        <div class="ask-scope mb-3">
          <v-select
            v-model="clientId"
            :items="clients"
            item-title="name"
            item-value="id"
            label="Ask client"
            density="compact"
            hide-details
            :disabled="busy"
            @update:model-value="changeClient"
          />
          <v-select
            v-model="locationId"
            :items="locations"
            item-title="name"
            item-value="id"
            label="Ask location"
            density="compact"
            hide-details
            :disabled="busy || !clientId"
          />
        </div>
        <div :inert="busy"><ReportsDateRange v-model="dates" /></div>
        <v-text-field
          v-model="question"
          class="mt-3"
          label="Question"
          hint="Try “Compare missed calls” or “Booking rate”."
          persistent-hint
          maxlength="200"
          :disabled="busy"
        />
        <v-btn
          type="submit"
          color="primary"
          :loading="busy"
          :disabled="
            busy ||
            !clientId ||
            !locationId ||
            !dates[0] ||
            !dates[1] ||
            dates[0] > dates[1] ||
            !question.trim()
          "
          >Ask</v-btn
        >
      </form>
    </v-card>
    <div role="status">
      <p v-if="busy">Working on your request…</p>
      <p v-else-if="result && !error" class="d-sr-only">Answer ready.</p>
    </div>
    <v-alert v-if="error" type="error">{{ error }}</v-alert>
    <v-card v-if="result" flat class="pa-4" aria-live="polite">
      <h2 class="text-h6">Answer</h2>
      <v-chip v-if="result.synthetic" size="small" class="my-2"
        >Synthetic showcase data</v-chip
      >
      <p>{{ result.answer }}</p>
      <v-table v-if="result.rows" density="compact">
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">{{ result.metric }}</th>
            <th scope="col">Data freshness</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in result.rows" :key="row.startDate">
            <td>{{ row.startDate }} to {{ row.endDate }}</td>
            <td>
              {{
                row.value === null
                  ? 'Unavailable'
                  : row.value.toLocaleString('en-US', {
                      maximumFractionDigits: 2,
                    }) + (result.metric === 'Booking rate' ? '%' : '')
              }}
            </td>
            <td>{{ row.freshness || 'Unavailable' }}</td>
          </tr>
        </tbody>
      </v-table>
      <ReportsEvidenceActions
        v-if="result.evidence"
        :current="result.evidence"
        current-label="View KPI report"
      />
    </v-card>
  </div>
</template>

<style scoped>
.ask-scope {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (width <= 640px) {
  .ask-scope {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
