import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import OrganizeView from '../OrganizeView.vue'
import { createI18nInstance } from '@/i18n'
import { router } from '@/router'
import { useInputStore } from '@/stores/input'
import { useJobsStore } from '@/stores/jobs'
import { useOrganizeStore } from '@/stores/organize'
import { useUploadsStore } from '@/stores/uploads'
import type { InputFile, JobRead } from '@/types/api'

const FILES: InputFile[] = [
  { path: 'IMG_1.jpg', name: 'IMG_1.jpg', size_bytes: 1024, mtime: 1785535200, kind: 'photo' },
]

function makeJob(over: Partial<JobRead> = {}): JobRead {
  return {
    id: 7,
    status: 'running',
    dest_path: '2024/08/croacia',
    transfer_mode: 'move',
    duplicate_strategy: 'rename',
    total: 40,
    done: 12,
    errors: 0,
    skipped: 0,
    error: null,
    immich_status: null,
    created_at: '2026-08-13T10:00:00Z',
    started_at: '2026-08-13T10:01:00Z',
    finished_at: null,
    ...over,
  }
}

function jsonResponse(data: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => data } as unknown as Response
}

async function mountView(query: Record<string, string> = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  await router.push({ name: 'organize', query })
  await router.isReady()
  const wrapper = mount(OrganizeView, {
    global: { plugins: [pinia, router, createI18nInstance()] },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, organize: useOrganizeStore(), input: useInputStore(), jobs: useJobsStore() }
}

describe('OrganizeView', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/api/v1/jobs' && init?.method === 'POST') {
          return jsonResponse(makeJob({ status: 'planning', total: 0, done: 0 }), 202)
        }
        if (url.includes('/input/files')) return jsonResponse({ files: FILES, total: FILES.length })
        if (url.includes('/input/summary')) return jsonResponse({ photo: 1, video: 0, unknown: 0, total: 1 })
        if (url.includes('/input/dates')) return jsonResponse({ years: [], months_by_year: {} })
        if (url.includes('/items')) return jsonResponse([])
        // re-fetch REST anti-cuelgue (createPlan re-lee el job que vuelve del
        // POST aún en planning por si el broadcast planned se perdió)
        const m = /\/jobs\/(\d+)$/.exec(url)
        if (m) return jsonResponse(makeJob({ id: Number(m[1]), status: 'planning', total: 0, done: 0 }))
        return jsonResponse([])
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('seeds the builder from ?dest= (history contract), drops invalid segments and cleans the URL', async () => {
    const { organize } = await mountView({ dest: '2025/../05 /roma' })

    // '..' cae en la validación; los espacios colgantes se normalizan
    expect(organize.destSegments).toEqual(['2025', '05', 'roma'])
    // la query se limpia con router.replace: un reload no re-siembra
    expect(router.currentRoute.value.query.dest).toBeUndefined()
  })

  it('walks the wizard: files → destination → review, one step on screen at a time', async () => {
    const { wrapper, organize } = await mountView()

    const current = () => wrapper.get('[aria-current="step"]').text()
    expect(current()).toContain('Archivos')
    expect(wrapper.find('[data-testid="input-grid"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="files-bar-count"]').text()).toBe('1 archivo')

    await wrapper.get('[data-testid="files-next"]').trigger('click')
    expect(current()).toContain('Destino')
    expect(wrapper.find('[data-testid="input-grid"]').exists()).toBe(false)

    // sin destino no se puede previsualizar
    const cta = wrapper.get('[data-testid="organize-preview-cta"]')
    expect((cta.element as HTMLButtonElement).disabled).toBe(true)

    organize.setFromPath('2024/08/croacia')
    await flushPromises()
    expect((cta.element as HTMLButtonElement).disabled).toBe(false)
    // la ruta se lee en la tarjeta; la barra no la repite
    expect(wrapper.get('[data-testid="dest-preview"]').text()).toContain('2024/08/croacia/')
    expect(wrapper.get('[data-au-action-bar]').text()).not.toContain('croacia')
    expect(wrapper.find('[data-au-action-bar-status]').exists()).toBe(false)

    await cta.trigger('click')
    await flushPromises()
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/v1/jobs', expect.objectContaining({ method: 'POST' }))
    expect(current()).toContain('Revisar')
    expect(wrapper.find('[data-testid="plan-planning"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="organize-preview-cta"]').exists()).toBe(false)
  })

  it('the next step waits for an inbox with files', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/input/files')) return jsonResponse({ files: [], total: 0 })
        if (url.includes('/input/summary')) return jsonResponse({ photo: 0, video: 0, unknown: 0, total: 0 })
        if (url.includes('/input/dates')) return jsonResponse({ years: [], months_by_year: {} })
        return jsonResponse([])
      }),
    )
    const { wrapper } = await mountView()
    expect((wrapper.get('[data-testid="files-next"]').element as HTMLButtonElement).disabled).toBe(true)
  })

  it('preview waits for the uploads still on their way, and says so', async () => {
    const { wrapper, organize } = await mountView()
    organize.goToDestination()
    organize.setFromPath('2024')
    const uploads = useUploadsStore()
    uploads.active = true
    await flushPromises()

    expect((wrapper.get('[data-testid="organize-preview-cta"]').element as HTMLButtonElement).disabled).toBe(true)
    // el motivo, en la línea de estado de la barra
    const waiting = wrapper.get('[data-testid="destination-waiting"]')
    expect(waiting.element.closest('[data-au-action-bar-status]')).not.toBeNull()
  })

  it('the step indicator goes back to a done step', async () => {
    const { wrapper, organize } = await mountView()
    organize.goToDestination()
    await flushPromises()

    // el paso hecho es un botón; el actual y los siguientes, no
    const done = wrapper.get('[data-testid="organize-steps"] button')
    expect(done.text()).toContain('Archivos')
    await done.trigger('click')
    expect(organize.wizardStep).toBe('files')
    expect(wrapper.find('[data-testid="organize-steps"] button').exists()).toBe(false)
  })

  it('every step keeps its actions in a bar at its foot', async () => {
    const { wrapper, organize } = await mountView()
    expect(wrapper.get('[data-au-action-bar]').find('[data-testid="files-next"]').exists()).toBe(true)
    organize.goToDestination()
    await flushPromises()
    const bar = wrapper.get('[data-au-action-bar]')
    expect(bar.find('[data-testid="destination-back"]').exists()).toBe(true)
    expect(bar.find('[data-testid="organize-preview-cta"]').exists()).toBe(true)
  })

  it('lands straight on the right stage when a job is already live on entry (state-sync)', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    // el state-sync llegó ANTES de montar la vista (App-level WS)
    useJobsStore().activeJob = makeJob({ status: 'running' })
    await router.push({ name: 'organize' })
    await router.isReady()
    const wrapper = mount(OrganizeView, {
      global: { plugins: [pinia, router, createI18nInstance()] },
      attachTo: document.body,
    })
    await flushPromises()

    expect(useOrganizeStore().stage).toBe('running')
    expect(wrapper.find('[data-testid="job-running"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="organize-preview-cta"]').exists()).toBe(false)
  })
})
