<script setup lang="ts">
import { computed } from 'vue'
import type { ToolModule } from '@/types'

const props = defineProps<{ tool: ToolModule; size: number }>()

// Only repository assets enter the CSS mask. Vite inlines these small files,
// so a card and its tool header share one asset without injecting SVG markup.
const icons = import.meta.glob<string>('/assets/icons/*.svg', {
  import: 'default',
  query: '?url',
  eager: true,
})
const mask = computed(() => {
  const url = icons[`/assets/icons/${props.tool.id}.svg`]
  return `url("${url}") center / contain no-repeat`
})
</script>

<template>
  <span
    aria-hidden="true"
    class="tool-icon inline-block shrink-0 bg-current"
    :style="{ width: size + 'px', height: size + 'px', mask }"
  />
</template>
