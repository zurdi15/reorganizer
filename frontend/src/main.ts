import './styles/main.css'

import { useColorScheme } from 'audhumla'
import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from './App.vue'
import { i18n } from './i18n'
import { router } from './router'
import { THEME_KEY } from './utils/uiPrefs'
import { registerSW } from 'virtual:pwa-register'

registerSW({ immediate: true })

// el script inline de index.html ya puso data-scheme antes del primer paint
// (sin flash); esto aplica lo persistido, sincroniza el meta theme-color y
// sigue al SO en modo «sistema» mientras dura la sesión
useColorScheme({ storageKey: THEME_KEY })

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.use(i18n)

// esperar a que el router resuelva la ruta inicial antes de montar: sin
// esto, el primer frame pinta el shell sin vista hija y salta un reflow
// visible cuando la ruta llega un tick después
router.isReady().then(() => {
  app.mount('#app')
})
