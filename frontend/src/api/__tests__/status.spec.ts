import { afterEach, describe, expect, it, vi } from 'vitest'

import { fetchSystemHealth } from '@/api/status'

describe('api/status', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('loads deployed version and storage from the health endpoint', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        status: 'ok',
        version: '2026.12.5',
        storage: { free_bytes: 10, total_bytes: 20 },
      }), { status: 200 }),
    ))

    await expect(fetchSystemHealth()).resolves.toEqual({
      status: 'ok',
      version: '2026.12.5',
      storage: { free_bytes: 10, total_bytes: 20 },
    })
  })
})
