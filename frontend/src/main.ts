import './styles/main.css'

import { useColorScheme } from 'audhumla'
import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from './App.vue'
import { i18n } from './i18n'
import { applyUpdateWhenIdle } from './lib/appUpdate'
import { router } from './router'
import { useUploadsStore } from './stores/uploads'
import { THEME_KEY } from './utils/uiPrefs'
import { registerSW } from 'virtual:pwa-register'

// el script inline de index.html ya puso data-scheme antes del primer paint
// (sin flash); esto aplica lo persistido, sincroniza el meta theme-color y
// sigue al SO en modo «sistema» mientras dura la sesión
useColorScheme({ storageKey: THEME_KEY })

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.use(i18n)

const updateApp = registerSW({
  immediate: true,
  onNeedRefresh() {
    const uploads = useUploadsStore()
    applyUpdateWhenIdle(
      () => uploads.active,
      () => void updateApp(true),
    )
  },
})

// esperar a que el router resuelva la ruta inicial antes de montar: sin
// esto, el primer frame pinta el shell sin vista hija y salta un reflow
// visible cuando la ruta llega un tick después
router.isReady().then(() => {
  app.mount('#app')
})
