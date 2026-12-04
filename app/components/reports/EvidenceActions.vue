<script setup lang="ts">
defineProps<{
  current: string
  previous?: string
  currentLabel?: string
}>()
</script>

<template>
  <div class="d-flex flex-wrap align-center ga-2 mt-2">
    <v-btn
      :to="current"
      color="primary"
      variant="tonal"
      rounded="lg"
      prepend-icon="mdi-chart-box-outline"
      append-icon="mdi-arrow-right"
    >
      {{ currentLabel ?? 'View evidence' }}
    </v-btn>
    <v-btn
      v-if="previous"
      :to="previous"
      variant="outlined"
      rounded="lg"
      prepend-icon="mdi-calendar-clock"
    >
      View previous period
    </v-btn>
  </div>
</template>
