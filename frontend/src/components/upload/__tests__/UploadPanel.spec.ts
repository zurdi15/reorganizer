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
    expect(wrapper.find('[data-testid="summary-keep-open"]').exists()).toBe(true)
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
})
