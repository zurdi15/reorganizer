import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import LrfCleanupDialog from '../LrfCleanupDialog.vue'
import { createI18nInstance } from '@/i18n'
import { rendered } from '@/test/rendered'
import type { LrfScan } from '@/types/api'

const SCAN: LrfScan = {
  paired: 896,
  paired_bytes: 32_000_000_000,
  orphans: [
    { path: '2025/islandia/DJI_0003.LRF', bytes: 40_000_000 },
    { path: '2025/islandia/DJI_0007.LRF', bytes: 60_000_000 },
  ],
  orphan_bytes: 100_000_000,
  folders: [
    { path: '2025/islandia', paired: 500, orphans: 2, bytes: 20_100_000_000 },
    { path: '', paired: 396, orphans: 0, bytes: 12_000_000_000 },
  ],
}
const EMPTY: LrfScan = { paired: 0, paired_bytes: 0, orphans: [], orphan_bytes: 0, folders: [] }

function json(data: unknown): Response {
  return { ok: true, status: 200, json: async () => data } as unknown as Response
}

function stubFetch(scans: LrfScan[], deleted = { deleted: 896, bytes: 32_000_000_000, failed: [] as string[] }) {
  const queue = [...scans]
  const mock = vi.fn(async (url: string) => {
    if (url.endsWith('/maintenance/lrf')) return json(queue.length > 1 ? queue.shift() : queue[0])
    if (url.endsWith('/maintenance/lrf/delete')) return json(deleted)
    throw new Error(`ruta sin mock: ${url}`)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

async function mountDialog() {
  const wrapper = mount(LrfCleanupDialog, {
    props: { open: true },
    global: { plugins: [createI18nInstance()] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

const q = (selector: string) => document.querySelector(selector) as HTMLElement | null
const deleteCalls = (mock: ReturnType<typeof vi.fn>) =>
  mock.mock.calls.filter(([url]) => String(url).endsWith('/delete'))

describe('LrfCleanupDialog', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0)
      return 1
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('searches on open and sets the paired copies apart from the loose ones', async () => {
    stubFetch([SCAN])
    await mountDialog()

    expect(q('[data-testid="lrf-paired"]')?.textContent).toContain('896 junto a su vídeo')
    expect(q('[data-testid="lrf-paired"]')?.textContent).toContain('32 GB')
    expect(q('[data-testid="lrf-orphans"]')?.textContent).toContain('2 sin su vídeo al lado')
    // por defecto solo se van los emparejados
    expect(q('[data-testid="lrf-delete"]')?.textContent).toContain('Borrar 896 archivos (32 GB)')
  })

  it('deletes only after the in-dialog confirm, with the loose ones only when ticked', async () => {
    const mock = stubFetch([SCAN, { ...SCAN, paired: 0, paired_bytes: 0 }], {
      deleted: 898,
      bytes: 32_100_000_000,
      failed: [],
    })
    await mountDialog()

    ;(q('input[data-testid="lrf-include-orphans"]') as HTMLInputElement).click()
    await rendered()
    expect(q('[data-testid="lrf-delete"]')?.textContent).toContain('Borrar 898 archivos (32,1 GB)')

    q('[data-testid="lrf-delete"]')!.click()
    await rendered()
    expect(deleteCalls(mock)).toHaveLength(0)

    q('[data-testid="lrf-delete-confirm"]')!.click()
    await flushPromises()
    const [, init] = deleteCalls(mock)[0]
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ include_orphans: true })
  })

  it('says so when the library has none', async () => {
    stubFetch([EMPTY])
    await mountDialog()
    expect(q('[data-testid="lrf-none"]')?.textContent).toContain('No hay archivos .LRF en la biblioteca.')
    expect(q('[data-testid="lrf-delete"]')).toBeNull()
  })

  it('lists what could not be deleted', async () => {
    stubFetch([SCAN, { ...SCAN, paired: 1, paired_bytes: 1 }], {
      deleted: 895,
      bytes: 31_900_000_000,
      failed: ['2025/islandia/DJI_0001.LRF'],
    })
    await mountDialog()
    q('[data-testid="lrf-delete"]')!.click()
    await rendered()
    q('[data-testid="lrf-delete-confirm"]')!.click()
    await flushPromises()
    expect(q('[data-testid="lrf-failed"]')?.textContent).toContain('2025/islandia/DJI_0001.LRF')
  })
})
