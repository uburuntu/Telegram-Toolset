import { expect, test } from '@playwright/test'

// Runs against `vite preview` serving the real production build. The goal is to
// catch prod-only failures the dev server hides: a broken base path, minifier
// output that breaks Vue templates, or lazy chunks that fail to load.
test.describe('Production build smoke', () => {
  test('boots and opens a lazy route without asset failures', async ({ page }) => {
    const pageErrors: string[] = []
    const failedAssets: string[] = []

    const isCoreAsset = (resourceType: string) =>
      resourceType === 'script' || resourceType === 'stylesheet' || resourceType === 'document'

    page.on('pageerror', (error) => {
      pageErrors.push(error.message)
    })
    page.on('requestfailed', (request) => {
      if (isCoreAsset(request.resourceType())) {
        failedAssets.push(`${request.url()} (${request.failure()?.errorText ?? 'failed'})`)
      }
    })
    page.on('response', (response) => {
      if (isCoreAsset(response.request().resourceType()) && response.status() >= 400) {
        failedAssets.push(`${response.status()} ${response.url()}`)
      }
    })

    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Your Telegram toolkit' })).toBeVisible()
    await expect(page.getByText('Export Deleted Messages')).toBeVisible()
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      'https://telegram-toolset.rmbk.me/social-preview.png',
    )
    await expect(page.locator('link[rel="icon"][type="image/png"]')).toHaveAttribute(
      'href',
      '/favicon.png',
    )
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
      'href',
      '/apple-touch-icon.png',
    )

    const imageDimensions = (source: string) =>
      page.evaluate(async (url) => {
        const image = new Image()
        image.src = url
        await image.decode()
        return { width: image.naturalWidth, height: image.naturalHeight }
      }, source)

    await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute(
      'href',
      '/favicon.svg',
    )
    await expect(page.getByRole('banner').locator('img')).toHaveAttribute('src', '/logo.svg')
    expect(await imageDimensions('/logo.svg')).toEqual({ width: 128, height: 128 })
    expect(await imageDimensions('/favicon.svg')).toEqual({ width: 32, height: 32 })

    const favicon = await page.request.get('/favicon.png')
    expect(favicon.ok()).toBe(true)
    expect(favicon.headers()['content-type']).toContain('image/png')
    expect(await imageDimensions('/favicon.png')).toEqual({ width: 256, height: 256 })

    const logo = await page.request.get('/logo.png')
    expect(logo.ok()).toBe(true)
    expect(logo.headers()['content-type']).toContain('image/png')
    expect(await imageDimensions('/logo.png')).toEqual({ width: 768, height: 768 })

    const touchIcon = await page.request.get('/apple-touch-icon.png')
    expect(touchIcon.ok()).toBe(true)
    expect(touchIcon.headers()['content-type']).toContain('image/png')
    expect(await imageDimensions('/apple-touch-icon.png')).toEqual({ width: 180, height: 180 })

    const socialPreview = await page.request.get('/social-preview.png')
    expect(socialPreview.ok()).toBe(true)
    expect(socialPreview.headers()['content-type']).toContain('image/png')
    expect((await socialPreview.body()).byteLength).toBeGreaterThan(10_000)

    expect(await imageDimensions('/social-preview.png')).toEqual({ width: 2560, height: 1280 })

    const initialScriptBytes = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter((entry) => entry.name.endsWith('.js'))
        .reduce((total, entry) => total + (entry as PerformanceResourceTiming).decodedBodySize, 0),
    )
    expect(initialScriptBytes).toBeGreaterThan(0)
    expect(initialScriptBytes).toBeLessThan(300_000)

    // Both public routes should work without downloading the Telegram SDK.
    await page.getByRole('link', { name: 'Local data' }).click()
    await expect(page.getByRole('heading', { name: 'Local data', exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Telegram Toolset' }).click()
    await expect(page.getByText('Account Info')).toBeVisible()
    const telegramScripts = () =>
      page.evaluate(
        () =>
          performance
            .getEntriesByType('resource')
            .filter((entry) => /\/assets\/gateway-[^/]+\.js$/.test(entry.name)).length,
      )
    expect(await telegramScripts()).toBe(0)
    await page.getByText('Account Info').click()
    await expect(page.getByText('Add Account')).toBeVisible()
    await expect(page.getByTestId('tab-user')).toBeVisible()
    await expect(page.getByTestId('tab-bot')).toBeVisible()

    expect(await telegramScripts()).toBe(1)

    expect(pageErrors, `unexpected page errors:\n${pageErrors.join('\n')}`).toEqual([])
    expect(failedAssets, `failed asset requests:\n${failedAssets.join('\n')}`).toEqual([])
  })

  test('restores a bot session after completing sign-in from a tool', async ({ page }) => {
    await page.route('https://api.telegram.org/**', (route) => {
      if (!route.request().url().endsWith('/getMe')) return route.abort()
      return route.fulfill({
        json: {
          ok: true,
          result: { id: 42, is_bot: true, first_name: 'Tool Bot', username: 'tool_bot' },
        },
      })
    })

    await page.goto('/')
    await page.getByRole('button', { name: 'Account Info', exact: true }).click()
    await page.getByTestId('tab-bot').click()
    const dialog = page.getByRole('dialog')
    const token = dialog.locator('#login-modal-bot-token')
    await expect(token).toHaveAttribute('type', 'password')
    await token.fill('42:mock_token_for_ui_tests_only')
    await expect(dialog.getByText('@tool_bot')).toBeVisible()
    await dialog.locator('button[type=submit]').click()
    await expect(page).toHaveURL(/\/account-info$/)
    const bot = page.getByRole('heading', { name: 'Bot Capabilities' })
    await expect(bot).toBeVisible()
    await page.reload()
    await expect(bot).toBeVisible()
    await expect(dialog).toHaveCount(0)
  })

  test('resumes a tool after a missing account chunk is retried', async ({ page }) => {
    const chunk = '**/assets/session-ui-*.js'
    // The browser may fetch this URL for both modulepreload and import().
    await page.route(chunk, (route) => route.fulfill({ status: 404 }))
    await page.goto('/')
    await page.getByRole('button', { name: 'Backups', exact: true }).click()
    const retry = page.getByRole('button', { name: 'Try Again' })
    await expect(retry).toBeVisible()
    await page.unroute(chunk)
    await retry.click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page.getByTestId('tab-bot')).toHaveCount(0)
  })

  test('can browse tools when the browser denies preference storage', async ({ page }) => {
    await page.addInitScript(() => {
      for (const property of ['localStorage', 'sessionStorage']) {
        Object.defineProperty(window, property, {
          get() {
            throw new DOMException('Storage disabled', 'SecurityError')
          },
        })
      }
    })
    await page.goto('/')
    const favorite = page.getByRole('button', { name: 'Favorite Backups' })
    await favorite.click()
    await expect(favorite).toHaveAttribute('aria-pressed', 'true')
  })
})
