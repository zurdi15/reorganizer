import { afterEach, describe, expect, it, vi } from 'vitest'

import { registerUploadBackgroundSync } from '@/lib/backgroundUploads'

describe('background upload registration', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('registers the upload sync tag when the service worker exposes Background Sync', async () => {
    const register = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', {
      serviceWorker: { ready: Promise.resolve({ sync: { register } }) },
    })

    await registerUploadBackgroundSync()

    expect(register).toHaveBeenCalledWith('reorganizer-uploads')
  })

  it('silently falls back when Background Sync is unavailable', async () => {
    vi.stubGlobal('navigator', { serviceWorker: { ready: Promise.resolve({}) } })

    await expect(registerUploadBackgroundSync()).resolves.toBeUndefined()
  })
})
