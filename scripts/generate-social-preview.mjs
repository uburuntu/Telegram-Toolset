#!/usr/bin/env node

import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const scriptDirectory = dirname(fileURLToPath(import.meta.url))
const rootDirectory = resolve(scriptDirectory, '..')
const logoPath = resolve(rootDirectory, 'public/logo.png')
const outputPath = resolve(rootDirectory, 'public/social-preview.png')

const logo = await readFile(logoPath)
const logoDataUrl = `data:image/png;base64,${logo.toString('base64')}`

const flight = await readFile(resolve(rootDirectory, 'src/views/flight.svg'))
const flightDataUrl = `data:image/svg+xml;base64,${flight.toString('base64')}`

const html = String.raw`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; }
      html, body { width: 1280px; height: 640px; margin: 0; overflow: hidden; }
      body {
        font-family: Arial, Helvetica, sans-serif;
        color: #122a4e;
        background: #e7f2ff;
      }
      main { padding: 88px 0 0 96px; }
      .flight { position: absolute; right: 0; bottom: 0; width: 880px; z-index: -1; }
      .mark { width: 166px; height: 166px; margin-left: -13px; }
      h1 { margin: 24px 0 16px; font-size: 84px; letter-spacing: -3px; }
      p {
        max-width: 540px;
        font-size: 33px;
        line-height: 1.35;
        color: #34537a;
        margin: 0;
      }
    </style>
  </head>
  <body>
    <main>
      <img class="flight" src="${flightDataUrl}" alt="" />
      <img class="mark" src="${logoDataUrl}" alt="" />
      <h1>Telegram Toolset</h1>
      <p>Manage messages, channels, and backups in one place.</p>
    </main>
  </body>
</html>`

const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 2 })
  await page.setContent(html, { waitUntil: 'load' })
  const image = await page.screenshot({ type: 'png' })
  await writeFile(outputPath, image)
  console.log(`Generated ${outputPath}`)
} finally {
  await browser.close()
}
