import { test, expect } from '@playwright/test'

test.describe('Responsive Layout', () => {
  test.describe('Desktop viewport', () => {
    test.use({ viewport: { width: 1280, height: 720 } })

    test('should show full header on desktop', async ({ page }) => {
      await page.goto('/')

      // Header should be visible with full title
      await expect(page.getByRole('heading', { name: 'Your Telegram toolkit' })).toBeVisible()
    })

    test('should show module cards in grid', async ({ page }) => {
      await page.goto('/')

      // Check the real SVG requests too. A missing CSS mask can leave an empty tile.
      const cards = page.getByRole('listitem')
      await expect(cards.first()).toBeVisible()
      const icons = cards.locator('.tool-icon[aria-hidden=true]')
      await expect(icons).toHaveCount(await cards.count())
      await icons.evaluateAll(async (elements) => {
        await Promise.all(elements.map(async (element) => {
          const mask = getComputedStyle(element).maskImage
          const url = mask.match(/^url\(["']?(.+?)["']?\)$/)?.[1]
          if (!url) throw new Error('Missing tool mask')
          const image = new Image()
          image.src = url
          await image.decode()
        }))
      })
      await expect(page.getByText('Account Info')).toBeVisible()
      await expect(page.getByText('Export Deleted Messages')).toBeVisible()
    })
  })

  test.describe('Mobile viewport', () => {
    test.use({ viewport: { width: 375, height: 667 } })

    test('should show landing page on mobile', async ({ page }) => {
      await page.goto('/')

      await expect(page.getByRole('heading', { name: 'Your Telegram toolkit' })).toBeVisible()
    })

    test('should have proper layout on mobile', async ({ page }) => {
      await page.goto('/')

      // Wait for content to load
      await expect(page.getByRole('heading', { name: 'Your Telegram toolkit' })).toBeVisible()

      // Main content should fit within viewport
      const overflow = await page.evaluate(() => {
        const root = document.documentElement
        return root.scrollWidth - root.clientWidth
      })
      expect(overflow).toBeLessThanOrEqual(0)
      await expect(page.getByRole('listitem').first()).toBeVisible()
    })

    test('should open login modal on mobile', async ({ page }) => {
      await page.goto('/')

      await page.getByText('Account Info').click()

      await expect(page.getByText('Add Account')).toBeVisible()
    })
  })

  test.describe('Tablet viewport', () => {
    test.use({ viewport: { width: 768, height: 1024 } })

    test('should handle tablet size gracefully', async ({ page }) => {
      await page.goto('/')

      await expect(page.getByRole('heading', { name: 'Your Telegram toolkit' })).toBeVisible()
      await expect(page.getByText('Account Info')).toBeVisible()
    })
  })
})
