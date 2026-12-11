import { defineStore } from 'pinia'
import { ref } from 'vue'

import { api, onUnauthorized } from '@/api/client'

export const SSO_LOGIN_URL = '/api/v1/auth/login'

export const useSessionStore = defineStore('session', () => {
  // 'checking' hasta saber si hay sesión: mientras tanto no se pinta la app,
  // que si no asoma un instante antes del login
  const status = ref<'checking' | 'signed-out' | 'ready'>('checking')
  const user = ref<string | null>(null)

  async function check() {
    // una sesión que caduca con la app abierta lleva al login, no a toasts
    onUnauthorized(() => {
      user.value = null
      status.value = 'signed-out'
    })
    try {
      const session = await api<{ enabled: boolean; user: string | null }>('/auth/me')
      user.value = session.user
      status.value = session.enabled && !session.user ? 'signed-out' : 'ready'
    } catch {
      // sin red el shell precacheado tiene que abrir igual; si falta sesión,
      // la primera llamada que llegue al servidor responderá 401
      status.value = 'ready'
    }
  }

  async function logout() {
    const { redirect } = await api<{ redirect: string | null }>('/auth/logout', { method: 'POST' })
    user.value = null
    if (redirect) {
      // a cerrar la sesión del proveedor, que nos devuelve aquí; mientras,
      // spinner y no un login que va a desaparecer
      status.value = 'checking'
      window.location.assign(redirect)
      return
    }
    status.value = 'signed-out'
  }

  return { status, user, check, logout }
})
