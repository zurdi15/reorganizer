// Lo que el navegador guarda de la cola de subidas: solo datos, nunca el
// archivo (guardarlo llegó a ocupar 85 GB en un móvil). Lo que no terminó se
// lista al volver y sigue donde iba al añadirlo de nuevo.
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { OfflineError } from '@/api/client'
import type { PersistedUpload } from '@/lib/uploadPersistence'
import { useUploadsStore } from '@/stores/uploads'

const persistence = vi.hoisted(() => ({
  saved: [] as PersistedUpload[],
  persistUpload: vi.fn(async (_record: unknown) => {}),
  removePersistedUpload: vi.fn(async (_id: number) => {}),
  dropLegacyStorage: vi.fn(),
}))

vi.mock('@/lib/uploadPersistence', () => ({
  loadPersistedUploads: vi.fn(async () => persistence.saved),
  persistUpload: persistence.persistUpload,
  removePersistedUpload: persistence.removePersistedUpload,
  dropLegacyStorage: persistence.dropLegacyStorage,
}))

type Resume = { uploadId?: string; received?: number }
const api = vi.hoisted(() => ({
  calls: [] as Array<{ file: File; resume?: Resume; reject: (error: unknown) => void }>,
  deleteSession: vi.fn(),
}))

vi.mock('@/api/uploads', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/uploads')>()
  return {
    ...actual,
    deleteSession: api.deleteSession,
    uploadFile: vi.fn((file: File, opts: { resume?: Resume } = {}) => {
      let reject!: (error: unknown) => void
      const promise = new Promise((_, rej) => {
        reject = rej
      })
      api.calls.push({ file, resume: opts.resume ? { ...opts.resume } : undefined, reject })
      return { promise, abort: () => reject(new actual.UploadAbortError()) }
    }),
  }
})

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

function video(name: string, size: number) {
  return new File([new Uint8Array(size)], name, { type: 'video/mp4', lastModified: 1 })
}

async function freshStore() {
  setActivePinia(createPinia())
  const store = useUploadsStore()
  await flush()
  return store
}

describe('upload persistence', () => {
  beforeEach(() => {
    persistence.saved = []
    persistence.persistUpload.mockClear()
    persistence.removePersistedUpload.mockClear()
    persistence.dropLegacyStorage.mockClear()
    api.calls.length = 0
    api.deleteSession.mockClear()
  })

  it('never hands the file itself to the browser storage', async () => {
    const store = await freshStore()
    store.enqueue([video('VID_0001.mp4', 10), video('VID_0002.mp4', 10), video('VID_0003.mp4', 10)])
    await flush()

    expect(persistence.persistUpload).toHaveBeenCalled()
    for (const [record] of persistence.persistUpload.mock.calls) {
      expect(record).not.toHaveProperty('file')
      expect(Object.values(record as object).some((value) => value instanceof Blob)).toBe(false)
    }
  })

  it('drops the old databases that kept whole files', async () => {
    await freshStore()
    expect(persistence.dropLegacyStorage).toHaveBeenCalled()
  })

  it('lists what did not finish, and picking the same file again resumes its server session', async () => {
    persistence.saved = [
      { id: 7, name: 'VID_0001.mp4', size: 10, lastModified: 1, kind: 'video', uploadId: 'abc', received: 4, updatedAt: Date.now() },
      { id: 8, name: 'VID_0002.mp4', size: 10, lastModified: 1, kind: 'video', updatedAt: Date.now() },
    ]
    const store = await freshStore()
    // no vuelve a la cola solo: sin el archivo no hay nada que subir
    expect(store.items).toHaveLength(0)
    expect(store.interrupted.map((record) => record.name)).toEqual(['VID_0001.mp4', 'VID_0002.mp4'])

    store.enqueue([video('VID_0001.mp4', 10)])
    expect(api.calls[0].resume).toEqual({ uploadId: 'abc', received: 4 })
    expect(store.items[0].progress).toBeCloseTo(0.4)
    expect(store.interrupted.map((record) => record.name)).toEqual(['VID_0002.mp4'])
    expect(persistence.removePersistedUpload).toHaveBeenCalledWith(7)
    // un id nuevo que no pisa los guardados
    expect(store.items[0].id).toBeGreaterThan(8)
  })

  it('a different file with the same name does not take over the session', async () => {
    persistence.saved = [
      { id: 7, name: 'VID_0001.mp4', size: 10, lastModified: 1, kind: 'video', uploadId: 'abc', received: 4, updatedAt: Date.now() },
    ]
    const store = await freshStore()
    store.enqueue([video('VID_0001.mp4', 11)])
    expect(api.calls[0].resume).toEqual({})
    expect(store.interrupted).toHaveLength(1)
  })

  it('discarding frees the half-uploaded bytes on the server', async () => {
    persistence.saved = [
      { id: 7, name: 'VID_0001.mp4', size: 10, lastModified: 1, kind: 'video', uploadId: 'abc', received: 4, updatedAt: Date.now() },
      { id: 8, name: 'VID_0002.mp4', size: 10, lastModified: 1, kind: 'video', updatedAt: Date.now() },
    ]
    const store = await freshStore()
    store.discardInterrupted()
    expect(api.deleteSession).toHaveBeenCalledWith('abc')
    expect(api.deleteSession).toHaveBeenCalledTimes(1)
    expect(persistence.removePersistedUpload).toHaveBeenCalledWith(7)
    expect(persistence.removePersistedUpload).toHaveBeenCalledWith(8)
    expect(store.interrupted).toEqual([])
  })

  it('picks up again by itself when the connection comes back', async () => {
    const store = await freshStore()
    store.enqueue([video('VID_0001.mp4', 10)])
    api.calls[0].reject(new OfflineError())
    await flush()
    expect(store.items[0].status).toBe('error')

    window.dispatchEvent(new Event('online'))
    expect(store.items[0].status).toBe('uploading')
    expect(api.calls).toHaveLength(2)
  })
})
