// Lo que el navegador guarda de cada subida sin terminar: SOLO sus datos
// (nombre, tamaño, fecha y su sesión en el servidor), nunca el archivo.
//
// Guardar el File en IndexedDB copia sus bytes al almacenamiento del sitio:
// en un móvil, decenas de GB que no se ven en ningún sitio (llegó a 85 GB).
// Sin el archivo no se puede seguir solo tras cerrar la app, pero sí al
// volver a elegirlo: se reconoce por nombre y tamaño y retoma su sesión del
// servidor desde lo ya recibido, sin volver a subir esos bytes.
import type { UploadKind } from '@/stores/uploads'

export interface PersistedUpload {
  id: number
  name: string
  size: number
  lastModified: number
  kind: UploadKind
  // sesión por trozos en el servidor, si llegó a abrirse
  uploadId?: string
  received?: number
  updatedAt: number
}

const DB_NAME = 'reorganizer-uploads'
const STORE_NAME = 'uploads'

// las bases de antes: guardaban el File entero de cada subida en cola y los
// trozos que fallaban por la red. Se borran enteras al arrancar: es lo único
// que de verdad devuelve ese espacio al móvil.
const LEGACY_DATABASES = ['reorganizer', 'reorganizer-upload-background']

// el servidor barre las sesiones a medias en un día; la lista de lo que no
// terminó se guarda algo más, por si se vuelve a por ello al cabo de unos días
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

let dbPromise: Promise<IDBDatabase | undefined> | undefined

function openDb(): Promise<IDBDatabase | undefined> {
  if (dbPromise) return dbPromise
  if (typeof indexedDB === 'undefined') return Promise.resolve(undefined)

  dbPromise = new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(undefined)
  })
  return dbPromise
}

export function dropLegacyStorage(): void {
  if (typeof indexedDB === 'undefined') return
  // si otra pestaña o el service worker viejo aún la tienen abierta, el
  // borrado espera a que la suelten: nada que hacer aquí mientras tanto
  for (const name of LEGACY_DATABASES) indexedDB.deleteDatabase(name)
}

export async function loadPersistedUploads(): Promise<PersistedUpload[]> {
  const db = await openDb()
  if (!db) return []
  return new Promise((resolve) => {
    const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll()
    request.onsuccess = () => {
      const now = Date.now()
      const all = request.result as PersistedUpload[]
      const fresh = all.filter((record) => now - record.updatedAt < MAX_AGE_MS)
      if (fresh.length < all.length) {
        const store = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME)
        for (const record of all) if (!fresh.includes(record)) store.delete(record.id)
      }
      resolve(fresh)
    }
    request.onerror = () => resolve([])
  })
}

export async function persistUpload(upload: PersistedUpload): Promise<void> {
  const db = await openDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    const request = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).put(upload)
    request.onsuccess = () => resolve()
    request.onerror = () => resolve()
  })
}

export async function removePersistedUpload(id: number): Promise<void> {
  const db = await openDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    const request = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete(id)
    request.onsuccess = () => resolve()
    request.onerror = () => resolve()
  })
}
