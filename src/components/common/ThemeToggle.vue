<script setup lang="ts">
import { Moon, Sun } from '@lucide/vue'
import { computed, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const system = window.matchMedia('(prefers-color-scheme: dark)')
const dark = ref(document.documentElement.classList.contains('dark'))
const label = computed(() => t(dark.value ? 'landing.light' : 'landing.dark'))

function applyTheme(value: boolean) {
  dark.value = value
  document.documentElement.classList.toggle('dark', value)
}

function followSystem() {
  applyTheme(system.matches)
}

function toggleTheme() {
  system.removeEventListener('change', followSystem)
  applyTheme(!dark.value)
  try {
    localStorage.setItem('app_theme', dark.value ? 'dark' : 'light')
  } catch {
    // The current tab can still change appearance with storage disabled.
  }
}

if (!document.documentElement.hasAttribute('data-theme-override')) {
  system.addEventListener('change', followSystem)
}
onUnmounted(() => system.removeEventListener('change', followSystem))
</script>

<template>
  <button type="button" :aria-label="label" :title="label" @click="toggleTheme"
    class="inline-flex size-10 shrink-0 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800">
    <Sun v-if="dark" :size="19" />
    <Moon v-else :size="19" />
  </button>
</template>
