import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { modules } from '@/modules'

function readSvg(file: string) {
  const source = readFileSync(file, 'utf8')
  const document = new DOMParser().parseFromString(source, 'image/svg+xml')
  expect(document.querySelector('parsererror'), file).toBeNull()
  const root = document.documentElement
  expect(root.localName, file).toBe('svg')
  expect(root.namespaceURI, file).toBe('http://www.w3.org/2000/svg')
  return root
}

describe('Toolset brand assets', () => {
  it('pairs every stable tool ID with a standalone SVG', () => {
    const files = readdirSync('assets/icons').filter((name) => name.endsWith('.svg'))
    expect(files.sort()).toEqual(modules.map(({ id }) => `${id}.svg`).sort())
  })

  it.each(modules)('draws $id on the shared outline grid', ({ id }) => {
    const icon = readSvg(`assets/icons/${id}.svg`)
    expect(icon.getAttribute('viewBox')).toBe('0 0 24 24')
    expect(icon.getAttribute('fill')).toBe('none')
    expect(icon.getAttribute('stroke')).toBe('currentColor')
    expect(icon.getAttribute('stroke-width')).toBe('2')
    expect(icon.getAttribute('stroke-linecap')).toBe('round')
    expect(icon.getAttribute('stroke-linejoin')).toBe('round')
    expect(icon.childElementCount).toBeGreaterThan(0)
    for (const shape of icon.querySelectorAll('*')) {
      expect(shape.localName).toMatch(/^(path|circle|rect|line|polyline|polygon|ellipse)$/)
      expect(shape.matches('[stroke], [fill], [style]')).toBe(false)
    }
  })

  it.each(['public/logo.svg', 'public/favicon.svg', 'assets/brand/toolbox-mono.svg'])(
    'keeps %s square and self-contained',
    (file) => {
      const mark = readSvg(file)
      const [, , width, height] = mark.getAttribute('viewBox')!.split(' ').map(Number)
      expect(width).toBeGreaterThan(0)
      expect(width).toBe(height)
      expect(mark.querySelector('image, foreignObject, script')).toBeNull()
      for (const use of mark.querySelectorAll('use')) {
        const href = use.getAttribute('href')
        expect(href).toMatch(/^#.+/)
        expect(mark.querySelector(href!)).not.toBeNull()
      }
    },
  )
})
