import { expect, type Page, test } from '@playwright/test'

async function mockSubscriptions(page: Page) {
  await page.addInitScript(() => {
    const account = {
      id: 'account-a',
      type: 'user',
      label: 'Test Reader',
      principal: { kind: 'user', telegramUserId: '100' },
      sessionString: 'mock_session',
      createdAt: new Date().toISOString(),
      lastUsedAt: new Date().toISOString(),
    }
    localStorage.setItem('telegram_accounts', JSON.stringify([account]))
    localStorage.setItem('telegram_active_account', account.id)
    localStorage.setItem('telegram_api_credentials', JSON.stringify({ apiId: 1, apiHash: 'mock' }))

    const channels = [
      { id: 10n, title: 'Weekly science', username: 'science' },
      { id: 20n, title: 'Weekly reading' },
      { id: 30n, title: 'Daily digest', username: 'daily' },
    ].map((item) => ({
      ...item,
      type: 'channel',
      peerRef: { kind: 'channel', rawId: String(item.id), accessHash: '42' },
      isAdmin: false,
      canSend: false,
      canExport: false,
    }))
    const left: string[] = []
    // On a cold deep link, the coordinator and route can mount together.
    // Match the client's synchronous barrier so the route observes activation.
    let ready: Promise<void> | undefined
    let release: (() => void) | undefined
    let generation = 0
    Object.assign(window, {
      __MOCK_TELEGRAM__: true,
      __left: left,
      __mockTelegramService__: {
        isConnected: true,
        user: { id: 100n, firstName: 'Reader' },
        connectionState: 'connected',
        onFloodWait: () => () => {},
        beginActiveAccountTransition: () => {
          ready ??= new Promise<void>((resolve) => { release = resolve })
          return ++generation
        },
        completeActiveAccountTransition: (token: number) => {
          if (generation !== token) return
          release?.()
          ready = undefined
        },
        waitForActiveAccountInit: async () => {
          while (ready) await ready
        },
        useUserAccountSession: async () => true,
        disconnect: async () => {},
        getSubscribedChannels: async () => channels.filter((item) => !left.includes(String(item.id))),
        unsubscribeChannel: async (channel: { id: bigint }, current: () => boolean) => {
          if (!current()) return 'skipped'
          left.push(String(channel.id))
          return 'delivered'
        },
      },
    })
  })
}

function leftChannels(page: Page) {
  return page.evaluate(() => (window as Window & { __left?: string[] }).__left)
}

test('only leaves reviewed channels and refreshes subscriptions', async ({ page }) => {
  await mockSubscriptions(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Channel Subscriptions', exact: true }).click()
  await expect(page.getByText('Daily digest')).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search subscribed channels' }).fill('Weekly')
  await page.getByLabel('Select visible (2)').check()
  await page.getByRole('button', { name: 'Review selection (2)' }).click()
  await expect(page.getByText('You are about to unsubscribe as Test Reader.')).toBeVisible()
  await expect(page.getByText('Private', { exact: true })).toBeVisible()
  await expect(page.getByText(/may lose access to private channels/)).toBeVisible()
  await expect(page.getByText('Daily digest')).toHaveCount(0)
  const leave = page.getByRole('button', { name: 'Unsubscribe (2)' })
  await expect(leave).toBeDisabled()
  expect(await leftChannels(page)).toEqual([])
  await page.getByLabel('I want to leave every channel listed above.').check()
  await leave.click()
  await expect(page.getByText('Unsubscribed from 2 of 2 channels.')).toBeVisible()
  expect(await leftChannels(page)).toEqual(['10', '20'])
  await page.getByRole('button', { name: 'Refresh channels' }).click()
  await expect(page.getByText('Daily digest')).toBeVisible()
  await expect(page.getByText('Weekly reading')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Review selection (0)' })).toBeDisabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('backs out of a single subscription review without leaving', async ({ page }) => {
  await mockSubscriptions(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/subscriptions')
  await page.getByText('Daily digest').click()
  await page.getByRole('button', { name: 'Review selection (1)' }).click()
  await page.getByLabel('I want to leave every channel listed above.').check()
  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByRole('button', { name: 'Review selection (1)' }).click()
  await expect(page.getByRole('button', { name: 'Unsubscribe (1)' })).toBeDisabled()
  expect(await leftChannels(page)).toEqual([])
})
