<script setup lang="ts">
import { ArrowLeft, Database } from '@lucide/vue'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ToolIcon from '@/components/common/ToolIcon.vue'
import { getModule } from '@/modules'

const props = defineProps<{ tool?: string; title: string; subtitle?: string }>()
const { t } = useI18n()
const module = computed(() => props.tool && getModule(props.tool))
const heading = ref<HTMLHeadingElement>()
defineExpose({ focus: () => heading.value?.focus() })
</script>

<template>
  <header class="mb-6">
    <router-link to="/" class="mb-5 inline-flex items-center gap-1.5 rounded text-sm font-medium text-gray-600 hover:text-blue-700 dark:text-gray-400 dark:hover:text-blue-300">
      <ArrowLeft :size="16" class="rtl:rotate-180" />
      {{ t('landing.allTools') }}
    </router-link>
    <div class="flex items-center flex-wrap gap-4">
      <span class="flex size-12 shrink-0 items-center justify-center rounded-lg"
        :class="module ? module.iconClass : 'bg-blue-50 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300'">
        <ToolIcon v-if="module" :tool="module" :size="26" />
        <Database v-else :size="26" aria-hidden="true" />
      </span>
      <div class="min-w-0 flex-1 basis-40">
        <h1 ref="heading" tabindex="-1" class="text-2xl font-bold leading-tight wrap-anywhere">{{ title }}</h1>
        <p v-if="subtitle" class="mt-1 text-sm text-gray-600 dark:text-gray-400">{{ subtitle }}</p>
      </div>
      <slot />
    </div>
  </header>
</template>
