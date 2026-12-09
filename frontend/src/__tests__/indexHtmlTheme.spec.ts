// @vitest-environment node
//
// index.html lleva un <script> inline que pone data-scheme ANTES del primer
// paint (evita el flash). Es la salida de colorSchemeScript() de Audhumla
// copiada a mano, porque un import rompería el bloqueo síncrono; los metas
// theme-color y el manifest PWA copian el canvas del tema. Este test es el
// drift gate de todas esas copias.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { colorSchemeScript } from 'audhumla'
import { reorganizer } from 'audhumla/themes'
import { describe, expect, it } from 'vitest'

import { THEME_KEY } from '@/utils/uiPrefs'

const html = readFileSync(fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf-8')
const viteConfig = readFileSync(fileURLToPath(new URL('../../vite.config.ts', import.meta.url)), 'utf-8')
const { dark, light } = reorganizer.schemes

describe('index.html theme FOUC guard', () => {
  it('is a synchronous inline script, not a module and not deferred (both would run too late)', () => {
    const scriptTag = html.slice(html.indexOf('<script>'), html.indexOf('</script>') + '</script>'.length)
    expect(scriptTag.startsWith('<script>')).toBe(true)
    expect(scriptTag).not.toContain('type="module"')
    expect(scriptTag).not.toContain('defer')
    expect(scriptTag).not.toContain('async')
  })

  it("is exactly Audhumla's colorSchemeScript for the app's theme key", () => {
    expect(html).toContain(`<script>${colorSchemeScript(THEME_KEY)}</script>`)
  })

  it('runs before main.ts in document order', () => {
    expect(html.indexOf('<script>')).toBeLessThan(html.indexOf('/src/main.ts'))
  })

  it("the theme-color metas carry each scheme's canvas until the app syncs them", () => {
    expect(html).toContain(`<meta name="theme-color" content="${dark?.canvas}" media="(prefers-color-scheme: dark)" />`)
    expect(html).toContain(`<meta name="theme-color" content="${light?.canvas}" media="(prefers-color-scheme: light)" />`)
  })

  it('the PWA manifest theme/background colors equal the dark canvas (the default scheme)', () => {
    expect(viteConfig).toContain(`theme_color: '${dark?.canvas}'`)
    expect(viteConfig).toContain(`background_color: '${dark?.canvas}'`)
  })
})
