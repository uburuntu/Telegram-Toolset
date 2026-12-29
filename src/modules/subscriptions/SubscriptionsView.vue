<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ChatSelector from '@/components/telegram/ChatSelector.vue'
import type { ChatSelectorConfig } from '@/components/telegram/chat-selector'
import { createJobContext } from '@/services/jobs/job-context'
import { cancelJob, runJob } from '@/services/jobs/job-runner'
import { unsubscribe } from '@/services/subscriptions/unsubscribe'
import { telegramGateway } from '@/services/telegram/gateway'
import { sessionCoordinator } from '@/services/telegram/session-coordinator-instance'
import { useAccountsStore, useJobsStore } from '@/stores'
import {
  type ChannelSubscription,
  type ChatInfo,
  type MultiPeerResult,
  summarizeMultiPeerResult,
} from '@/types'

const selector: ChatSelectorConfig = {
  mode: 'multiple',
  allowedTypes: ['channel'],
  filters: { categories: false, sendableOnly: false },
  sortOptions: ['recent', 'name', 'members'],
}

const { t } = useI18n()
const accounts = useAccountsStore()
const jobs = useJobsStore()
const step = ref<'select' | 'review' | 'running' | 'results'>('select')
const heading = ref<HTMLElement>()
const loading = ref(false)
const error = ref('')
const channels = shallowRef<ChannelSubscription[]>([])
const selected = ref(new Set<string>())
const reviewed = shallowRef<ChannelSubscription[]>([])
const confirmed = ref(false)
const cancelling = ref(false)
const result = shallowRef<MultiPeerResult>()
const summary = computed(() => result.value && summarizeMultiPeerResult(result.value))
const activeJob = computed(() =>
  jobs.activeJobs.find(
    (job) => job.kind === 'unsubscribe' && job.accountId === accounts.activeAccountId,
  ),
)

function captureOwner() {
  const account = accounts.activeAccount
  const snapshot = sessionCoordinator.getSnapshot()
  const userId = telegramGateway.auth.user?.id.toString()
  if (
    account?.type !== 'user' ||
    snapshot.status !== 'active' ||
    snapshot.accountId !== account.id ||
    accounts.activeAccountNeedsLogin ||
    !userId ||
    (account.principal &&
      (account.principal.kind !== 'user' || account.principal.telegramUserId !== userId))
  )
    return null
  return {
    accountId: account.id,
    principal: { kind: 'user' as const, telegramUserId: userId },
    accountEpoch: accounts.getAccountEpoch(account.id),
    sessionGeneration: snapshot.generation,
  }
}

type Owner = NonNullable<ReturnType<typeof captureOwner>>
let owner: Owner | null = null
let request: AbortController | undefined
let mounted = true

function isCurrent(expected: Owner): boolean {
  const actual = captureOwner()
  return (
    actual?.accountId === expected.accountId &&
    actual.accountEpoch === expected.accountEpoch &&
    actual.sessionGeneration === expected.sessionGeneration &&
    actual.principal.telegramUserId === expected.principal.telegramUserId
  )
}

function clearSelection() {
  owner = null
  channels.value = []
  selected.value.clear()
  reviewed.value = []
  confirmed.value = false
  cancelling.value = false
  result.value = undefined
  step.value = 'select'
  error.value = ''
}

function staleReview() {
  clearSelection()
  error.value = t('subscriptions.sessionChanged')
}

async function load() {
  request?.abort()
  loading.value = false
  clearSelection()
  if (accounts.activeAccount?.type !== 'user' || activeJob.value) return
  const controller = new AbortController()
  request = controller
  loading.value = true
  try {
    await telegramGateway.auth.waitForActiveAccountInit()
    if (controller.signal.aborted) return
    const initial = captureOwner()
    if (!initial) return staleReview()
    const list = await telegramGateway.subscriptions.getSubscribedChannels(controller.signal)
    if (controller.signal.aborted) return
    if (!isCurrent(initial)) return staleReview()
    owner = initial
    channels.value = list
  } catch {
    if (!controller.signal.aborted) error.value = t('subscriptions.loadError')
  } finally {
    if (request === controller) loading.value = false
  }
}

watch(
  () => accounts.activeAccountId,
  (_, previous) => {
    const running = jobs.activeJobs.find(
      (job) => job.kind === 'unsubscribe' && job.accountId === previous,
    )
    if (running) cancelJob(running.operationId)
    void load()
  },
  { immediate: true },
)

// Returning to the route during a job must not enable a second review of the same channels.
watch(activeJob, (current, previous) => {
  if (
    !current &&
    previous?.accountId === accounts.activeAccountId &&
    step.value === 'select' &&
    !loading.value
  )
    void load()
})

watch(step, async () => {
  await nextTick()
  heading.value?.focus()
})

onUnmounted(() => {
  mounted = false
  request?.abort()
})

function setSelected(chats: ChatInfo[], value: boolean) {
  for (const chat of chats) {
    if (value) selected.value.add(chat.id.toString())
    else selected.value.delete(chat.id.toString())
  }
}

function review() {
  if (!owner || !isCurrent(owner)) return staleReview()
  reviewed.value = channels.value.filter((channel) => selected.value.has(channel.id.toString()))
  if (!reviewed.value.length) return
  confirmed.value = false
  step.value = 'review'
}

async function leave() {
  if (step.value !== 'review' || !confirmed.value || activeJob.value) return
  const expected = owner
  if (!expected || !isCurrent(expected)) return staleReview()
  const targets = reviewed.value
  const first = targets[0]
  if (!first) return

  const { context, controller } = createJobContext(expected)
  const title =
    targets.length === 1
      ? t('subscriptions.job', { channel: first.title })
      : t('subscriptions.jobMultiple', { channel: first.title, count: targets.length - 1 })
  step.value = 'running'
  confirmed.value = false
  let completed: MultiPeerResult | undefined
  try {
    await runJob({
      kind: 'unsubscribe',
      title,
      context,
      controller,
      execute: async ({ signal, onProgress }) => {
        completed = await unsubscribe(
          telegramGateway.subscriptions,
          targets,
          () => !signal.aborted && isCurrent(expected),
          onProgress,
        )
        const { succeeded, total } = summarizeMultiPeerResult(completed)
        if (succeeded < total) {
          throw new Error(t('subscriptions.summary', { count: succeeded, total }))
        }
      },
    })
  } catch {
    // The shell records a failed or cancelled job. Keep confirmed results for this owner.
  }
  if (!mounted || owner !== expected) return
  if (!isCurrent(expected) || !completed) return staleReview()
  result.value = completed
  step.value = 'results'
}

function cancel() {
  if (!activeJob.value) return
  cancelling.value = true
  cancelJob(activeJob.value.operationId)
}
</script>

<template>
  <div class="max-w-3xl mx-auto py-8 px-4 text-gray-900 dark:text-white">
    <header class="mb-6">
      <h1 ref="heading" tabindex="-1" class="text-2xl font-bold mb-2">
        {{ t('modules.subscriptions.name') }}
      </h1>
      <p v-if="step === 'select' && !activeJob" class="text-sm text-gray-600 dark:text-gray-400">
        {{ t('subscriptions.description') }}
      </p>
    </header>

    <section v-if="activeJob || step === 'running'" class="space-y-4">
      <p role="status" class="text-sm">
        {{ cancelling ? t('subscriptions.cancelling') : activeJob?.progress
          ? t('subscriptions.progress', activeJob.progress) : t('common.loading') }}
      </p>
      <button type="button" :disabled="cancelling" class="px-4 py-2 rounded-md text-sm font-medium bg-gray-200 dark:bg-gray-800 disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-blue-500" @click="cancel">
        {{ t('common.cancel') }}
      </button>
    </section>

    <section v-else-if="step === 'select'" class="space-y-4">
      <ChatSelector
        input-id="subscription-search"
        :chats="channels"
        :selected-ids="selected"
        :is-loading="loading"
        :error="error"
        :config="selector"
        :labels="{ title: t('subscriptions.search'), emptyTitle: t('subscriptions.empty') }"
        @toggle="setSelected([$event], !selected.has($event.id.toString()))"
        @set-visible="setSelected"
        @retry="load"
      />
      <div v-if="!error && !loading" class="flex flex-wrap items-center justify-between gap-3">
        <button type="button" class="py-2 text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline focus-visible:ring-2 focus-visible:ring-blue-500" @click="load">
          {{ t('subscriptions.refresh') }}
        </button>
        <button type="button" :disabled="!selected.size" class="px-4 py-2 rounded-md text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-blue-500" @click="review">
          {{ t('subscriptions.review', { count: selected.size }) }}
        </button>
      </div>
    </section>

    <section v-else class="space-y-4">
      <h2 class="text-lg font-semibold">
        {{ step === 'review' ? t('subscriptions.reviewTitle') : t('subscriptions.results') }}
      </h2>
      <p v-if="step === 'review'" class="text-sm break-words">
        {{ t('subscriptions.reviewAccount', { account: accounts.activeAccount?.label }) }}
      </p>
      <p v-else-if="summary" role="status" class="text-sm">
        {{ t('subscriptions.summary', { count: summary.succeeded, total: summary.total }) }}
      </p>

      <ul class="divide-y divide-gray-200 dark:divide-gray-800 border-y border-gray-200 dark:border-gray-800 max-h-80 overflow-y-auto">
        <li v-for="(channel, index) in reviewed" :key="channel.peerRef.rawId" class="py-3 flex items-center justify-between gap-3 text-sm">
          <div class="min-w-0">
            <bdi class="block font-medium break-words">{{ channel.title }}</bdi>
            <p class="mt-1 text-xs text-gray-600 dark:text-gray-400 break-all">
              <bdi v-if="channel.username">@{{ channel.username }}</bdi>
              <span v-else>{{ t('subscriptions.private') }}</span>
              · <bdi>{{ channel.peerRef.rawId }}</bdi>
              <span v-if="channel.isAdmin"> · {{ t('common.admin') }}</span>
            </p>
          </div>
          <span v-if="result" class="max-w-1/2 text-sm font-medium" :class="result.outcomes[index]?.status === 'delivered' ? 'text-green-700 dark:text-green-400' : 'text-amber-800 dark:text-amber-300'">
            {{ t('subscriptions.outcome.' + result.outcomes[index]?.status) }}
          </span>
        </li>
      </ul>

      <template v-if="step === 'review'">
        <p class="p-3 rounded-md text-sm bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {{ t('subscriptions.warning') }}
        </p>
        <label class="flex items-start gap-2 text-sm">
          <input v-model="confirmed" type="checkbox" class="mt-1 rounded focus:ring-blue-500" />
          {{ t('subscriptions.acknowledge') }}
        </label>
        <div class="flex flex-wrap gap-3 justify-between">
          <button type="button" class="px-4 py-2 text-sm font-medium bg-gray-200 dark:bg-gray-800 rounded-md focus-visible:ring-2 focus-visible:ring-blue-500" @click="step = 'select'">
            {{ t('common.back') }}
          </button>
          <button type="button" :disabled="!confirmed" class="px-4 py-2 rounded-md text-sm font-medium bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-red-500" @click="leave">
            {{ t('subscriptions.unsubscribe', { count: reviewed.length }) }}
          </button>
        </div>
      </template>
      <template v-else>
        <p v-if="summary?.uncertain" role="alert" class="text-sm text-amber-800 dark:text-amber-300">
          {{ t('subscriptions.uncertain') }}
        </p>
        <button type="button" class="px-4 py-2 rounded-md text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white focus-visible:ring-2 focus-visible:ring-blue-500" @click="load">
          {{ t('subscriptions.refresh') }}
        </button>
      </template>
    </section>
  </div>
</template>
