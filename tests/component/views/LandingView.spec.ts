import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { modules, repositoryUrl } from '@/modules'
import { useAccountsStore, useUiStore } from '@/stores'
import type { SavedAccount } from '@/types'
import LandingView from '@/views/LandingView.vue'

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: pushMock }),
}))

function createUserAccount(overrides: Partial<SavedAccount> = {}): SavedAccount {
  return {
    id: 'user-1',
    type: 'user',
    label: 'Alice',
    firstName: 'Alice',
    phone: '+1234567890',
    sessionString: 'session',
    createdAt: new Date('2024-03-10T12:00:00Z'),
    lastUsedAt: new Date('2024-03-10T12:00:00Z'),
    ...overrides,
  }
}

function createBotAccount(overrides: Partial<SavedAccount> = {}): SavedAccount {
  return {
    id: 'bot-1',
    type: 'bot',
    label: 'MyBot',
    botToken: '123:abc',
    sessionString: '',
    createdAt: new Date('2024-03-10T12:00:00Z'),
    lastUsedAt: new Date('2024-03-10T12:00:00Z'),
    ...overrides,
  }
}

function mountView() {
  return mount(LandingView, {
    global: {
      plugins: [i18n],
    },
  })
}

function moduleButton(wrapper: ReturnType<typeof mountView>, moduleId: string) {
  const name = i18n.global.t(`modules.${moduleId}.name`)
  return wrapper.findAll('button').find((button) => button.text().includes(name))
}

enableAutoUnmount(afterEach)

describe('LandingView', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    setActivePinia(createPinia())
  })

  it('lists all registered tools, including backups, and links to source', () => {
    const wrapper = mountView()

    expect(wrapper.findAll('li')).toHaveLength(modules.length)
    for (const tool of modules) expect(moduleButton(wrapper, tool.messages)).toBeDefined()
    expect(wrapper.get('a[href]').attributes('href')).toBe(repositoryUrl)
  })

  it('searches names and descriptions across words, and restores results on Escape', async () => {
    const wrapper = mountView()
    const input = wrapper.get('input[type=search]')
    await input.setValue('  ADMIN  DELETED')
    expect(wrapper.findAll('li')).toHaveLength(1)
    expect(moduleButton(wrapper, 'exportDeleted')).toBeDefined()
    await input.setValue('nonexistent')
    expect(wrapper.get('[role=status]').text()).toContain('No results found')
    await input.trigger('keydown', { key: 'Escape' })
    expect(wrapper.findAll('li')).toHaveLength(modules.length)
    expect(useUiStore().hasOpenModal).toBe(false)
  })

  it('keeps favorites and density locally, without saving search terms or opening tools', async () => {
    const wrapper = mountView()
    const star = wrapper.get('button[aria-label="Favorite Backups"]')
    await star.trigger('click')
    expect(star.attributes('aria-pressed')).toBe('true')
    await wrapper.get('button[aria-label="List view"]').trigger('click')
    await wrapper.get('input[type=search]').setValue('private words')
    expect(localStorage.getItem('toolset_catalog')).not.toContain('private words')
    const restored = mountView()
    expect(restored.get('button[aria-label="List view"]').attributes('aria-pressed')).toBe('true')
    await restored.findAll('button').find(b => b.text().includes('Favorites'))!.trigger('click')
    expect(restored.findAll('li')).toHaveLength(1)
    await restored.get('button[aria-label="Favorite Backups"]').trigger('click')
    expect(restored.get('[role=status]').text()).toContain(i18n.global.t('landing.emptyFavorites'))
    expect(useUiStore().hasOpenModal).toBe(false)
    expect(pushMock).not.toHaveBeenCalled()
  })

  it('ignores corrupt preferences and retired tools', () => {
    localStorage.setItem('toolset_catalog', '{')
    expect(mountView().findAll('li')).toHaveLength(modules.length)
    localStorage.setItem('toolset_catalog', JSON.stringify({ favorites: ['retired'] }))
    expect(mountView().findAll('li button[aria-pressed=true]')).toHaveLength(0)
  })

  it('avoids suggesting a bot for Account Info when no saved account is selected', () => {
    const accounts = useAccountsStore()
    accounts.accounts = [createUserAccount()]
    const wrapper = mountView()
    expect(moduleButton(wrapper, 'accountInfo')?.text()).not.toContain('bot token')
  })

  it('navigates directly when the active account is already compatible', async () => {
    const accounts = useAccountsStore()
    accounts.accounts = [createUserAccount()]
    accounts.activeAccountId = 'user-1'

    const wrapper = mountView()
    await moduleButton(wrapper, 'exportDeleted')!.trigger('click')

    expect(pushMock).toHaveBeenCalledWith('/export')
  })

  it('leaves the switch to the tested route guard when a compatible account exists', async () => {
    const accounts = useAccountsStore()
    accounts.accounts = [createBotAccount(), createUserAccount()]
    accounts.activeAccountId = 'bot-1'
    const setActiveSpy = vi.spyOn(accounts, 'setActiveAccount')

    const wrapper = mountView()
    await moduleButton(wrapper, 'resend')!.trigger('click')

    expect(setActiveSpy).not.toHaveBeenCalled()
    expect(useUiStore().hasOpenModal).toBe(false)
    expect(pushMock).toHaveBeenCalledWith('/resend')
  })

  it('opens the login modal when no compatible account exists', async () => {
    const accounts = useAccountsStore()
    accounts.accounts = [createBotAccount()]
    accounts.activeAccountId = 'bot-1'
    const ui = useUiStore()
    const openModalSpy = vi.spyOn(ui, 'openModal')

    const wrapper = mountView()
    await moduleButton(wrapper, 'resend')!.trigger('click')

    expect(openModalSpy).toHaveBeenCalledWith('LoginModal', {
      requiredType: 'user',
      targetRoute: '/resend',
    })
    expect(pushMock).not.toHaveBeenCalled()
  })
})
