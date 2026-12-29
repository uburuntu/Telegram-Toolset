// Deliberately outside the Playwright runner. The account owner operates the
// sign-in form. No storage state, recordings, report or error payloads are saved.
import { createInterface } from 'node:readline/promises'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const port = 4174
const origin = `http://127.0.0.1:${port}`
const target = `${origin}/backups`

async function confirmSignIn(page) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout })
  const cancel = new AbortController()
  const close = () => cancel.abort()
  page.once('close', close)
  try {
    console.log('Sign in to a dedicated test account in the browser. Never enter credentials here.')
    const answer = await terminal.question('When Backups is visible, press Enter to test one reload. ', {
      signal: AbortSignal.any([cancel.signal, AbortSignal.timeout(10 * 60_000)]),
    })
    return answer === ''
  } finally {
    page.off('close', close)
    terminal.close()
  }
}

// The Backups route alone only proves that an account was stored. After a
// reload a user starts in "unknown" until the session coordinator finishes.
export async function checkRestoration(page) {
  const ready = page.locator('[data-testid="account-menu-trigger"][data-user-session-state="ready"]')
  if (page.url() !== target || !(await ready.isVisible())) throw new Error('Login incomplete')
  await page.reload()
  await ready.waitFor({ state: 'visible', timeout: 60_000 })
  if (page.url() !== target) throw new Error('Unexpected route')
}

async function main() {
  const dryRun = process.argv[2] === '--dry-run'
  if (process.argv.length > (dryRun ? 3 : 2)) {
    console.error('Only the optional --dry-run argument is supported.')
    process.exitCode = 1
    return
  }
  if (!dryRun && (!process.stdin.isTTY || process.env.CI || process.env.DEBUG || process.env.PWDEBUG)) {
    console.error('Use an interactive local terminal with CI and debug logging disabled.')
    process.exitCode = 1
    return
  }

  let server
  let browser
  let step = 'opening the local build and Chromium'
  try {
    server = await preview({
      logLevel: 'silent',
      preview: { host: '127.0.0.1', port, strictPort: true, open: false },
    })
    browser = await chromium.launch({ headless: dryRun })
    const page = await browser.newPage({ acceptDownloads: false, serviceWorkers: 'block' })
    if (dryRun) {
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      )
      await page.routeWebSocket('**/*', (socket) => socket.close())
    }
    await page.goto(target)
    await page.locator('dialog[open]').waitFor()
    if (dryRun) {
      console.log('Dry run passed. Sign-in opened with external requests blocked.')
      return
    }
    step = 'waiting for manual sign-in'
    if (!(await confirmSignIn(page))) throw new Error('Cancelled')
    step = 'checking sign-in and restoring the session'
    await checkRestoration(page)
    console.log('Passed. The user session was ready again after reload.')
  } catch {
    // Browser errors can include identifiers or page text.
    console.error(`Live check stopped while ${step}. No diagnostic files were saved.`)
    process.exitCode = 1
  } finally {
    await browser?.close().catch(() => {})
    await server?.close().catch(() => {})
    if (!dryRun) console.log('If you signed in, revoke the test session in Telegram Settings → Devices.')
  }
}

if (import.meta.main) await main()
