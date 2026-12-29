import { test, expect } from '@playwright/test'

test.describe('Landing Page', () => {
  test('should show app title', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Your Telegram toolkit' })).toBeVisible()
  })

  test('should show module cards', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Account Info')).toBeVisible()
    await expect(page.getByText('Export Deleted Messages')).toBeVisible()
  })

  test('should show privacy features section', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Runs in your browser')).toBeVisible()
    await expect(page.getByText('No tracking', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Open source' })).toHaveAttribute(
      'href', 'https://github.com/uburuntu/Telegram-Toolset',
    )
    await page.getByRole('link', { name: 'Local data' }).click()
    await expect(page).toHaveURL(/\/local-data$/)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('should open login modal when clicking module without account', async ({ page }) => {
    await page.goto('/')

    // Click on a module card (buttons, not links)
    await page.getByText('Account Info').click()

    // Login modal should appear
    await expect(page.getByText('Add Account')).toBeVisible()
    await expect(page.getByTestId('tab-user')).toBeVisible()
    await expect(page.getByTestId('tab-bot')).toBeVisible()
  })

  test('should close login modal with close button', async ({ page }) => {
    await page.goto('/')
    await page.getByText('Account Info').click()

    // Find and click close button
    await page.getByRole('button', { name: 'Close' }).click()

    // Modal should close
    await expect(page.getByText('Add Account')).not.toBeVisible()
  })
})

test('supports keyboard search, favorites and local appearance preferences', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const search = page.getByRole('searchbox', { name: 'Search tools' })
  await expect(search).toBeVisible()
  await page.keyboard.press('/')
  await expect(search).toBeFocused()
  await search.fill('backups')
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await page.getByRole('button', { name: 'Favorite Backups' }).click()
  await page.getByRole('button', { name: 'List view' }).click()
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Favorites' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await expect(search).toHaveValue('')
  await page.getByRole('button', { name: 'Backups', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByTestId('tab-bot')).toHaveCount(0)
})

test('consumes direct tool sign-in requests once', async ({ page }) => {
  await page.goto('/backups')
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByTestId('tab-bot')).toHaveCount(0)
  await expect(page).toHaveURL(/\/$/)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Backups', exact: true })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
