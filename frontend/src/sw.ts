/// <reference lib="webworker" />

import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<unknown>
}

const QUEUE_DB = 'reorganizer-upload-background'
const QUEUE_STORE = 'requests'
const SYNC_TAG = 'reorganizer-uploads'
const UPLOAD_PATH = /^\/api\/v1\/uploads\/session\/[^/]+$/
const UPLOAD_DB = 'reorganizer'
const UPLOAD_STORE = 'uploads'
const CHUNK_SIZE = 8 * 1024 * 1024
const activeUploads = new Map<number, AbortController>()

interface BackgroundSyncEvent extends ExtendableEvent {
  tag: string
}

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

interface QueuedRequest {
  id?: number
  url: string
  method: string
  headers: [string, string][]
  body: ArrayBuffer
}

interface UploadRecord {
  id: number
  file: File
  size: number
  status: 'queued' | 'uploading' | 'error'
  errorSlug?: string
  uploadId?: string
  received?: number
}

function openUploadDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(UPLOAD_DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(UPLOAD_STORE, { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function updateUpload(record: UploadRecord) {
  const db = await openUploadDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(UPLOAD_STORE, 'readwrite')
    tx.objectStore(UPLOAD_STORE).put(record)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

async function removeUpload(id: number) {
  const db = await openUploadDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(UPLOAD_STORE, 'readwrite')
    tx.objectStore(UPLOAD_STORE).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

async function pendingUploads(): Promise<UploadRecord[]> {
  const db = await openUploadDb()
  return new Promise((resolve, reject) => {
    const request = db.transaction(UPLOAD_STORE, 'readonly').objectStore(UPLOAD_STORE).getAll()
    request.onsuccess = () => resolve((request.result as UploadRecord[]).filter(
      (record) => record.status === 'queued' || record.status === 'uploading' ||
        record.errorSlug === 'offline',
    ))
    request.onerror = () => reject(request.error)
  })
}

async function jsonResponse(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>
}

async function uploadInBackground(record: UploadRecord) {
  const controller = new AbortController()
  activeUploads.set(record.id, controller)
  const signal = controller.signal
  const request = (input: RequestInfo | URL, init: RequestInit = {}) =>
    fetch(input, { ...init, signal })
  self.clients.matchAll().then((clients) => clients.forEach((client) =>
    client.postMessage({ type: 'background-upload-state', state: 'running' }),
  ))
  let uploadId = record.uploadId
  let received = record.received ?? 0
  if (uploadId) {
    const current = await request(`/api/v1/uploads/session/${uploadId}`, { credentials: 'include' })
    if (current.status === 404) uploadId = undefined
    else if (!current.ok) throw new Error('upload session check failed')
    else received = Number((await jsonResponse(current)).received ?? 0)
  }
  if (!uploadId) {
    const opened = await request('/api/v1/uploads/session', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: record.file.name, total_size: record.file.size }),
    })
    if (!opened.ok) throw new Error('upload session open failed')
    const session = await jsonResponse(opened)
    uploadId = String(session.upload_id)
    received = Number(session.received ?? 0)
  }
  record.uploadId = uploadId
  record.received = received
  record.status = 'uploading'
  await updateUpload(record)

  while (received < record.file.size) {
    const response = await request(`/api/v1/uploads/session/${uploadId}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'X-Chunk-Offset': String(received) },
      body: record.file.slice(received, Math.min(received + CHUNK_SIZE, record.file.size)),
    })
    if (!response.ok) {
      const detail = await response.json().catch(() => ({})) as {
        detail?: { received?: number }
      }
      if (response.status === 409 && typeof detail.detail?.received === 'number') {
        received = detail.detail.received
        continue
      }
      throw new Error('background chunk failed')
    }
    received = Number((await jsonResponse(response)).received)
    record.received = received
    await updateUpload(record)
  }

  const completed = await request(`/api/v1/uploads/session/${uploadId}/complete`, {
    method: 'POST',
    credentials: 'include',
  })
  if (!completed.ok) throw new Error('background completion failed')
  await removeUpload(record.id)
  activeUploads.delete(record.id)
}

async function processUploads() {
  for (const record of await pendingUploads()) {
    if (!activeUploads.has(record.id)) await uploadInBackground(record)
  }
}

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'cancel-upload') return
  event.waitUntil((async () => {
    const id = Number(event.data.id)
    activeUploads.get(id)?.abort()
    activeUploads.delete(id)
    const records = await pendingUploads()
    const record = records.find((candidate) => candidate.id === id)
    if (record?.uploadId) {
      await fetch(`/api/v1/uploads/session/${record.uploadId}`, {
        method: 'DELETE',
        credentials: 'include',
      }).catch(() => undefined)
    }
    await removeUpload(id)
  })())
})

function openQueue(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(QUEUE_DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(QUEUE_STORE, {
      keyPath: 'id',
      autoIncrement: true,
    })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function queueRequest(request: Request) {
  const db = await openQueue()
  const body = await request.clone().arrayBuffer()
  const record: QueuedRequest = {
    url: request.url,
    method: request.method,
    headers: [...request.headers.entries()],
    body,
  }
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite')
    tx.objectStore(QUEUE_STORE).add(record)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

async function queuedRequests(): Promise<QueuedRequest[]> {
  const db = await openQueue()
  return new Promise((resolve, reject) => {
    const request = db.transaction(QUEUE_STORE, 'readonly').objectStore(QUEUE_STORE).getAll()
    request.onsuccess = () => resolve(request.result as QueuedRequest[])
    request.onerror = () => reject(request.error)
  })
}

async function removeQueuedRequest(id: number) {
  const db = await openQueue()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite')
    tx.objectStore(QUEUE_STORE).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'PUT' || !UPLOAD_PATH.test(url.pathname) ||
      request.headers.has('X-Upload-Background-Retry')) return

  event.respondWith((async () => {
    try {
      return await fetch(request)
    } catch {
      await queueRequest(request)
      try {
        const registration = self.registration as ServiceWorkerRegistration & {
          sync?: { register: (tag: string) => Promise<void> }
        }
        await registration.sync?.register(SYNC_TAG)
      } catch {
        // Background Sync is optional; the page's resumable retry remains the
        // fallback on Safari and browsers without a sync manager.
      }
      return new Response(null, { status: 503, statusText: 'Upload queued' })
    }
  })())
})

self.addEventListener('sync', (event) => {
  const syncEvent = event as BackgroundSyncEvent
  if (syncEvent.tag !== SYNC_TAG) return
  syncEvent.waitUntil((async () => {
    await self.clients.matchAll().then((clients) => clients.forEach((client) =>
      client.postMessage({ type: 'background-upload-state', state: 'running' }),
    ))
    await processUploads()
    for (const queued of await queuedRequests()) {
      const headers = new Headers(queued.headers)
      headers.set('X-Upload-Background-Retry', '1')
      try {
        const response = await fetch(queued.url, {
          method: queued.method,
          headers,
          body: queued.body,
          credentials: 'include',
        })
        if (response.ok || response.status >= 400) {
          await removeQueuedRequest(queued.id!)
        }
      } catch {
        throw new Error('upload background retry deferred')
      }
    }
    await self.clients.matchAll().then((clients) => clients.forEach((client) =>
      client.postMessage({ type: 'background-upload-state', state: 'idle' }),
    ))
  })().catch(async (error) => {
    await self.clients.matchAll().then((clients) => clients.forEach((client) =>
      client.postMessage({ type: 'background-upload-state', state: 'failed' }),
    ))
    throw error
  }))
})
