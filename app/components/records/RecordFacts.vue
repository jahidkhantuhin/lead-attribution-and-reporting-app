<script setup lang="ts">
defineProps<{ fields: { label: string; value?: string | number | null }[] }>()
</script>

<template>
  <dl class="record-facts">
    <div v-for="field in fields" :key="field.label">
      <dt>{{ field.label }}</dt>
      <dd>{{ field.value === '' ? '—' : (field.value ?? '—') }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.record-facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
  gap: 0.5rem;
  margin: 0;
}

.record-facts > div {
  min-width: 0;
  padding: 0.625rem 0.75rem;
  border-radius: 0.5rem;
  background: var(--workspace-subtle);
}

dt {
  color: var(--workspace-muted);
  font-size: 0.75rem;
  font-weight: 600;
}

dd {
  margin: 0.125rem 0 0;
  color: var(--workspace-ink);
  font-size: 0.875rem;
  overflow-wrap: anywhere;
}
</style>
