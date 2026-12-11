<script setup lang="ts">
import { AuSpinner, AuToaster, provideAudhumlaLocale, useDocumentTitle } from 'audhumla'
import { computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { useWakeLock } from '@/composables/useWakeLock'
import { useWebSocket } from '@/composables/useWebSocket'
import { useSessionStore } from '@/stores/session'
import { useUploadsStore } from '@/stores/uploads'
import LoginView from '@/views/LoginView.vue'

const { connect, disconnect } = useWebSocket()
const session = useSessionStore()
const route = useRoute()

// los textos propios de Audhumla (cerrar, cancelar, buscar…) en el idioma vivo
const { locale, t } = useI18n()

const SECTIONS = ['organize', 'history', 'settings']
useDocumentTitle(() => {
  if (session.status === 'signed-out') return 'Login'
  const section = String(route.name)
  return session.status === 'ready' && SECTIONS.includes(section) ? t(`shell.nav.${section}`) : null
}, 'Reorganizer')
provideAudhumlaLocale(() => (locale.value === 'en' ? 'en' : 'es'))

// wake lock GLOBAL: la pantalla no se apaga mientras haya una subida en curso,
// estés en la vista que estés (las subidas siguen en background al navegar).
// Aquí, en App.vue (siempre montado), y no en UploadView, que se desmonta al
// cambiar de sección y soltaría el lock a media subida.
const uploads = useUploadsStore()
useWakeLock(computed(() => uploads.active))

onMounted(() => {
  if (session.status === 'checking') session.check()
})

// conexión WS a nivel de app: viva mientras haya sesión (push-only, el server
// manda state-sync al abrir). En tests no se auto-conecta: cada spec decide
// cuándo y con qué mock de WebSocket — nunca red real.
watch(
  () => session.status,
  (status) => {
    if (import.meta.env.MODE === 'test') return
    if (status === 'ready') {
      connect().catch(() => {
        // el primer intento puede fallar (server arrancando): el ciclo de
        // backoff del composable ya queda a cargo de reintentar
      })
    } else if (status === 'signed-out') {
      disconnect()
    }
  },
  { immediate: true },
)
</script>

<template>
  <div v-if="session.status === 'checking'" class="grid min-h-dvh place-items-center text-accent">
    <AuSpinner :label="t('common.loading')" size="2xl" />
  </div>
  <LoginView v-else-if="session.status === 'signed-out'" />
  <RouterView v-else />
  <AuToaster />
</template>
