/// <reference lib="webworker" />

// Service worker: solo el shell precacheado (la app abre sin red). Las
// subidas NO pasan por aquí. Antes subía en segundo plano con la app cerrada,
// y para eso guardaba en IndexedDB el archivo entero de cada subida en cola y
// cada trozo que fallaba por la red: en un móvil, decenas de GB invisibles.
// Ahora la página sigue sola cuando vuelve la conexión y, si se cerró, al
// volver a elegir el archivo (ver lib/uploadPersistence).
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<unknown>
}

// las bases de la subida en segundo plano: se borran enteras al activarse
// esta versión (la página también lo hace al arrancar; lo que llegue antes)
const LEGACY_DATABASES = ['reorganizer', 'reorganizer-upload-background']

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

// sin esto una versión nueva se queda esperando a que se cierren todas las
// pestañas, y la app instalada en el móvil puede tardar días en enterarse
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting()
})

self.addEventListener('activate', () => {
  for (const name of LEGACY_DATABASES) self.indexedDB.deleteDatabase(name)
})
