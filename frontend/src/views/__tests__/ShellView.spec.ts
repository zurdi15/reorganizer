import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'

import App from '@/App.vue'
import { createI18nInstance } from '@/i18n'
import { router } from '@/router'
import { useJobsStore } from '@/stores/jobs'
import { useSessionStore } from '@/stores/session'
import { useUploadsStore } from '@/stores/uploads'
import type { JobRead } from '@/types/api'

async function mountApp() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().status = 'ready'
  await router.push('/')
  await router.isReady()
  const wrapper = mount(App, {
    global: { plugins: [pinia, router, createI18nInstance()] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

const runningJob: JobRead = {
  id: 7,
  status: 'running',
  dest_path: '2024/08/croacia',
  transfer_mode: 'move',
  duplicate_strategy: 'rename',
  total: 40,
  done: 12,
  errors: 0,
  skipped: 1,
  error: null,
  immich_status: null,
  created_at: '2026-08-13T10:00:00Z',
  started_at: '2026-08-13T10:01:00Z',
  finished_at: null,
}

describe('ShellView', () => {
  beforeEach(async () => {
    await router.push('/')
    await router.isReady()
  })

  it('redirects / to /organize and renders both the desktop rail and the mobile bottom nav with the sections and the account entry', async () => {
    const wrapper = await mountApp()
    expect(router.currentRoute.value.name).toBe('organize')

    // subir es el primer paso de Organizar, no una pestaña
    const rail = wrapper.get('[data-testid="rail-nav"]')
    const bottom = wrapper.get('[data-testid="bottom-nav"]')
    expect(rail.findAll('a').map((a) => a.text())).toEqual(['Organizar', 'Historial'])
    expect(bottom.findAll('a')).toHaveLength(2)
    expect(bottom.get('button').text()).toContain('Cuenta')
    expect(wrapper.get('[data-testid="rail-user"]').text()).toContain('Cuenta')

    // firmas de berserk retiradas: sin slab CTA, sin glow, sin indicadores
    expect(wrapper.find('[data-testid="cta-slab"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="cta-slab-mobile"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="upload-glow"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="nav-indicator"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="nav-indicator-desktop"]').exists()).toBe(false)
  })

  it('marks the active rail row with aria-current + amber active class, and moves it when the section changes', async () => {
    const wrapper = await mountApp()
    const rail = wrapper.get('[data-testid="rail-nav"]')

    // en /organize el enlace activo es el primero (índice 0)
    const activeOrganize = rail.get('a[aria-current="page"]')
    expect(activeOrganize.text()).toContain('Organizar')
    expect(activeOrganize.classes()).toContain('aria-[current=page]:text-accent')
    expect(rail.findAll('a[aria-current="page"]')).toHaveLength(1)

    await router.push({ name: 'history' })
    await nextTick()
    expect(rail.get('a[aria-current="page"]').text()).toContain('Historial')
    expect(rail.findAll('a[aria-current="page"]')).toHaveLength(1)
  })

  it('marks the account entry while in Settings, which hangs from it', async () => {
    const wrapper = await mountApp()
    await router.push({ name: 'settings' })
    await flushPromises()
    expect(wrapper.get('[data-testid="rail-user"]').attributes('aria-current')).toBe('page')
    expect(wrapper.get('[data-testid="bottom-nav"] button').attributes('aria-current')).toBe('page')
  })

  // la píldora es UNA para toda la barra y viaja al item activo: su
  // desplazamiento es la posición del item (100% = un item)
  // el marco ocupa la caja de lo fijo y la barra inferior va EN SU FLUJO,
  // justo tras el <main>: el scroller acaba donde empieza la barra, así que la
  // barra de acciones de un paso se apoya en ella sin depender de dvh
  it('frames the app on the fixed box, with the bottom nav in the flow right after the scroller', async () => {
    const wrapper = await mountApp()
    const bottom = wrapper.get('[data-testid="bottom-nav"]')
    const frame = bottom.element.closest('.inset-0')
    expect(frame?.classList.contains('fixed')).toBe(true)
    expect(bottom.classes()).not.toContain('fixed')
    expect(bottom.element.previousElementSibling?.tagName).toBe('MAIN')
  })

  it('moves the pill of the mobile bottom nav to the item of the current route', async () => {
    const wrapper = await mountApp()
    const bottom = wrapper.get('[data-testid="bottom-nav"]')
    const shift = () =>
      (bottom.get('[data-au-bottom-nav-indicator]').element as HTMLElement).style.getPropertyValue('--au-nav-shift')

    const activeLink = bottom.get('a[aria-current="page"]')
    expect(activeLink.text()).toContain('Organizar')
    expect(shift()).toBe('0%')

    await router.push({ name: 'history' })
    await nextTick()
    const nowActive = bottom.get('a[aria-current="page"]')
    expect(nowActive.text()).toContain('Historial')
    expect(shift()).toBe('100%')
  })

  it('shows the uploads badge on the Organize item (rail n/total + mobile dot) while uploads are active (uploads store contract)', async () => {
    const wrapper = await mountApp()
    expect(wrapper.find('[data-au-nav-badge]').exists()).toBe(false)
    expect(wrapper.find('[data-au-bottom-nav-badge]').exists()).toBe(false)

    const uploads = useUploadsStore()
    uploads.active = true
    uploads.done = 3
    uploads.total = 12
    await nextTick()

    const badge = wrapper.get('[data-testid="rail-nav"] [data-au-nav-badge]')
    expect(badge.text()).toBe('3/12')
    expect(badge.element.closest('a')?.textContent).toContain('Organizar')
    const dot = wrapper.get('[data-testid="bottom-nav"] [data-au-bottom-nav-badge]')
    expect(dot.element.closest('a')?.textContent).toContain('Organizar, subidas en curso')
  })

  it('shows the active-job band away from Organize while a job runs, and taps through to it (jobs store contract)', async () => {
    const wrapper = await mountApp()
    await router.push({ name: 'history' })
    await flushPromises()
    expect(wrapper.find('[data-testid="active-job-band"]').exists()).toBe(false)

    const jobs = useJobsStore()
    jobs.activeJob = runningJob
    await nextTick()

    const band = wrapper.get('[data-testid="active-job-band"]')
    expect(band.text()).toContain('12/40')

    await band.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('organize')
    // en Organizar lo cuenta el propio asistente
    expect(wrapper.find('[data-testid="active-job-band"]').exists()).toBe(false)
  })

  it('old /upload links land on Organize, where uploading now lives', async () => {
    await mountApp()
    await router.push('/upload')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('organize')
  })

  it('renders stub views with their i18n title on every section', async () => {
    const wrapper = await mountApp()
    for (const [name, title] of [
      ['organize', 'Organizar'],
      ['history', 'Historial'],
      ['settings', 'Ajustes'],
    ] as const) {
      await router.push({ name })
      await flushPromises()
      expect(wrapper.get('main h1').text()).toBe(title)
    }
  })
})
