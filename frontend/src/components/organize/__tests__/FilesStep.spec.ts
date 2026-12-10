import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import FilesStep from '../FilesStep.vue'
import { createI18nInstance } from '@/i18n'
import { router } from '@/router'
import { useInputStore } from '@/stores/input'
import { useOrganizeStore } from '@/stores/organize'
import type { InputFile } from '@/types/api'

const FILES: InputFile[] = [
  { path: 'a.jpg', name: 'a.jpg', size_bytes: 1, mtime: 1785535200, kind: 'photo' },
  { path: 'b.mp4', name: 'b.mp4', size_bytes: 1, mtime: 1785535200, kind: 'video' },
]

function jsonResponse(data: unknown): Response {
  return { ok: true, status: 200, json: async () => data } as unknown as Response
}

async function mountStep(seed: { files?: InputFile[]; total?: number } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const input = useInputStore()
  input.files = seed.files ?? FILES
  input.total = seed.total ?? input.files.length
  input.summary = { photo: 1, video: 1, unknown: 0, total: input.total }
  input.loaded = true
  await router.push({ name: 'organize' })
  await router.isReady()
  const wrapper = mount(FilesStep, {
    global: { plugins: [pinia, router, createI18nInstance()] },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, input, organize: useOrganizeStore() }
}

describe('FilesStep', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/input/files')) return jsonResponse({ files: FILES, total: FILES.length })
        if (url.includes('/input/summary')) return jsonResponse({ photo: 1, video: 1, unknown: 0, total: 2 })
        if (url.includes('/input/dates')) return jsonResponse({ years: [], months_by_year: {} })
        return jsonResponse([])
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows the inbox under a compact upload bar, and counts the whole folder', async () => {
    const { wrapper } = await mountStep({ total: 250 })

    // la subida queda en una fila: ya hay archivos
    expect(wrapper.get('[data-testid="dropzone"] button').classes()).toContain('py-3')
    expect(wrapper.get('[data-testid="dropzone"]').text()).toContain('Añadir fotos y vídeos')
    expect(wrapper.find('[data-testid="input-grid"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="input-summary"]').text()).toContain('1 foto')
    // el TOTAL del folder, no la página cargada
    expect(wrapper.get('[data-testid="files-bar-count"]').text()).toBe('250 archivos')
  })

  it('with an empty inbox and nothing uploading, the upload zone is the whole step', async () => {
    const { wrapper } = await mountStep({ files: [], total: 0 })

    expect(wrapper.get('[data-testid="dropzone"] button').classes()).toContain('p-6')
    expect(wrapper.get('[data-testid="dropzone"]').classes()).toContain('min-h-[40dvh]')
    expect(wrapper.find('[data-testid="input-summary"]').exists()).toBe(false)
    expect((wrapper.get('[data-testid="files-next"]').element as HTMLButtonElement).disabled).toBe(true)
  })

  it('the refresh button re-requests the three input reads', async () => {
    const { wrapper } = await mountStep()
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>
    fetchMock.mockClear()

    await wrapper.get('[data-testid="input-refresh"]').trigger('click')
    await flushPromises()

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/v1/input/files?limit=200&offset=0',
      '/api/v1/input/summary',
      '/api/v1/input/dates',
    ])
  })

  it('next goes on to the destination', async () => {
    const { wrapper, organize } = await mountStep()

    await wrapper.get('[data-testid="files-next"]').trigger('click')
    expect(organize.wizardStep).toBe('destination')
  })
})
