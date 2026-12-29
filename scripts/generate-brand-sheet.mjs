// Render the actual sources and tool colors without starting the app or opening any account.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { compile } from 'tailwindcss'
import { modules } from '../src/modules/index.ts'

const root = new URL('../', import.meta.url)
const source = (file) => readFileSync(new URL(file, root), 'utf8')
const svg = (file) => `data:image/svg+xml;base64,${Buffer.from(source(file)).toString('base64')}`
const theme = readFileSync(fileURLToPath(import.meta.resolve('tailwindcss/theme.css')), 'utf8')
const compiler = await compile(`${theme}\n${source('src/theme.css')}\n@tailwind utilities;`)
const css = compiler.build(['text-gray-900', 'bg-gray-900', ...modules.flatMap(({ iconClass }) => iconClass.split(' '))])

function sample(file, size) {
  return `<img src="${svg(file)}" width="${size}" height="${size}" alt="">`
}

const glyphs = modules.map(({ id, iconClass }) => `
  <div class="tool">
    <span class="tile ${iconClass}">
      <i style="mask-image:url('${svg(`assets/icons/${id}.svg`)}')"></i>
    </span>
    <code>${id}</code>
  </div>`).join('')

const panel = (mode) => `
  <section class="${mode}">
    <div class="marks">
      <div>${sample('public/logo.svg', 96)}<code>logo.svg</code></div>
      <div>
        <div class="sizes">${[16, 24, 32].map((n) => sample('public/favicon.svg', n)).join('')}</div>
        <code>favicon.svg</code>
      </div>
      <div>
        <i class="mono" style="mask-image:url('${svg('assets/brand/toolbox-mono.svg')}')"></i>
        <code>toolbox-mono.svg</code>
      </div>
    </div>
    <div class="tools">${glyphs}</div>
  </section>`

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 500 }, deviceScaleFactor: 2 })
  // The reference must be self-contained, including when run offline.
  await page.setContent(`<!doctype html><html lang="en"><head>
    <meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
    <style>
      ${css}
      * {box-sizing:border-box}
      body {margin:0;display:grid;grid-template-columns:1fr 1fr;font-family:system-ui,sans-serif}
      section {padding:32px 36px;background:white;color:var(--color-gray-900)}
      .dark {background:var(--color-gray-900);color:white}
      .marks {display:grid;grid-template-columns:repeat(3,1fr);margin-bottom:32px}
      .marks > div {display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:14px}
      .sizes {display:flex;align-items:center;gap:15px;height:96px}
      i {display:block;width:24px;height:24px;background:currentColor;mask:center/contain no-repeat}
      .mono {width:56px;height:56px;margin:20px}
      code {font:14px ui-monospace,monospace}
      .tools {display:grid;grid-template-columns:1fr 1fr;border-top:1px solid #94a2b855;padding-top:28px;gap:16px}
      .tool {display:flex;align-items:center;gap:14px}
      .tile {display:grid;place-items:center;width:44px;height:44px;border-radius:8px}
    </style></head><body>${panel('light')}${panel('dark')}</body></html>`, { waitUntil: 'load' })
  const backgrounds = await page.locator('section').evaluateAll((panels) =>
    panels.map((panel) => getComputedStyle(panel).backgroundColor),
  )
  if (backgrounds[0] === backgrounds[1] || backgrounds[1].startsWith('rgba(')) {
    throw new Error('Check the light and dark theme colors before rendering the sheet')
  }
  await page.locator('body').screenshot({ path: fileURLToPath(new URL('assets/brand/reference.png', root)) })
} finally {
  await browser.close()
}
