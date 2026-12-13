import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import UploadPanel from '../UploadPanel.vue'
import { createI18nInstance } from '@/i18n'
import { useUploadsStore } from '@/stores/uploads'

// las subidas reales no pintan nada aquí: uploadFile se queda en vuelo (una
// promesa que nunca resuelve) para que la cola conserve sus filas
vi.mock('@/api/uploads', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/uploads')>()),
  uploadFile: vi.fn(() => ({ promise: new Promise(() => {}), abort: vi.fn() })),
}))

function mountPanel() {
  const pinia = createPinia()
  setActivePinia(pinia)
  return mount(UploadPanel, {
    global: { plugins: [pinia, createI18nInstance()] },
    attachTo: document.body,
  })
}

function files(n: number) {
  return Array.from({ length: n }, (_, i) => new File(['x'], `foto-${i}.jpg`, { type: 'image/jpeg' }))
}

async function openQueue(wrapper: ReturnType<typeof mountPanel>) {
  await wrapper.get('[data-testid="upload-queue-toggle"] button').trigger('click')
}

describe('UploadPanel', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock')
    URL.revokeObjectURL = vi.fn()
    // el encolado empuja por tandas cediendo el hilo: aquí se ejecuta ya
    vi.stubGlobal('requestIdleCallback', (cb: () => void) => {
      cb()
      return 1
    })
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0)
      return 1
    })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
  })

  it('sums the batch up while it uploads, with the row-by-row queue folded away', async () => {
    const wrapper = mountPanel()
    useUploadsStore().enqueue(files(5))
    await wrapper.vm.$nextTick()

    expect(wrapper.get('[data-testid="upload-progress-count"]').text()).toContain('5')
    // la barra va por bytes y brilla mientras sube; debajo, lo resuelto del total
    expect(wrapper.find('[data-testid="upload-progress"] [data-au-progress-sheen]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="summary-transfer"]').text()).toBe('0 B de 5 B')
    // velocidad y tiempo restante, cada uno en su fila, presentes aunque aún vacíos
    expect(wrapper.get('[data-testid="summary-speed"]').classes()).toContain('min-h-4')
    expect(wrapper.get('[data-testid="summary-eta"]').classes()).toContain('min-h-4')
    // el mismo orden que en cada fila: lo enviado, la barra, velocidad y tiempo restante (a su derecha)
    const order = ['summary-transfer', 'upload-progress', 'summary-speed', 'summary-eta'].map(
      (id) => wrapper.get(`[data-testid="${id}"]`).element,
    )
    expect(wrapper.get('[data-testid="summary-eta"]').classes()).toContain('text-right')
    expect(wrapper.get('[data-testid="summary-speed"]').element.parentElement).toBe(
      wrapper.get('[data-testid="summary-eta"]').element.parentElement,
    )
    order.slice(1).forEach((element, index) => {
      expect(order[index].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
    // sin «mantén la app abierta»: solo qué pasa si se corta la conexión
    expect(wrapper.get('[data-testid="summary-note"]').text()).toBe(
      'Si se corta la conexión, cada archivo seguirá donde iba al volver.',
    )
    expect(wrapper.find('[data-testid="pause-uploads"]').exists()).toBe(true)
    // plegada: ninguna fila montada hasta abrirla
    expect(wrapper.find('[data-testid="item-name"]').exists()).toBe(false)
    await openQueue(wrapper)
    expect(wrapper.findAll('[data-testid="item-name"]')).toHaveLength(5)
  })

  it('pausing swaps the action for resume', async () => {
    const wrapper = mountPanel()
    const uploads = useUploadsStore()
    uploads.enqueue(files(2))
    await wrapper.vm.$nextTick()

    await wrapper.get('[data-testid="pause-uploads"]').trigger('click')
    expect(uploads.paused).toBe(true)
    expect(wrapper.find('[data-testid="pause-uploads"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="resume-uploads"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="summary-note"]').text()).toBe('Subidas en pausa.')
  })

  it('renders every row for a short queue', async () => {
    const wrapper = mountPanel()
    useUploadsStore().enqueue(files(5))
    await wrapper.vm.$nextTick()
    await openQueue(wrapper)

    // sin virtualizar: cero huecos reservados
    expect(wrapper.get('[data-testid="upload-queue"]').attributes('style')).toBe(
      'padding-top: 0px; padding-bottom: 0px;',
    )
  })

  // la cola no debe montar una fila por archivo: con cientos/miles de ficheros
  // eso es crear (y retener) miles de componentes y sus nodos. Ver useVirtualRows.
  it('mounts only a window of rows for a long queue, reserving the rest as padding', async () => {
    const wrapper = mountPanel()
    useUploadsStore().enqueue(files(600))
    await wrapper.vm.$nextTick()
    await openQueue(wrapper)

    const rows = wrapper.findAll('[data-testid="item-name"]')
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.length).toBeLessThan(60)
    const style = wrapper.get('[data-testid="upload-queue"]').attributes('style') ?? ''
    expect(style).toContain('padding-bottom')
    // una miniatura por fila MONTADA, no una por archivo de la cola
    expect(URL.createObjectURL).toHaveBeenCalledTimes(rows.length)
  })

  it('opens the queue by itself when something fails: that is where each retry lives', async () => {
    const wrapper = mountPanel()
    const uploads = useUploadsStore()
    uploads.enqueue(files(1))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="item-name"]').exists()).toBe(false)

    uploads.stats.error = 1
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="item-name"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="retry-failed"]').exists()).toBe(true)
  })

  it('lays the actions out as a two-column grid of equal buttons, in a fixed order', async () => {
    const wrapper = mountPanel()
    useUploadsStore().enqueue(files(4))
    await wrapper.vm.$nextTick()

    const grid = wrapper.get('[data-testid="upload-actions"]')
    expect(grid.classes()).toContain('grid-cols-2')
    // pausar y cancelar (todo: lo que sube y lo que espera), mismo tamaño
    const ids = grid.findAll('button').map((b) => b.attributes('data-testid'))
    expect(ids).toEqual(['pause-uploads', 'cancel-uploads'])
    expect(grid.get('[data-testid="cancel-uploads"]').text()).toBe('Cancelar')
  })

  it('cancel stops what is uploading and what is waiting', async () => {
    const wrapper = mountPanel()
    const uploads = useUploadsStore()
    uploads.enqueue(files(4))
    await wrapper.vm.$nextTick()

    await wrapper.get('[data-testid="cancel-uploads"]').trigger('click')
    expect(uploads.stats.uploading).toBe(0)
    expect(uploads.stats.queued).toBe(0)
  })

  it('keeps «clear finished» inside the file list, next to what it clears', async () => {
    const wrapper = mountPanel()
    const uploads = useUploadsStore()
    uploads.enqueue(files(3))
    await wrapper.vm.$nextTick()
    uploads.cancel(uploads.items[0].id)
    await wrapper.vm.$nextTick()

    expect(wrapper.get('[data-testid="upload-actions"]').find('[data-testid="clear-finished"]').exists()).toBe(false)
    await openQueue(wrapper)
    const toggle = wrapper.get('[data-testid="upload-queue-toggle"]')
    await toggle.get('[data-testid="clear-finished"]').trigger('click')
    expect(uploads.stats.canceled).toBe(0)
  })

  it('lists what did not finish last time and lets it be discarded', async () => {
    const wrapper = mountPanel()
    const uploads = useUploadsStore()
    uploads.interrupted = Array.from({ length: 7 }, (_, i) => ({
      id: 100 + i,
      name: `VID_000${i}.mp4`,
      size: 3_000_000_000,
      lastModified: 1,
      kind: 'video' as const,
      updatedAt: Date.now(),
    }))
    await wrapper.vm.$nextTick()

    const alert = wrapper.get('[data-testid="upload-interrupted"]')
    expect(alert.text()).toContain('7 archivos no terminaron de subirse')
    expect(alert.text()).toContain('VID_0000.mp4')
    expect(alert.text()).toContain('y 2 más')
    await alert.get('[data-testid="discard-interrupted"]').trigger('click')
    expect(uploads.interrupted).toEqual([])
    expect(wrapper.find('[data-testid="upload-interrupted"]').exists()).toBe(false)
  })

  it('counts with the right plural', async () => {
    const wrapper = mountPanel()
    const uploads = useUploadsStore()
    uploads.enqueue(files(1))
    uploads.items[0].status = 'done'
    uploads.stats.uploading = 0
    uploads.stats.done = 1
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="summary-line"]').text()).toBe('1 subido')
  })
})
