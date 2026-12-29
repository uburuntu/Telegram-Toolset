<script setup lang="ts">
import { Clock } from '@lucide/vue'
import { useI18n } from 'vue-i18n'

defineProps<{
  /** Total wait time in seconds */
  seconds: number
  /** Remaining seconds in countdown */
  remaining: number
  /** Optional progress override for callers with a computed percentage */
  progress?: number
}>()

const { t } = useI18n()
</script>

<template>
  <div v-if="seconds > 0" class="text-sm text-amber-800 dark:text-amber-300 mb-3">
    <div class="flex items-center justify-center gap-2">
      <Clock :size="16" class="shrink-0" />
      <span><slot>{{ t('common.rateLimited', { seconds: remaining }) }}</slot></span>
    </div>
    <!-- Countdown progress bar -->
    <div
      class="w-full max-w-xs mx-auto h-1.5 bg-amber-200 dark:bg-amber-900 rounded-full overflow-hidden mt-2"
    >
      <div
        class="h-full bg-amber-500 transition-all duration-100"
        :style="{ width: `${progress ?? ((seconds - remaining) / seconds) * 100}%` }"
      ></div>
    </div>
  </div>
</template>
