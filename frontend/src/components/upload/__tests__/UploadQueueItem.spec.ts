import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive } from 'vue'

import UploadQueueItem from '../UploadQueueItem.vue'
import { createI18nInstance } from '@/i18n'
import type { UploadItem } from '@/stores/uploads'

function makeItem(overrides: Partial<UploadItem> = {}): UploadItem {
  return {
    id: 1,
    file: new File(['x'], 'foto.jpg', { type: 'image/jpeg' }),
    name: 'foto.jpg',
    size: 1024,
    kind: 'image',
    status: 'queued',
    progress: 0,
    batch: 1,
    ...overrides,
  }
}

function mountItem(overrides: Partial<UploadItem> = {}) {
  return mount(UploadQueueItem, {
    props: { item: makeItem(overrides) },
    global: { plugins: [createI18nInstance()] },
  })
}

describe('UploadQueueItem', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock-1')
    URL.revokeObjectURL = vi.fn()
  })

  // la fila es la DUEÑA de la miniatura: la crea al montarse y la revoca al
  // desmontarse. Con la lista virtualizada eso acota las blob URLs vivas a las
  // filas visibles en vez de tener una por archivo de la cola.
  it('creates its own objectURL thumb for images and revokes it on unmount', () => {
    const wrapper = mountItem()
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-testid="item-thumb"]').attributes('src')).toBe('blob:mock-1')
    expect(wrapper.text()).toContain('1 kB')

    wrapper.unmount()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-1')
  })

  // la fila mide lo que necesite (la lista virtualizada mide cada una): sin
  // alto fijo que obligue a truncar
  it('has no fixed height, so nothing has to be cut to fit', () => {
    expect(mountItem().get('li').classes().some((name) => /^h-\d/.test(name))).toBe(false)
  })

  it('renders an icon glyph (no client frame extraction) for videos', () => {
    const wrapper = mountItem({ kind: 'video', name: 'clip.mp4' })
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="item-thumb"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="item-glyph"]').exists()).toBe(true)
  })

  it('shows long names whole, breaking them over lines instead of truncating', () => {
    const name = 'DJI_20240817_una_tarde_larguisima_en_croacia_0042.MP4'
    const wrapper = mountItem({ kind: 'video', name })
    const label = wrapper.get('[data-testid="item-name"]')
    expect(label.text()).toBe(name)
    expect(label.classes()).toContain('wrap-anywhere')
    expect(wrapper.html()).not.toContain('truncate')
  })

  it('puts speed and time on one line and the retries on the next', () => {
    const wrapper = mountItem({
      status: 'done',
      metrics: { speedBps: 5_200_000, durationMs: 2500, retries: 0, chunkErrors: 0 },
    })
    const lines = wrapper.get('[data-testid="item-details"]').findAll('p').map((line) => line.text())
    expect(lines).toEqual(['5,2 MB/s · 3 s', 'sin reintentos'])
  })

  // lo que no se mueve: la ranura de la barra y las dos filas de detalle están
  // en cada estado, así que arrancar, coger ritmo o terminar no cambia el alto
  it('keeps the same slots in every state, so starting an upload moves nothing', () => {
    for (const status of ['queued', 'uploading', 'done', 'error', 'canceled'] as const) {
      const wrapper = mountItem({ status, progress: status === 'done' ? 1 : 0 })
      expect(wrapper.find('[data-testid="item-bar-slot"]').exists(), status).toBe(true)
      expect(wrapper.get('[data-testid="item-bar-slot"]').classes(), status).toContain('h-2')
      const rows = wrapper.get('[data-testid="item-details"]').findAll('p')
      expect(rows, status).toHaveLength(2)
      for (const row of rows) expect(row.classes(), status).toContain('min-h-4')
    }
  })

  it('shows a bar for a queued file already, empty, instead of adding one later', () => {
    const wrapper = mountItem({ status: 'queued' })
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('0')
  })

  // un vídeo pesado no puede parecer colgado: lo subido de su total, el
  // brillo de la barra y, en cuanto hay ritmo, la velocidad y lo que queda
  it('while uploading, shows what is sent, a live bar, its pace and the time left', async () => {
    vi.useFakeTimers()
    vi.spyOn(performance, 'now').mockImplementation(() => Date.now())
    try {
      const item = reactive(makeItem({ kind: 'video', name: 'clip.mp4', size: 100_000_000, status: 'uploading', progress: 0.1 }))
      const wrapper = mount(UploadQueueItem, { props: { item }, global: { plugins: [createI18nInstance()] } })
      expect(wrapper.get('[data-testid="item-size"]').text()).toBe('10 MB de 100 MB')
      expect(wrapper.find('[data-au-progress-sheen]').exists()).toBe(true)
      expect(wrapper.get('[data-testid="item-speed"]').text()).toBe('')
      expect(wrapper.get('[data-testid="item-eta"]').text()).toBe('')

      // 5 MB cada medio segundo: 10 MB/s; faltan 80 MB, unos 8 s (en pasos de 5 s)
      for (let step = 0; step < 2; step++) {
        item.progress += 0.05
        vi.advanceTimersByTime(500)
      }
      await nextTick()
      expect(wrapper.get('[data-testid="item-speed"]').text()).toBe('10 MB/s')
      expect(wrapper.get('[data-testid="item-eta"]').text()).toBe('quedan ~10 s')
    } finally {
      vi.useRealTimers()
    }
  })

  it('queued: shows the waiting icon and an always-visible cancel button', () => {
    const wrapper = mountItem({ status: 'queued' })
    expect(wrapper.find('[data-testid="status-queued"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="cancel-btn"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="retry-btn"]').exists()).toBe(false)
  })

  it('uploading: shows the progress bar wired to item.progress plus cancel', () => {
    const wrapper = mountItem({ status: 'uploading', progress: 0.5 })
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('50')
    expect(wrapper.find('[data-testid="cancel-btn"]').exists()).toBe(true)
  })

  it('done: shows the check state without any action buttons', () => {
    const wrapper = mountItem({ status: 'done', progress: 1 })
    expect(wrapper.find('[data-testid="status-done"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="retry-btn"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="cancel-btn"]').exists()).toBe(false)
  })

  it('error: resolves the slug to a message and offers retry', () => {
    const wrapper = mountItem({ status: 'error', errorSlug: 'file_too_large' })
    expect(wrapper.get('[data-testid="item-error"]').text()).toBe(
      'El archivo supera el tamaño máximo permitido.',
    )
    expect(wrapper.find('[data-testid="retry-btn"]').exists()).toBe(true)
  })

  it('error with an unknown slug falls back to the generic message', () => {
    const wrapper = mountItem({ status: 'error', errorSlug: 'weird_new_slug' })
    expect(wrapper.get('[data-testid="item-error"]').text()).toBe(
      'Algo ha fallado. Inténtalo de nuevo.',
    )
  })

  it('canceled: labels the state and offers retry', () => {
    const wrapper = mountItem({ status: 'canceled' })
    expect(wrapper.find('[data-testid="item-canceled"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="retry-btn"]').exists()).toBe(true)
  })

  it('shows a large file like any other — no size warning (chunking made it reliable)', () => {
    const big = mountItem({ kind: 'video', size: 3 * 1024 ** 3 })
    expect(big.find('[data-testid="too-big-badge"]').exists()).toBe(false)
    // tamaño normal + cancel normal, sin aviso
    expect(big.find('[data-testid="cancel-btn"]').exists()).toBe(true)
  })

  it('emits retry/cancel with the item id', async () => {
    const error = mountItem({ id: 7, status: 'error', errorSlug: 'offline' })
    await error.get('[data-testid="retry-btn"]').trigger('click')
    expect(error.emitted('retry')).toEqual([[7]])

    const uploading = mountItem({ id: 9, status: 'uploading' })
    await uploading.get('[data-testid="cancel-btn"]').trigger('click')
    expect(uploading.emitted('cancel')).toEqual([[9]])
  })
})
