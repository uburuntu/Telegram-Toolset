<script setup lang="ts">
import { CodeXml, EyeOff, LayoutGrid, List, Search, ShieldCheck, Star, X } from '@lucide/vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import ToolIcon from '@/components/common/ToolIcon.vue'
import { useToolPreferences } from '@/composables/useToolPreferences'
import { modules, repositoryUrl } from '@/modules'
import { useAccountsStore, useUiStore } from '@/stores'
import type { ToolModule } from '@/types'

const { t, locale } = useI18n()
const router = useRouter()
const accounts = useAccountsStore()
const ui = useUiStore()
const { list, favorites, toggleFavorite } = useToolPreferences()
const onlyFavorites = ref(false)
const search = ref<HTMLInputElement>()
const query = ref('')

function openTool(tool: ToolModule) {
  if (ui.hasOpenModal) return
  if (!accounts.hasCompatibleAccount(tool.accountType)) {
    ui.openModal('LoginModal', { requiredType: tool.accountType, targetRoute: tool.route.path })
    return
  }
  // The same navigation guard handles switching accounts for clicks and deep links.
  void router.push(tool.route.path)
}

function compatibility(tool: ToolModule) {
  if (
    tool.accountType === 'any' ||
    !accounts.hasAnyAccount ||
    accounts.isActiveAccountCompatible(tool.accountType)
  )
    return ''
  const hint = accounts.hasCompatibleAccount(tool.accountType)
    ? 'landing.switchAccountHint'
    : 'landing.addAccountHint'
  return t(hint, {
    type: t(tool.accountType === 'user' ? 'landing.userAccountType' : 'landing.botTokenType'),
  })
}

const visibleTools = computed(() => {
  const words = query.value.trim().toLocaleLowerCase(locale.value).split(/\s+/)
  return modules.flatMap((tool) => {
    if (onlyFavorites.value && !favorites.value.has(tool.id)) return []
    const name = t(`modules.${tool.messages}.name`)
    const description = t(`modules.${tool.messages}.description`)
    const text = `${name} ${description}`.toLocaleLowerCase(locale.value)
    if (!words.every((word) => text.includes(word))) return []
    return [{ tool, name, description, hint: compatibility(tool) }]
  })
})

function clearSearch() {
  query.value = ''
  search.value?.focus()
}

function focusSearch(event: KeyboardEvent) {
  if (
    event.key !== '/' ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    ui.hasOpenModal ||
    event.defaultPrevented ||
    event.isComposing ||
    (event.target instanceof HTMLElement &&
      (event.target.isContentEditable || event.target.matches('input,select,textarea')))
  )
    return
  event.preventDefault()
  search.value?.focus()
}

onMounted(() => window.addEventListener('keydown', focusSearch))
onUnmounted(() => window.removeEventListener('keydown', focusSearch))
</script>

<template>
  <div class="max-w-6xl mx-auto pt-5 sm:pt-8 pb-10 px-4">
    <header class="catalog-hero relative overflow-hidden rounded-lg bg-[#e7f2ff] dark:bg-[#172d4b]">
      <img src="./flight.svg" alt="" class="flight" />
      <div class="relative z-10 px-5 py-6 sm:p-8 lg:px-10 lg:py-9 sm:w-[56%] lg:w-1/2">
        <h1 class="text-[1.75rem] sm:text-4xl lg:text-[2.5rem] leading-tight font-bold tracking-tight text-[#122a4e] dark:text-white">
          {{ t('landing.title') }}
        </h1>
        <p class="mt-2 text-sm sm:text-base text-gray-600 dark:text-gray-300">{{ t('landing.subtitle') }}</p>
        <div class="mt-4 sm:mt-5 flex flex-col items-start sm:flex-row sm:items-center sm:flex-wrap gap-x-5 gap-y-2 text-xs sm:text-[13px] font-medium text-[#34537a] dark:text-blue-100">
          <span class="flex items-center gap-1.5 max-sm:max-w-[52%]">
            <ShieldCheck class="shrink-0 text-blue-600 dark:text-blue-300" :size="17" />
            {{ t('landing.local') }}
          </span>
          <span class="flex items-center gap-1.5">
            <EyeOff class="shrink-0 text-blue-600 dark:text-blue-300" :size="17" />
            {{ t('landing.noTracking') }}
          </span>
          <a :href="repositoryUrl" target="_blank" rel="noopener noreferrer" class="flex items-center gap-1.5 hover:underline">
            <CodeXml class="shrink-0 text-blue-600 dark:text-blue-300" :size="17" />
            {{ t('landing.openSource') }}
          </a>
        </div>
      </div>
    </header>

    <div class="mt-6 mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div class="flex items-center gap-4 sm:gap-7 text-sm sm:text-base">
        <button type="button" :aria-pressed="!onlyFavorites" @click="onlyFavorites = false"
          class="catalog-tab">
          {{ t('landing.allTools') }}
          <span class="rounded-md px-1.5 py-0.5 bg-gray-100 text-xs dark:bg-gray-800">{{ modules.length }}</span>
        </button>
        <button type="button" :aria-pressed="onlyFavorites" @click="onlyFavorites = true"
          class="catalog-tab">
          <Star :size="17" />
          {{ t('landing.favorites') }}
          <span v-if="favorites.size" class="rounded-md px-1.5 py-0.5 text-xs">{{ favorites.size }}</span>
        </button>
      </div>
      <div class="flex items-center gap-3 w-full md:w-auto">
        <div class="relative min-w-0 flex-1">
          <Search :size="17" class="absolute start-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400" />
          <input ref="search" v-model="query" type="search"
            :placeholder="t('landing.search')" :aria-label="t('landing.search')" aria-keyshortcuts="/"
            class="w-full md:w-64 border border-gray-200 dark:border-gray-700 rounded-md h-10 px-10 bg-white dark:bg-gray-900 text-sm placeholder:text-gray-500 dark:placeholder:text-gray-400 [&::-webkit-search-cancel-button]:hidden"
            @keydown.esc.prevent="clearSearch"
            @keydown.enter.prevent="visibleTools.length === 1 && visibleTools[0] && openTool(visibleTools[0].tool)"
          />
          <button type="button" v-if="query" class="absolute end-0 top-0 size-10 flex items-center justify-center" :aria-label="t('chatSelector.reset')" @click="clearSearch"><X :size="17" /></button>
          <kbd v-else class="hidden md:inline-flex absolute end-3 top-1/2 -translate-y-1/2 rounded border border-gray-200 dark:border-gray-700 w-5 justify-center text-sm text-gray-500 dark:text-gray-400 pointer-events-none">/</kbd>
        </div>
        <div class="inline-flex h-10 p-1 border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900 rounded-md">
          <button type="button" @click="list = false" :aria-pressed="!list" :title="t('landing.grid')" :aria-label="t('landing.grid')" class="view-button"><LayoutGrid :size="17" /></button>
          <button type="button" @click="list = true" :aria-pressed="list" :title="t('landing.list')" :aria-label="t('landing.list')" class="view-button"><List :size="19" /></button>
        </div>
      </div>
    </div>

    <ul v-if="visibleTools.length" :class="list ? 'space-y-2' : 'grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4'">
      <li v-for="{ tool, name, description, hint } in visibleTools" :key="tool.id"
        class="relative bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg shadow-sm transition-colors duration-100 hover:border-blue-300 dark:hover:border-blue-600"
      >
        <button type="button" @click="openTool(tool)" :aria-label="name" :aria-describedby="tool.id + '-description'"
          class="flex h-full w-full rounded-lg text-start gap-4" :class="list ? 'items-center py-3 ps-4 pe-14' : 'flex-col items-start p-3 sm:p-5'">
          <span :class="tool.iconClass" class="flex items-center justify-center size-11 rounded-lg shrink-0">
            <ToolIcon :tool="tool" :size="24" />
          </span>
          <span class="min-w-0 wrap-anywhere">
            <span class="block text-sm sm:text-base font-semibold leading-snug tracking-[-0.015em]">{{ name }}</span>
            <span :id="tool.id + '-description'" class="block mt-1.5 text-[13px] sm:text-sm text-gray-600 dark:text-gray-400">
              {{ description }}
              <span v-if="hint" class="block mt-2 text-xs text-amber-800 dark:text-amber-300">{{ hint }}</span>
            </span>
          </span>
        </button>
        <button type="button" @click="toggleFavorite(tool.id)"
          :aria-pressed="favorites.has(tool.id)" :aria-label="t('landing.favorite', { tool: name })"
          :title="t('landing.favorite', { tool: name })"
          class="absolute end-2 size-10 flex items-center justify-center rounded-md text-gray-400 hover:text-gray-700 dark:hover:text-white aria-pressed:text-amber-500"
          :class="list ? 'top-1/2 -translate-y-1/2' : 'top-2'">
          <Star :size="18" :fill="favorites.has(tool.id) ? 'currentColor' : 'none'" />
        </button>
      </li>
    </ul>
    <div v-else role="status" class="flex flex-col items-center text-center py-12 text-gray-600 dark:text-gray-300 gap-3">
      <template v-if="onlyFavorites && !favorites.size">
        <Star :size="28" />
        {{ t('landing.emptyFavorites') }}
        <button type="button" class="text-blue-700 dark:text-blue-300" @click="onlyFavorites = false">{{ t('landing.allTools') }}</button>
      </template>
      <template v-else>
        <Search :size="28" />
        {{ t('common.noResults') }}
        <button type="button" class="text-blue-700 dark:text-blue-300" @click="clearSearch">{{ t('chatSelector.reset') }}</button>
      </template>
    </div>
  </div>
</template>

<style>
.flight {
  position: absolute;
  inset-inline-end: 0;
  bottom: 0;
  width: 51%;
}
[dir=rtl] .flight { transform: scaleX(-1); }
.dark .flight { filter: brightness(.82) saturate(1.1); }
@media (width < 64rem) {
  .flight { width: 44%; }
}
@media (width < 40rem) {
  .flight { width: 56%; }
}
.catalog-tab {
  display: flex;
  align-items: center;
  gap: .5rem;
  min-height: 2.75rem;
  font-weight: 600;
  color: var(--color-gray-500);
  border-block-end: 2px solid transparent;
}
.catalog-tab[aria-pressed=true] {
  color: var(--color-blue-600);
  border-color: currentColor;
}
.catalog-tab[aria-pressed=true] span { background-color: var(--color-blue-100); }
.view-button {
  display: grid;
  place-items: center;
  width: 2.25rem;
  border-radius: .25rem;
  color: var(--color-gray-500);
}
.view-button[aria-pressed=true] {
  background: var(--color-blue-50);
  color: var(--color-blue-600);
}
.dark :is(.catalog-tab, .view-button) { color: var(--color-gray-400); }
.dark :is(.catalog-tab, .view-button)[aria-pressed=true] { color: var(--color-blue-300); }
.dark :is(.catalog-tab[aria-pressed=true] span, .view-button[aria-pressed=true]) { background-color: var(--color-blue-950); }
</style>
