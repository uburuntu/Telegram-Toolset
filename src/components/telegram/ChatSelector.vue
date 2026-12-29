<script setup lang="ts">
import { ArrowDownUp, Check, ChevronRight, Search } from '@lucide/vue'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ChatInfo } from '@/types'
import { formatDateWithLocale, formatNumberWithLocale } from '@/utils/locale-format'
import ChatIcon from './ChatIcon.vue'
import {
  CHAT_CATEGORIES,
  CHAT_SORTS,
  type ChatCategory,
  type ChatSelectorConfig,
  type ChatSelectorLabels,
  type ChatSort,
  countChatsByCategory,
  DEFAULT_CHAT_SELECTOR_DISPLAY,
  DEFAULT_CHAT_SELECTOR_FILTERS,
  filterAndSortChats,
  getChatCategory,
  getEligibleChats,
  isPublicChat,
} from './chat-selector'

const props = withDefaults(
  defineProps<{
    chats: ChatInfo[]
    selectedIds?: ReadonlySet<string> | readonly string[]
    isLoading?: boolean
    error?: string
    config?: ChatSelectorConfig
    labels?: ChatSelectorLabels
    inputId?: string
  }>(),
  {
    selectedIds: () => [],
    isLoading: false,
    error: '',
    config: () => ({}),
    labels: () => ({}),
    inputId: 'chat-selector-search',
  },
)

const emit = defineEmits<{
  select: [chat: ChatInfo]
  toggle: [chat: ChatInfo]
  'set-visible': [chats: ChatInfo[], selected: boolean]
  retry: []
}>()

const { locale, t } = useI18n()

const searchInput = ref<HTMLInputElement>()
const results = ref<HTMLElement>()
const searchQuery = ref('')
const activeCategories = ref<ChatCategory[]>([])
const secondaryKeys = ['publicOnly', 'adminOnly', 'sendableOnly', 'selectedOnly'] as const
const secondary = reactive({
  publicOnly: false,
  adminOnly: false,
  sendableOnly: false,
  selectedOnly: false,
})
const sort = ref<ChatSort>('recent')

const mode = computed(() => props.config.mode ?? 'single')
const filterOptions = computed(() => ({
  ...DEFAULT_CHAT_SELECTOR_FILTERS,
  ...props.config.filters,
  selectedOnly: mode.value === 'multiple' && (props.config.filters?.selectedOnly ?? true),
}))
const displayOptions = computed(() => ({
  ...DEFAULT_CHAT_SELECTOR_DISPLAY,
  ...props.config.display,
  selectedCount: mode.value === 'multiple' && (props.config.display?.selectedCount ?? true),
  selectVisible: mode.value === 'multiple' && (props.config.display?.selectVisible ?? true),
}))
const constraints = computed(() => ({
  allowedTypes: props.config.allowedTypes,
  requiredCapabilities: props.config.requiredCapabilities,
}))
const selectedIdSet = computed<ReadonlySet<string>>(() =>
  props.selectedIds instanceof Set ? props.selectedIds : new Set(props.selectedIds),
)
const availableCategories = computed(() => {
  const allowedTypes = props.config.allowedTypes
  if (!allowedTypes) return [...CHAT_CATEGORIES]
  return CHAT_CATEGORIES.filter((category) =>
    allowedTypes.some((type) => getChatCategory({ type }) === category),
  )
})
const defaultCategories = computed(() =>
  (props.config.defaultCategories ?? availableCategories.value).filter((category) =>
    availableCategories.value.includes(category),
  ),
)
const sortOptions = computed(() => props.config.sortOptions ?? CHAT_SORTS)
const defaultSort = computed(() => {
  const requested = props.config.defaultSort ?? 'recent'
  return sortOptions.value.includes(requested) ? requested : (sortOptions.value[0] ?? 'recent')
})
const categoryConfigurationKey = computed(
  () => `${availableCategories.value.join(',')}|${defaultCategories.value.join(',')}`,
)

watch(
  categoryConfigurationKey,
  () => {
    activeCategories.value = [...defaultCategories.value]
  },
  { immediate: true },
)

watch(
  () => [defaultSort.value, ...sortOptions.value].join(','),
  () => {
    sort.value = defaultSort.value
  },
  { immediate: true },
)

const eligibleChats = computed(() => getEligibleChats(props.chats, constraints.value))
const categoryCounts = computed(() => countChatsByCategory(props.chats, constraints.value))
const filteredChats = computed(() =>
  filterAndSortChats(
    props.chats,
    {
      search: displayOptions.value.search ? searchQuery.value : '',
      categories: filterOptions.value.categories
        ? activeCategories.value
        : availableCategories.value,
      publicOnly: filterOptions.value.publicOnly && secondary.publicOnly,
      adminOnly: filterOptions.value.adminOnly && secondary.adminOnly,
      sendableOnly: filterOptions.value.sendableOnly && secondary.sendableOnly,
      selectedOnly: filterOptions.value.selectedOnly && secondary.selectedOnly,
      selectedIds: selectedIdSet.value,
      sort: sort.value,
      locale: locale.value,
    },
    constraints.value,
  ),
)
const allVisibleSelected = computed(
  () =>
    filteredChats.value.length > 0 &&
    filteredChats.value.every((chat) => selectedIdSet.value.has(chat.id.toString())),
)
const someVisibleSelected = computed(
  () =>
    !allVisibleSelected.value &&
    filteredChats.value.some((chat) => selectedIdSet.value.has(chat.id.toString())),
)
const selectionLimitReached = computed(
  () =>
    props.config.maxSelections !== undefined &&
    selectedIdSet.value.size >= props.config.maxSelections,
)
const categoriesAreDefault = computed(
  () =>
    activeCategories.value.length === defaultCategories.value.length &&
    activeCategories.value.every((category) => defaultCategories.value.includes(category)),
)
const secondaryFilters = computed(() => secondaryKeys.filter((key) => filterOptions.value[key]))
const showSort = computed(() => displayOptions.value.sort && sortOptions.value.length > 1)
const hasUserFilters = computed(
  () =>
    (displayOptions.value.search && searchQuery.value.length > 0) ||
    (filterOptions.value.categories && !categoriesAreDefault.value) ||
    secondaryFilters.value.some((key) => secondary[key]) ||
    (displayOptions.value.sort && sort.value !== defaultSort.value),
)
const showBulkSelect = computed(
  () => displayOptions.value.selectVisible && filteredChats.value.length > 0,
)
const showSummary = computed(
  () =>
    !props.isLoading &&
    !props.error &&
    eligibleChats.value.length > 0 &&
    (showBulkSelect.value ||
      displayOptions.value.resultCount ||
      displayOptions.value.selectedCount ||
      hasUserFilters.value),
)
const listHeightClass = computed(() => {
  switch (displayOptions.value.maxHeight) {
    case 'sm':
      return 'max-h-72'
    case 'md':
      return 'max-h-[28rem]'
    case 'lg':
      return 'max-h-[36rem]'
  }
})
const rowPaddingClass = computed(() => (displayOptions.value.density === 'compact' ? 'p-2' : 'p-3'))

function resetFilters(): void {
  searchQuery.value = ''
  activeCategories.value = [...defaultCategories.value]
  for (const key of secondaryKeys) secondary[key] = false
  sort.value = defaultSort.value
  searchInput.value?.focus()
}

function selectVisible(selected: boolean): void {
  if (!selected || props.config.maxSelections === undefined) {
    emit('set-visible', filteredChats.value, selected)
    return
  }

  const remaining = Math.max(0, props.config.maxSelections - selectedIdSet.value.size)
  const chats = filteredChats.value
    .filter((chat) => !selectedIdSet.value.has(chat.id.toString()))
    .slice(0, remaining)
  emit('set-visible', chats, true)
}

function isRowDisabled(chat: ChatInfo): boolean {
  return selectionLimitReached.value && !selectedIdSet.value.has(chat.id.toString())
}

// Keep native Tab and Space behavior for the rows. Arrows are a shortcut from search.
function moveFocus(event: KeyboardEvent, step: 1 | -1): void {
  if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const rows = results.value?.querySelectorAll<HTMLElement>('button:enabled, input:enabled')
  if (!rows?.length) return

  const index = Array.from(rows).indexOf(event.target as HTMLElement) + step
  const next = index < 0 ? searchInput.value : rows[index]
  if (next) {
    event.preventDefault()
    next.focus()
  }
}

function categoryLabel(category: ChatCategory): string {
  return t(`chatSelector.categories.${category}`)
}

function typeLabel(type: ChatInfo['type']): string {
  return t(`chatSelector.types.${type}`)
}

function sortLabel(option: ChatSort): string {
  return t(`chatSelector.sorts.${option}`)
}

function formatDate(date?: Date): string {
  return date ? formatDateWithLocale(date, { year: 'numeric', month: 'short', day: 'numeric' }) : ''
}
</script>

<template>
  <section
    class="rounded-lg border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900"
    :aria-label="labels.title || t('chatSelector.title')"
  >
    <div
      v-if="labels.title || displayOptions.search || showSort || filterOptions.categories || secondaryFilters.length"
      class="space-y-2 p-3 sm:space-y-3 sm:p-4"
    >
      <label
        v-if="labels.title"
        :for="inputId"
        class="block text-sm font-semibold text-gray-900 dark:text-white"
      >
        {{ labels.title }}
      </label>
      <div v-if="displayOptions.search || showSort" class="flex items-center gap-2">
        <div v-if="displayOptions.search" class="relative min-w-0 flex-1">
          <Search
            :size="18"
            class="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400"
          />
          <input
            :id="inputId"
            ref="searchInput"
            v-model="searchQuery"
            type="search"
            :aria-label="labels.title || t('chatSelector.search')"
            :placeholder="labels.searchPlaceholder || t('chatSelector.searchPlaceholder')"
            class="h-10 w-full rounded border border-gray-300 bg-white ps-10 pe-3 text-ellipsis text-gray-900 placeholder:text-sm placeholder:text-gray-500 focus:border-blue-500 sm:text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white dark:placeholder:text-gray-400"
            @keydown.down="moveFocus($event, 1)"
          />
        </div>
        <label
          v-if="showSort"
          :title="sortLabel(sort)"
          class="relative flex items-center gap-2 rounded text-sm text-gray-600 max-sm:focus-within:ring-2 max-sm:focus-within:ring-blue-500 dark:text-gray-400"
        >
          <span class="sr-only sm:not-sr-only">{{ t('chatSelector.sortBy') }}</span>
          <span
            class="flex size-10 items-center justify-center rounded border border-gray-300 sm:hidden dark:border-gray-700"
            :class="{ 'text-blue-700 dark:text-blue-300': sort !== defaultSort }"
          >
            <ArrowDownUp :size="18" />
          </span>
          <select
            v-model="sort"
            class="h-10 rounded border border-gray-300 bg-white px-2 text-gray-900 focus:border-blue-500 max-sm:absolute max-sm:inset-0 max-sm:w-full max-sm:opacity-0 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
          >
            <option v-for="option in sortOptions" :key="option" :value="option">
              {{ sortLabel(option) }}
            </option>
          </select>
        </label>
      </div>

      <fieldset v-if="filterOptions.categories" class="flex min-w-0 flex-wrap gap-2">
        <legend class="sr-only">{{ t('chatSelector.chatTypes') }}</legend>
        <label
          v-for="category in availableCategories"
          :key="category"
          :class="[
            'relative inline-flex items-center gap-1.5 rounded-md border px-2 py-2 text-sm font-medium transition-colors duration-100 focus-within:ring-2 focus-within:ring-blue-500',
            activeCategories.includes(category)
              ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300'
              : 'border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800',
          ]"
        >
          <input
            v-model="activeCategories"
            type="checkbox"
            :value="category"
            class="absolute inset-0 size-full opacity-0"
          />
          <Check :size="16" :class="{ invisible: !activeCategories.includes(category) }" />
          {{ categoryLabel(category) }}
          <span class="text-xs tabular-nums">{{ categoryCounts[category] }}</span>
        </label>
      </fieldset>

      <fieldset
        v-if="secondaryFilters.length"
        class="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs text-gray-700 sm:text-sm dark:text-gray-300"
      >
        <legend class="sr-only">{{ t('chatSelector.moreFilters') }}</legend>
        <label
          v-for="key in secondaryFilters"
          :key="key"
          class="inline-flex items-center gap-2 py-1"
        >
          <input
            v-model="secondary[key]"
            type="checkbox"
            class="size-4 shrink-0 accent-blue-600"
          />
          {{ t(`chatSelector.${key}`) }}
        </label>
      </fieldset>
    </div>

    <div
      v-if="showSummary"
      class="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600 sm:px-4 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-400"
    >
      <label
        v-if="showBulkSelect"
        class="inline-flex items-center gap-2 py-1 text-sm font-medium text-gray-700 dark:text-gray-300"
      >
        <input
          type="checkbox"
          :checked="allVisibleSelected"
          :indeterminate="someVisibleSelected"
          class="size-4 shrink-0 accent-blue-600"
          @change="selectVisible(($event.target as HTMLInputElement).checked)"
        />
        {{ t('chatSelector.selectVisible', { count: filteredChats.length }) }}
      </label>
      <div
        v-if="displayOptions.resultCount || displayOptions.selectedCount"
        class="flex flex-wrap items-center gap-x-3 gap-y-1 py-1 tabular-nums"
        :class="{ 'ms-auto': showBulkSelect }"
        role="status"
        aria-atomic="true"
      >
        <span v-if="displayOptions.resultCount">
          {{ t('chatSelector.resultCount', { shown: filteredChats.length, total: eligibleChats.length }) }}
        </span>
        <span v-if="displayOptions.selectedCount" class="font-semibold text-blue-700 dark:text-blue-300">
          {{ t('chatSelector.selectedCount', { count: selectedIdSet.size }) }}
        </span>
      </div>
      <button
        v-if="hasUserFilters"
        :class="{ 'ms-auto': !showBulkSelect }"
        type="button"
        class="rounded px-2 py-1 text-sm font-medium text-blue-700 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-950"
        @click="resetFilters"
      >
        {{ t('chatSelector.reset') }}
      </button>
    </div>

    <div v-if="isLoading" class="py-12 text-center" role="status">
      <div
        class="motion-safe:animate-spin size-8 border-4 border-blue-600 border-t-transparent rounded-full mx-auto mb-3"
      ></div>
      <p class="text-sm text-gray-600 dark:text-gray-400">
        {{ labels.loading || t('chatSelector.loading') }}
      </p>
    </div>

    <div v-else-if="error" class="p-6 text-center" role="alert">
      <p class="text-sm text-red-700 dark:text-red-300">{{ error }}</p>
      <button
        type="button"
        class="mt-3 px-4 py-2 rounded-md font-medium text-sm bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors duration-100"
        @click="emit('retry')"
      >
        {{ labels.retry || t('common.tryAgain') }}
      </button>
    </div>

    <div v-else-if="filteredChats.length === 0" class="px-4 py-12 text-center" role="status">
      <h3 class="text-sm font-medium text-gray-900 dark:text-white">
        {{
          eligibleChats.length === 0
            ? labels.emptyTitle || t('chatSelector.noChats')
            : labels.noResults || t('chatSelector.noResults')
        }}
      </h3>
      <p
        v-if="eligibleChats.length === 0 && labels.emptyDescription"
        class="mt-1 text-sm text-gray-600 dark:text-gray-400"
      >
        {{ labels.emptyDescription }}
      </p>
    </div>

    <div
      v-else
      ref="results"
      :class="[listHeightClass, 'overflow-y-auto rounded-b-lg border-t border-gray-200 dark:border-gray-800']"
      @keydown.down="moveFocus($event, 1)"
      @keydown.up="moveFocus($event, -1)"
      @keydown.esc="searchInput?.focus()"
    >
      <component
        :is="mode === 'multiple' ? 'label' : 'button'"
        v-for="chat in filteredChats"
        :key="chat.peerId || chat.id.toString()"
        :type="mode === 'single' ? 'button' : undefined"
        :disabled="mode === 'single' ? isRowDisabled(chat) : undefined"
        :aria-pressed="mode === 'single' ? selectedIdSet.has(chat.id.toString()) : undefined"
        :class="[
          rowPaddingClass,
          'flex w-full items-center gap-3 border-b border-gray-100 text-start transition-colors duration-100 last:border-b-0 focus-visible:-outline-offset-2 sm:px-4 dark:border-gray-800',
          selectedIdSet.has(chat.id.toString())
            ? 'bg-blue-50 dark:bg-blue-950/40'
            : 'hover:bg-gray-50 dark:hover:bg-gray-800/60',
          isRowDisabled(chat) ? 'opacity-50' : '',
        ]"
        @click="mode === 'single' && !isRowDisabled(chat) ? emit('select', chat) : undefined"
      >
        <input
          v-if="mode === 'multiple'"
          type="checkbox"
          :checked="selectedIdSet.has(chat.id.toString())"
          :disabled="isRowDisabled(chat)"
          class="size-4 shrink-0 accent-blue-600"
          @change="emit('toggle', chat)"
        />
        <ChatIcon :type="chat.type" :compact="displayOptions.density === 'compact'" />
        <span class="min-w-0 flex-1">
          <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <bdi class="text-sm font-semibold text-gray-900 dark:text-white wrap-anywhere">
              {{ chat.title }}
            </bdi>
            <template v-if="displayOptions.badges">
              <span
                v-if="isPublicChat(chat)"
                class="px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-xs text-gray-600 dark:text-gray-300"
              >
                {{ t('chatSelector.publicBadge') }}
              </span>
              <span
                v-if="chat.isAdmin"
                class="px-1.5 py-0.5 rounded-full bg-green-100 dark:bg-green-950/50 text-xs text-green-700 dark:text-green-300"
              >
                {{ t('common.admin') }}
              </span>
            </template>
          </span>
          <span class="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-gray-600 dark:text-gray-400">
            <span>{{ typeLabel(chat.type) }}</span>
            <span v-if="displayOptions.username && chat.username" class="break-all">
              · <bdi dir="ltr">@{{ chat.username }}</bdi>
            </span>
            <span v-if="displayOptions.lastActivity && chat.lastMessageDate">
              · {{ formatDate(chat.lastMessageDate) }}
            </span>
            <span v-if="displayOptions.participants && chat.participantCount !== undefined">
              ·
              {{
                t('chatSelector.members', {
                  count: formatNumberWithLocale(chat.participantCount),
                })
              }}
            </span>
          </span>
        </span>
        <template v-if="mode === 'single'">
          <Check
            v-if="selectedIdSet.has(chat.id.toString())"
            :size="18"
            class="shrink-0 text-blue-600 dark:text-blue-300"
          />
          <ChevronRight v-else :size="18" class="shrink-0 text-gray-500 rtl:rotate-180 dark:text-gray-400" />
        </template>
      </component>
    </div>
  </section>
</template>
