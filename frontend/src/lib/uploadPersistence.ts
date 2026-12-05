import type { UploadMetrics } from '@/api/uploads'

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
  updatedAt?: number
  metrics?: UploadMetrics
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
    request.onsuccess = () => {
      const now = Date.now()
      const records = (request.result as PersistedUpload[]).filter((record) => {
        const validFile = record.file instanceof Blob && record.file.size === record.size
        const fresh = !record.updatedAt || now - record.updatedAt < 30 * 24 * 60 * 60 * 1000
        return validFile && fresh && record.status !== ('done' as PersistedUpload['status'])
      })
      const stale = (request.result as PersistedUpload[]).filter((record) => !records.includes(record))
      if (stale.length > 0) {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        stale.forEach((record) => tx.objectStore(STORE_NAME).delete(record.id))
      }
      resolve(records)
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
