import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import ReviewStep from '../ReviewStep.vue'
import { createI18nInstance } from '@/i18n'
import { useJobsStore } from '@/stores/jobs'
import { useOrganizeStore } from '@/stores/organize'
import type { JobItem, JobRead } from '@/types/api'

const DEST = '2024/08/croacia'

function makeJob(over: Partial<JobRead> = {}): JobRead {
  return {
    id: 7,
    status: 'planned',
    dest_path: DEST,
    transfer_mode: 'move',
    duplicate_strategy: 'rename',
    total: 4,
    done: 0,
    errors: 0,
    skipped: 0,
    error: null,
    immich_status: null,
    created_at: '2026-08-13T10:00:00Z',
    started_at: null,
    finished_at: null,
    ...over,
  }
}

function makeItem(id: number, over: Partial<JobItem> = {}): JobItem {
  return {
    id,
    job_id: 7,
    source_path: `IMG_${id}.jpg`,
    size_bytes: 1024,
    media_type: 'photo',
    orientation: null,
    taken_at: null,
    camera_make: null,
    camera_model: null,
    matched_rule_id: 1,
    planned_dest: `${DEST}/photo/IMG_${id}.jpg`,
    final_dest: null,
    status: 'planned',
    error: null,
    content_hash: null,
    collision: false,
    ...over,
  }
}

const ITEMS: JobItem[] = [
  makeItem(1),
  makeItem(2, { collision: true }),
  makeItem(3, {
    source_path: 'DJI_0042.MP4',
    media_type: 'video',
    planned_dest: `${DEST}/video/horizontal/dron/mini3/DJI_0042.MP4`,
  }),
  makeItem(4, {
    source_path: 'notas.txt',
    media_type: 'unknown',
    matched_rule_id: null,
    planned_dest: `${DEST}/_unknown/notas.txt`,
  }),
]

function jsonResponse(data: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => data } as unknown as Response
}

async function mountReview(job: JobRead = makeJob()) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const organize = useOrganizeStore()
  const jobs = useJobsStore()
  jobs.activeJob = job
  await nextTick()
  const wrapper = mount(ReviewStep, {
    global: { plugins: [pinia, createI18nInstance()] },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, organize, jobs }
}

async function openOptions(wrapper: ReturnType<typeof mount>) {
  await wrapper.get('[data-testid="review-options"] button').trigger('click')
}

function checkedOptions(wrapper: ReturnType<typeof mount>): string[] {
  return wrapper.findAll('[role="radio"][aria-checked="true"]').map((el) => el.text())
}

describe('ReviewStep', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/items')) return jsonResponse(ITEMS)
        if (url === '/api/v1/jobs' && init?.method === 'POST') {
          const body = JSON.parse(init.body as string) as Record<string, string>
          return jsonResponse(makeJob({ id: 8, status: 'planning', total: 0, ...body }), 202)
        }
        if (url.endsWith('/execute')) return jsonResponse(makeJob({ status: 'running' }), 202)
        if (url.endsWith('/discard')) return jsonResponse(makeJob({ status: 'discarded' }))
        // relectura REST anti-cuelgue de createPlan
        const m = /\/jobs\/(\d+)$/.exec(url)
        if (m) return jsonResponse(makeJob({ id: Number(m[1]), status: 'planning', total: 0 }))
        return jsonResponse([])
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('says how many files go where, and starts from the options the plan was made with', async () => {
    const { wrapper } = await mountReview(makeJob({ transfer_mode: 'copy', duplicate_strategy: 'skip' }))

    const summary = wrapper.get('[data-testid="confirm-summary"]').text()
    expect(summary).toContain(`4 archivos → ${DEST}/`)
    expect(summary).not.toContain('/output')
    await openOptions(wrapper)
    expect(checkedOptions(wrapper)).toEqual(['Copiar', 'Saltar'])
    // cada opción explica lo que hace
    expect(wrapper.text()).toContain('Los archivos se copian')
    // el botón final nombra la acción y el volumen
    expect(wrapper.get('[data-testid="confirm-commit"]').text()).toBe('Copiar 4 archivos')
  })

  // los valores por defecto se eligen en Ajustes: aquí solo se informa, y se
  // despliega para cambiarlos en esta organización
  it('folds the options into one line that says whether they are the defaults', async () => {
    const { wrapper } = await mountReview()

    expect(wrapper.get('[data-testid="review-options-summary"]').text()).toBe('Mover · renombrar duplicados')
    expect(wrapper.get('[data-testid="review-options-origin"]').text()).toBe('Por defecto')
    // plegado: los controles ni se montan
    expect(wrapper.find('[data-testid="confirm-mode"]').exists()).toBe(false)

    await openOptions(wrapper)
    expect(wrapper.find('[data-testid="confirm-mode"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Los valores por defecto están en Ajustes')
    await wrapper.findAll('[role="radio"]').find((el) => el.text() === 'Saltar')!.trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="review-options-summary"]').text()).toBe('Mover · saltar duplicados')
    expect(wrapper.get('[data-testid="review-options-origin"]').text()).toBe('Solo esta vez')
    // re-planificar no pliega lo que el usuario tiene abierto
    expect(wrapper.find('[data-testid="confirm-mode"]').exists()).toBe(true)
  })

  it('pins the warnings first: no rule → _unknown/ and predicted duplicates → current strategy', async () => {
    const { wrapper } = await mountReview()

    const unknown = wrapper.get('[data-testid="plan-warning-unknown"]')
    expect(unknown.text()).toContain('1 archivo sin regla → _unknown/')
    await unknown.get('button').trigger('click')
    expect(wrapper.get('[data-testid="plan-warning-unknown-list"]').text()).toContain('notas.txt')

    const collisions = wrapper.get('[data-testid="plan-warning-collisions"]')
    expect(collisions.text()).toContain('1 duplicado previsto → Renombrar')
    await collisions.get('button').trigger('click')
    expect(wrapper.get('[data-testid="plan-warning-collisions-list"]').text()).toContain('IMG_2.jpg')
  })

  it('groups by destination subfolder with counts, collapsed until opened; _unknown stays out', async () => {
    const { wrapper } = await mountReview()

    const groups = wrapper.findAll('[data-testid="plan-group"]')
    expect(groups.map((g) => g.get('[data-testid="plan-group-name"]').text())).toEqual([
      'photo',
      'video/horizontal/dron/mini3',
    ])
    expect(groups[0].text()).toContain('2 archivos')
    expect(groups[1].text()).toContain('1 archivo')

    // las filas se montan al abrir el grupo por primera vez
    expect(wrapper.find('[data-testid="plan-row"]').exists()).toBe(false)
    await groups[0].get('button').trigger('click')
    const rows = wrapper.findAll('[data-testid="plan-row"]')
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('IMG_1.jpg')
    expect(rows[0].text()).toContain('photo/IMG_1.jpg')
  })

  it('while the dry-run plans, shows its progress under the options, which stay usable', async () => {
    const { wrapper, jobs } = await mountReview(makeJob({ status: 'planning', total: 0 }))
    jobs.planProgress = { scanned: 42, total: 120 }
    await flushPromises()

    expect(wrapper.get('[data-testid="plan-planning"]').text()).toContain('42/120')
    expect(wrapper.find('[data-testid="review-options"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="confirm-replanning"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="plan-group"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="confirm-commit"]').attributes('disabled')).toBeDefined()
  })

  it('changing an option re-plans and holds the commit, keeping the last count', async () => {
    const { wrapper } = await mountReview()
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>

    await openOptions(wrapper)
    const copy = wrapper.findAll('[role="radio"]').find((el) => el.text() === 'Copiar')!
    await copy.trigger('click')
    await flushPromises()

    const [, init] = fetchMock.mock.calls.find(([url]) => url === '/api/v1/jobs')!
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      dest_path: DEST,
      transfer_mode: 'copy',
    })
    // el job nuevo está planning: las opciones siguen ahí, el commit espera
    expect(wrapper.find('[data-testid="confirm-replanning"]').exists()).toBe(true)
    expect(checkedOptions(wrapper)).toEqual(['Copiar', 'Renombrar'])
    const commit = wrapper.get('[data-testid="confirm-commit"]')
    expect(commit.attributes('disabled')).toBeDefined()
    expect(commit.text()).toBe('Copiar 4 archivos')
  })

  it('the commit runs the planned job', async () => {
    const { wrapper, organize } = await mountReview()

    await wrapper.get('[data-testid="confirm-commit"]').trigger('click')
    await flushPromises()

    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/v1/jobs/7/execute',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(organize.stage).toBe('running')
  })

  it('Back returns to the destination step keeping its segments, and discards the plan', async () => {
    const { wrapper, organize } = await mountReview()

    await wrapper.get('[data-testid="plan-back"]').trigger('click')
    await flushPromises()

    expect(organize.wizardStep).toBe('destination')
    expect(organize.destSegments).toEqual(['2024', '08', 'croacia'])
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/v1/jobs/7/discard',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('the actions live in the sticky bar at the foot of the step', async () => {
    const { wrapper } = await mountReview()

    const bar = wrapper.get('[data-au-action-bar]')
    expect(bar.get('[data-au-action-bar-start]').find('[data-testid="plan-back"]').exists()).toBe(true)
    expect(bar.find('[data-testid="confirm-commit"]').exists()).toBe(true)
  })
})
