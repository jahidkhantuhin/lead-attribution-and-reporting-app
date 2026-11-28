<script setup lang="ts" generic="T extends { id: string | number }">
defineProps<{
  items: readonly T[]
  selectedId?: T['id']
  label: string
  icon: string
  title: (item: T) => string | null | undefined
  subtitle?: (item: T) => string | null | undefined
}>()

defineEmits<{ select: [item: T] }>()
defineSlots<{ trailing?: (props: { item: T }) => unknown }>()
</script>

<template>
  <ul class="inspector-list" :aria-label="label" role="list">
    <li v-for="item in items" :key="item.id">
      <button
        type="button"
        class="inspector-list-row"
        :aria-pressed="item.id === selectedId"
        @click="$emit('select', item)"
      >
        <v-icon
          :icon="icon"
          size="18"
          class="inspector-list-icon"
          aria-hidden="true"
        />
        <span class="inspector-list-copy">
          <strong>{{ title(item) || item.id }}</strong>
          <span v-if="subtitle" class="inspector-list-subtitle">{{
            subtitle(item)
          }}</span>
        </span>
        <span v-if="$slots.trailing" class="inspector-list-trailing">
          <slot name="trailing" :item="item" />
        </span>
      </button>
    </li>
  </ul>
</template>

<style scoped>
.inspector-list {
  display: grid;
  gap: 4px;
  min-width: 0;
  max-height: 26rem;
  margin: 0;
  padding: 5px;
  overflow: auto;
  list-style: none;
  border: 1px solid var(--workspace-border);
  border-radius: 12px;
  background: var(--workspace-subtle);
}

.inspector-list-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 42px;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 8px;
  color: var(--workspace-ink);
  text-align: start;
}

.inspector-list-row:hover {
  background: var(--workspace-surface);
}

.inspector-list-row[aria-pressed='true'] {
  border-color: var(--workspace-blue);
  background: var(--workspace-tint);
}

.inspector-list-row:focus-visible {
  outline: 2px solid var(--workspace-blue);
  outline-offset: -2px;
}

.inspector-list-icon {
  flex: none;
  color: var(--workspace-blue);
}

.inspector-list-copy {
  display: grid;
  flex: 1 1 auto;
  min-width: 0;
  font-size: 0.875rem;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.inspector-list-subtitle {
  margin-top: 2px;
  color: var(--workspace-muted);
  font-size: 0.75rem;
}

.inspector-list-trailing {
  flex: none;
  color: var(--workspace-muted);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
</style>
