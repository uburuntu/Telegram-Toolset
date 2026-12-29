import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'
import SubscriptionsView from '@/modules/subscriptions/SubscriptionsView.vue'
import { useAccountsStore, useJobsStore } from '@/stores'

const mocks = vi.hoisted(() => ({
  getSubscribedChannels: vi.fn(),
  unsubscribeChannel: vi.fn(),
  getSnapshot: vi.fn(),
  user: { id: 100n },
}))

vi.mock('@/services/telegram/gateway', () => ({
  telegramGateway: {
    auth: { user: mocks.user, waitForActiveAccountInit: async () => {} },
    subscriptions: mocks,
  },
}))
vi.mock('@/services/telegram/session-coordinator-instance', () => ({
  sessionCoordinator: { getSnapshot: mocks.getSnapshot },
}))

const channels = ['Public news', 'Private updates', 'Weekly'].map((title, i) => ({
  id: BigInt(i + 1),
  type: 'channel',
  title,
  username: i === 0 ? 'public_news' : undefined,
  peerRef: { kind: 'channel', rawId: String(i + 1), accessHash: '42' },
  isAdmin: false,
  canExport: false,
  canSend: false,
}))

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  vi.resetAllMocks()
  mocks.user.id = 100n
  mocks.getSnapshot.mockReturnValue({ status: 'active', accountId: 'a', generation: 2 })
  mocks.getSubscribedChannels.mockResolvedValue(channels)
  mocks.unsubscribeChannel.mockResolvedValue('delivered')
  const store = useAccountsStore()
  store.accounts = ['a', 'b'].map((id) => ({
    id,
    type: 'user',
    label: id === 'a' ? 'Reader' : 'Other',
    principal: { kind: 'user', telegramUserId: id === 'a' ? '100' : '200' },
    sessionString: 'mock',
    createdAt: new Date(),
    lastUsedAt: new Date(),
  }))
  store.activeAccountId = 'a'
})

async function mountView() {
  const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
  const wrapper = mount(SubscriptionsView, { global: { plugins: [i18n] } })
  await flushPromises()
  return wrapper
}

type View = Awaited<ReturnType<typeof mountView>>

function button(wrapper: View, text: string) {
  return wrapper.findAll('button').find((button) => button.text() === text)!
}

async function review(wrapper: View, single = false) {
  const label = single ? 'Private updates' : 'Select visible'
  const selection = wrapper.findAll('label').find((item) => item.text().includes(label))!
  await selection.get('input').setValue(true)
  await button(wrapper, single ? 'Review selection (1)' : 'Review selection (3)').trigger('click')
  await wrapper.get('input[type="checkbox"]').setValue(true)
}

describe('Channel subscriptions', () => {
  it('reviews a single private channel and requires explicit acknowledgement', async () => {
    const wrapper = await mountView()
    await review(wrapper, true)
    expect(wrapper.text()).toContain('Private updates')
    expect(wrapper.text()).toContain('Reader')
    expect(wrapper.text()).not.toContain('Public news')
    expect(wrapper.text()).toContain('need a new invitation')
    expect(mocks.unsubscribeChannel).not.toHaveBeenCalled()
    await button(wrapper, 'Unsubscribe (1)').trigger('click')
    await flushPromises()
    expect(mocks.unsubscribeChannel).toHaveBeenCalledExactlyOnceWith(channels[1], expect.any(Function))
    expect(wrapper.text()).toContain('Unsubscribed from 1 of 1 channels.')
    expect(useJobsStore().recentJobs[0]?.status).toBe('succeeded')
  })

  it.each(['session', 'identity', 'epoch'])('blocks a stale review after %s changes', async (change) => {
    const wrapper = await mountView()
    await review(wrapper)
    if (change === 'session') mocks.getSnapshot.mockReturnValue({ status: 'active', accountId: 'a', generation: 3 })
    if (change === 'identity') mocks.user.id = 200n
    if (change === 'epoch') vi.spyOn(useAccountsStore(), 'getAccountEpoch').mockReturnValue(2)
    await button(wrapper, 'Unsubscribe (3)').trigger('click')
    expect(mocks.unsubscribeChannel).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain(en.subscriptions.sessionChanged)
    expect(wrapper.text()).not.toContain('Private updates')
  })

  it('records a lost reply and never replays or continues the batch', async () => {
    mocks.unsubscribeChannel.mockResolvedValueOnce('delivered').mockRejectedValueOnce(new Error('lost'))
    const wrapper = await mountView()
    await review(wrapper)
    await button(wrapper, 'Unsubscribe (3)').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Unsubscribed from 1 of 3 channels.')
    expect(wrapper.text()).toContain(en.subscriptions.uncertain)
    expect(wrapper.text()).toContain('Skipped')
    expect(mocks.unsubscribeChannel).toHaveBeenCalledTimes(2)
    expect(useJobsStore().recentJobs[0]?.status).toBe('failed')
  })

  it('keeps confirmed progress on cancellation and skips remaining channels', async () => {
    const { promise, resolve } = Promise.withResolvers<string>()
    mocks.unsubscribeChannel.mockReturnValueOnce(promise)
    const wrapper = await mountView()
    await review(wrapper)
    await button(wrapper, 'Unsubscribe (3)').trigger('click')
    await button(wrapper, 'Cancel').trigger('click')
    expect(wrapper.text()).toContain(en.subscriptions.cancelling)
    resolve('delivered')
    await flushPromises()
    expect(wrapper.text()).toContain('Unsubscribed from 1 of 3 channels.')
    expect(mocks.unsubscribeChannel).toHaveBeenCalledOnce()
    expect(useJobsStore().recentJobs[0]?.status).toBe('cancelled')
  })

  it('discards a late list after an account switch', async () => {
    const { promise, resolve } = Promise.withResolvers<typeof channels>()
    mocks.getSubscribedChannels.mockReturnValueOnce(promise).mockResolvedValueOnce([])
    const wrapper = await mountView()
    mocks.user.id = 200n
    mocks.getSnapshot.mockReturnValue({ status: 'active', accountId: 'b', generation: 3 })
    useAccountsStore().activeAccountId = 'b'
    await flushPromises()
    resolve(channels)
    await flushPromises()
    expect(wrapper.text()).toContain(en.subscriptions.empty)
    expect(wrapper.text()).not.toContain('Private updates')
    expect(mocks.getSubscribedChannels.mock.calls[0][0].aborted).toBe(true)
  })

  it('supports retry after a read failure without rendering raw Telegram errors', async () => {
    mocks.getSubscribedChannels.mockRejectedValueOnce(new Error('sensitive'))
    const wrapper = await mountView()
    expect(wrapper.text()).toContain(en.subscriptions.loadError)
    expect(wrapper.text()).not.toContain('sensitive')
    await button(wrapper, 'Try Again').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Private updates')
  })
})
