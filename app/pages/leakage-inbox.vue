<script setup lang="ts">
import type { RecordSummary } from '~/types/api'

definePageMeta({ middleware: 'is-authenticated' })
const title = 'Leakage Inbox'
useHead({ title })
useWorkspaceStore().setPageHeading({
  pageTitle: title,
  breadcrumbs: [
    { text: 'Dashboard', to: '/' },
    { text: title, to: '', disabled: true },
  ],
})
const session = useSessionStore()
const allowed = computed(
  () => session.isAllowed('view reports') || session.isAllowed('create report'),
)
const { $services } = useNuxtApp()
const clients = ref<RecordSummary[]>([])
const locations = ref<RecordSummary[]>([])
const clientId = ref('')
const locationId = ref('')
const dates = ref<string[]>([])
const busy = ref(false)
const statusFilter = ref('')
const error = ref('')
const topics = {
  bookings: 'Booking rate decline',
  missedCalls: 'Missed calls increased',
  scores: 'Unscored calls increased',
}
const nextStatus = {
  open: 'in-progress',
  'in-progress': 'resolved',
  resolved: 'open',
} as const
const statusLabel = {
  open: 'Open',
  'in-progress': 'In progress',
  resolved: 'Resolved',
}
const notes = {
  'evidence-reviewed': 'Evidence reviewed',
  'follow-up-needed': 'Follow-up needed',
  'follow-up-complete': 'Follow-up complete',
}
interface Entry {
  id: string
  topic: keyof typeof topics
  evidence: string
  status: keyof typeof nextStatus
  owner: string | null
  notes: Array<{ kind: keyof typeof notes; at: string }>
}
const result = ref<{ items: Entry[]; synthetic: boolean; viewerId: string }>()
const visible = computed(() =>
  (result.value?.items ?? []).filter(
    (item) => !statusFilter.value || item.status === statusFilter.value,
  ),
)
const selectedNotes = ref<Partial<Record<string, keyof typeof notes>>>({})

async function work(task: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await task()
  } catch {
    error.value = 'Unable to complete this Inbox request. Reload and try again.'
  } finally {
    busy.value = false
  }
}

onMounted(
  () =>
    allowed.value &&
    work(async () => {
      clients.value = (
        await $services.clients.list({ limit: -1 })
      ).data.data.result
    }),
)
async function changeClient() {
  locations.value = []
  locationId.value = ''
  result.value = undefined
  if (clientId.value)
    await work(async () => {
      locations.value = (
        await $services.locations.byClient(clientId.value)
      ).data.data.result
    })
}
async function submit(body?: object) {
  if (!clientId.value || !locationId.value) return
  await work(async () => {
    const response = await $fetch<{ data: NonNullable<typeof result.value> }>(
      '/api/insights/inbox',
      {
        method: body ? 'POST' : 'GET',
        query: { clientId: clientId.value, locationId: locationId.value },
        headers: session.accessToken
          ? { Authorization: `Bearer ${session.accessToken}` }
          : undefined,
        body,
      },
    )
    result.value = response.data
  })
}
</script>

<template>
  <v-alert v-if="!allowed" type="warning" variant="tonal"
    >You do not have access to the Leakage Inbox.</v-alert
  >
  <div v-else class="d-grid ga-4">
    <v-card flat class="pa-4">
      <h2 class="text-h6">Find leakage by location</h2>
      <div class="inbox-scope">
        <v-select
          v-model="clientId"
          :items="clients"
          item-title="name"
          item-value="id"
          label="Inbox client"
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
          label="Inbox location"
          density="compact"
          hide-details
          :disabled="busy || !clientId"
          @update:model-value="result = undefined"
        />
        <ReportsDateRange v-model="dates" />
      </div>
      <div class="d-flex flex-wrap ga-2 mt-3">
        <v-btn
          variant="outlined"
          :disabled="busy || !locationId"
          @click="submit()"
          >Load queue</v-btn
        >
        <v-btn
          color="primary"
          :disabled="
            busy || !locationId || !dates[0] || !dates[1] || dates[0] > dates[1]
          "
          @click="
            submit({
              action: 'collect',
              startDate: dates[0],
              endDate: dates[1],
            })
          "
          >Find leakage</v-btn
        >
      </div>
      <div role="status">
        <p v-if="busy" class="mt-2">Updating Inbox…</p>
        <p v-else-if="result" class="mt-2">
          {{ visible.length }} queue items shown.
        </p>
      </div>
      <v-alert v-if="error" type="error" variant="tonal" class="mt-2">{{
        error
      }}</v-alert>
    </v-card>
    <v-card v-if="result" flat class="pa-4">
      <div class="d-flex flex-wrap align-center ga-3 mb-3">
        <h2 class="text-h6">Prioritized queue</h2>
        <v-chip v-if="result.synthetic" size="small"
          >Synthetic showcase data</v-chip
        >
        <v-select
          v-model="statusFilter"
          label="Queue status"
          :items="[
            { title: 'All statuses', value: '' },
            ...Object.entries(statusLabel).map(([value, title]) => ({
              title,
              value,
            })),
          ]"
          density="compact"
          hide-details
        />
      </div>
      <p v-if="!visible.length">No items match this selection.</p>
      <v-card
        v-for="item in visible"
        :key="item.id"
        variant="outlined"
        class="pa-3 mb-2"
      >
        <div class="d-flex align-center flex-wrap ga-2">
          <h3 class="text-subtitle-1 font-weight-bold">
            {{ topics[item.topic] }}
          </h3>
          <v-chip size="small">{{ statusLabel[item.status] }}</v-chip>
          <span>{{
            item.owner === result.viewerId
              ? 'Assigned to you'
              : item.owner
                ? 'Assigned'
                : 'Unassigned'
          }}</span>
        </div>
        <NuxtLink :to="item.evidence">View evidence</NuxtLink>
        <ul v-if="item.notes.length" class="ml-4 mt-2">
          <li v-for="(note, index) in item.notes" :key="index">
            {{ notes[note.kind] }}
          </li>
        </ul>
        <div class="d-flex flex-wrap align-center ga-2 mt-2">
          <v-btn
            v-if="!item.owner"
            size="small"
            variant="outlined"
            :disabled="busy || item.status === 'resolved'"
            @click="submit({ action: 'claim', id: item.id })"
            >Assign to me</v-btn
          >
          <template v-else-if="item.owner === result.viewerId">
            <v-btn
              size="small"
              variant="outlined"
              :disabled="busy"
              @click="
                submit({
                  action: 'status',
                  id: item.id,
                  status: nextStatus[item.status],
                })
              "
              >{{ statusLabel[nextStatus[item.status]] }}</v-btn
            >
            <v-select
              v-model="selectedNotes[item.id]"
              :items="
                Object.entries(notes).map(([value, title]) => ({
                  title,
                  value,
                }))
              "
              label="Review note"
              density="compact"
              hide-details
              :disabled="busy"
            />
            <v-btn
              size="small"
              :disabled="busy || !selectedNotes[item.id]"
              @click="
                submit({
                  action: 'note',
                  id: item.id,
                  note: selectedNotes[item.id],
                })
              "
              >Add note</v-btn
            >
          </template>
        </div>
      </v-card>
    </v-card>
  </div>
</template>

<style scoped>
.inbox-scope {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 12px;
}

@media (width <= 640px) {
  .inbox-scope {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
