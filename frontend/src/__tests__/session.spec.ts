import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import App from '@/App.vue'
import { api } from '@/api/client'
import { createI18nInstance } from '@/i18n'
import { router } from '@/router'

// el resto de la API no contesta nunca, salvo /settings: caducó la sesión
function serve(me: { enabled: boolean; user: string | null }, redirect: string | null = null) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url.endsWith('/auth/me')) {
        return Promise.resolve(new Response(JSON.stringify(me), { status: 200 }))
      }
      if (url.endsWith('/auth/logout')) {
        return Promise.resolve(new Response(JSON.stringify({ redirect }), { status: 200 }))
      }
      if (url.endsWith('/probe')) {
        return Promise.resolve(new Response(JSON.stringify({ detail: 'not_authenticated' }), { status: 401 }))
      }
      return new Promise<Response>(() => {})
    }),
  )
}

async function mountApp() {
  const pinia = createPinia()
  setActivePinia(pinia)
  await router.push('/')
  await router.isReady()
  return mount(App, { global: { plugins: [pinia, router, createI18nInstance()] } })
}

describe('session gate', () => {
  beforeEach(() => {
    document.title = ''
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('never shows the app while the session is unknown', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const wrapper = await mountApp()
    expect(wrapper.find('[data-testid="rail-nav"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows only the SSO login without a session', async () => {
    serve({ enabled: true, user: null })
    const wrapper = await mountApp()
    await flushPromises()
    expect(wrapper.get('a[href="/api/v1/auth/login"]').text()).toContain('SSO')
    expect(wrapper.find('[data-testid="rail-nav"]').exists()).toBe(false)
    expect(document.title).toBe('Login | Reorganizer')
    wrapper.unmount()
  })

  it('opens the app and names the tab after the section', async () => {
    serve({ enabled: false, user: null })
    const wrapper = await mountApp()
    await flushPromises()
    expect(wrapper.find('[data-testid="rail-nav"]').exists()).toBe(true)
    expect(document.title).toBe('Organizar | Reorganizer')
    wrapper.unmount()
  })

  it('goes back to the login when a request answers 401', async () => {
    serve({ enabled: true, user: 'ana' })
    const wrapper = await mountApp()
    await flushPromises()
    await api('/probe').catch(() => {})
    await flushPromises()
    expect(wrapper.find('a[href="/api/v1/auth/login"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('logs out from the rail and lands on the login', async () => {
    serve({ enabled: true, user: 'ana' })
    const wrapper = await mountApp()
    await flushPromises()
    await wrapper.get('[data-testid="rail-logout"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('a[href="/api/v1/auth/login"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('goes on to close the provider session when the server says where', async () => {
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
    serve({ enabled: true, user: 'ana' }, 'https://sso.example.com/logout')
    const wrapper = await mountApp()
    await flushPromises()
    await wrapper.get('[data-testid="rail-logout"]').trigger('click')
    await flushPromises()
    expect(assign).toHaveBeenCalledWith('https://sso.example.com/logout')
    expect(wrapper.find('a[href="/api/v1/auth/login"]').exists()).toBe(false)
    assign.mockRestore()
    wrapper.unmount()
  })
})
