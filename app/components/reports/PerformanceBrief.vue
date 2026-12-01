<script setup lang="ts">
import type { RecordSummary } from '~/types/api'

const props = defineProps<{ startDate?: string; endDate?: string }>()
const { $services } = useNuxtApp()
const session = useSessionStore()
const clients = ref<RecordSummary[]>([])
const locations = ref<RecordSummary[]>([])
const clientId = ref<string | null>(null)
const locationId = ref<string | null>(null)
const expanded = ref(false)
const busy = ref(false)
const loadingScope = ref(false)
const error = ref('')
interface Brief {
  synthetic: boolean
  narration: 'deterministic' | 'assisted'
  limited: Array<{ label: string; reason: string | null }>
  entries: Array<{
    id: string
    whatChanged: string
    possibleExplanation: string
    nextStep: string
    evidence: { current: { href: string }; previous: { href: string } }
  }>
}
const result = ref<Brief>()
let locationRequest = 0
let request: AbortController | undefined

const reasons: Record<string, string> = {
  'reporting-time-zone-unavailable': 'Reporting time zone unavailable',
  'metric-data-incomplete': 'Incomplete report data',
  'low-volume': 'Too few leads to compare',
  'low-booking-volume': 'Too few calls with a known booking outcome',
}
const options = (rows: RecordSummary[]) =>
  rows.map(({ id, name }) => ({ title: name || String(id), value: String(id) }))

function resetBrief() {
  request?.abort()
  request = undefined
  busy.value = false
  result.value = undefined
  error.value = ''
}
watch(
  [() => props.startDate, () => props.endDate, clientId, locationId],
  resetBrief,
)
onScopeDispose(() => request?.abort())

async function openBrief() {
  expanded.value = true
  if (clients.value.length) return
  loadingScope.value = true
  error.value = ''
  try {
    const { data } = await $services.clients.list({ limit: -1 })
    clients.value = data.data.result
  } catch {
    error.value = 'Could not load clients for the brief.'
  } finally {
    loadingScope.value = false
  }
}

async function changeClient() {
  const ticket = ++locationRequest
  locations.value = []
  locationId.value = null
  if (!clientId.value) return
  loadingScope.value = true
  try {
    const { data } = await $services.locations.byClient(clientId.value)
    if (ticket === locationRequest) locations.value = data.data.result
  } catch {
    if (ticket === locationRequest)
      error.value = 'Could not load locations for the brief.'
  } finally {
    if (ticket === locationRequest) loadingScope.value = false
  }
}

async function generate() {
  if (
    !clientId.value ||
    !locationId.value ||
    !props.startDate ||
    !props.endDate ||
    busy.value
  )
    return
  resetBrief()
  const active = new AbortController()
  request = active
  busy.value = true
  try {
    const response = await $fetch<{ data: Brief }>('/api/insights/findings', {
      query: {
        view: 'brief',
        clientId: clientId.value,
        locationId: locationId.value,
        startDate: props.startDate,
        endDate: props.endDate,
      },
      headers: session.accessToken
        ? { Authorization: `Bearer ${session.accessToken}` }
        : undefined,
      signal: active.signal,
    })
    if (request === active) result.value = response.data
  } catch {
    if (request === active)
      error.value = 'The performance brief is unavailable for this selection.'
  } finally {
    if (request === active) busy.value = false
  }
}
</script>

<template>
  <v-card flat class="pa-4">
    <div class="d-flex align-center justify-space-between flex-wrap ga-2">
      <h2 class="text-h6 ma-0">Performance Brief</h2>
      <v-btn v-if="!expanded" variant="outlined" @click="openBrief"
        >Open brief</v-btn
      >
    </div>
    <div v-if="expanded" class="mt-3">
      <form class="brief-controls" @submit.prevent="generate">
        <v-select
          v-model="clientId"
          :items="options(clients)"
          label="Brief client"
          density="compact"
          hide-details
          :disabled="loadingScope"
          @update:model-value="changeClient"
        />
        <v-select
          v-model="locationId"
          :items="options(locations)"
          label="Brief location"
          density="compact"
          hide-details
          :disabled="!clientId || loadingScope"
        />
        <v-btn
          type="submit"
          color="primary"
          :disabled="
            !clientId || !locationId || !startDate || !endDate || loadingScope
          "
          :loading="busy"
          >Generate brief</v-btn
        >
      </form>
      <div class="mt-3" aria-live="polite">
        <p v-if="loadingScope">Loading brief options…</p>
        <p v-else-if="busy">Generating the brief…</p>
        <v-alert v-else-if="error" type="error" variant="tonal">{{
          error
        }}</v-alert>
        <p v-else-if="!startDate || !endDate">
          Apply a report date range to generate a brief.
        </p>
        <template v-else-if="result">
          <div class="d-flex flex-wrap ga-2 mb-3">
            <v-chip v-if="result.synthetic" size="small"
              >Synthetic showcase data</v-chip
            >
            <v-chip size="small">{{
              result.narration === 'assisted'
                ? 'AI-assisted review'
                : 'Deterministic summary'
            }}</v-chip>
          </div>
          <p v-if="!result.entries.length">
            No material changes found for the available metrics.
          </p>
          <div
            v-for="entry in result.entries"
            :key="entry.id"
            class="brief-finding"
          >
            <h3 class="text-subtitle-1 font-weight-bold">
              {{ entry.whatChanged }}
            </h3>
            <p>
              <strong>Possible explanation</strong>
              {{ entry.possibleExplanation }}
            </p>
            <p><strong>What to inspect next</strong> {{ entry.nextStep }}</p>
            <div class="d-flex flex-wrap ga-3">
              <NuxtLink :to="entry.evidence.current.href"
                >View evidence</NuxtLink
              >
              <NuxtLink :to="entry.evidence.previous.href"
                >View previous period</NuxtLink
              >
            </div>
          </div>
          <div v-if="result.limited.length" class="mt-3">
            <h3 class="text-subtitle-1 font-weight-bold">Limited data</h3>
            <ul class="ml-4">
              <li v-for="item in result.limited" :key="item.label">
                {{ item.label }} ·
                {{ reasons[item.reason || ''] || 'Data unavailable' }}
              </li>
            </ul>
          </div>
        </template>
        <p v-else-if="!clients.length">No clients are available.</p>
        <p v-else-if="clientId && !locations.length">
          No locations are available for this client.
        </p>
      </div>
    </div>
  </v-card>
</template>

<style scoped>
.brief-controls {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr)) auto;
  align-items: center;
  gap: 12px;
}

.brief-finding {
  padding: 12px 0;
  border-top: 1px solid rgb(var(--v-theme-on-surface) / 12%);
}

.brief-finding p {
  margin: 4px 0;
}

@media (width <= 640px) {
  .brief-controls {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
