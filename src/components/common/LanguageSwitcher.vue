<script setup lang="ts">
import { Check, ChevronDown, Globe } from '@lucide/vue'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { type SupportedLocale, setLocale } from '@/i18n'

const { locale, t } = useI18n()
const open = ref(false)
const trigger = ref<HTMLButtonElement>()
const languages: Record<SupportedLocale, string> = {
  id: 'Bahasa Indonesia',
  en: 'English',
  es: 'Español',
  uz: 'Oʻzbek',
  pt: 'Português',
  tr: 'Türkçe',
  ru: 'Русский',
  uk: 'Українська',
  ar: 'العربية',
  fa: 'فارسی',
}

function close() {
  open.value = false
  trigger.value?.focus()
}

function leaveMenu(event: FocusEvent) {
  if (
    event.currentTarget instanceof Node &&
    event.relatedTarget instanceof Node &&
    !event.currentTarget.contains(event.relatedTarget)
  )
    open.value = false
}

function select(code: SupportedLocale) {
  close()
  void setLocale(code)
}
</script>

<template>
  <div class="relative" @keydown.esc.stop="close" @focusout="leaveMenu">
    <button
      type="button" ref="trigger"
      @click="open = !open"
      :aria-label="t('landing.language') + ' · ' + languages[locale as SupportedLocale]"
      :aria-expanded="open"
      class="flex h-10 items-center gap-2 px-2.5 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors duration-100 text-sm font-medium text-gray-600 dark:text-gray-300"
    >
      <Globe :size="18" />
      <span class="hidden md:inline">{{ languages[locale as SupportedLocale] }}</span>
      <ChevronDown class="hidden md:inline" :size="14" />
    </button>
    <div
      v-if="open"
      class="absolute start-1/2 z-50 mt-1 w-44 -translate-x-1/2 rtl:translate-x-1/2 max-h-[70vh] overflow-auto p-1 bg-white dark:bg-gray-900 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700"
    >
      <button
        v-for="(name, code) in languages"
        :key="code" :lang="code" type="button"
        @click="select(code)"
        :aria-pressed="code === locale"
        class="w-full flex items-center justify-between rounded-md px-3 py-2 text-sm text-start text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 aria-pressed:bg-blue-50 dark:aria-pressed:bg-blue-900/30 aria-pressed:text-blue-700 dark:aria-pressed:text-blue-300"
      >
        {{ name }}
        <Check v-if="code === locale" :size="16" />
      </button>
    </div>
    <div v-if="open" class="fixed inset-0 z-40" @click="close"></div>
  </div>
</template>
