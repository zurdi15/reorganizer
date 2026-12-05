export interface PersistedUpload {
  id: number
  file: File
  name: string
  size: number
  kind: 'image' | 'video' | 'other'
  status: 'queued' | 'uploading' | 'error'
  progress: number
  errorSlug?: string
  batch: number
  uploadId?: string
  received?: number
}

const DB_NAME = 'reorganizer'
const STORE_NAME = 'uploads'
const DB_VERSION = 1

let dbPromise: Promise<IDBDatabase | undefined> | undefined

function openDb(): Promise<IDBDatabase | undefined> {
  if (dbPromise) return dbPromise
  if (typeof indexedDB === 'undefined') return Promise.resolve(undefined)

  dbPromise = new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(undefined)
  })
  return dbPromise
}

export async function loadPersistedUploads(): Promise<PersistedUpload[]> {
  const db = await openDb()
  if (!db) return []
  return new Promise((resolve) => {
    const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll()
    request.onsuccess = () => resolve(request.result as PersistedUpload[])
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
