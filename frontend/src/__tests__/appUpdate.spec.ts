import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { applyUpdateWhenIdle } from '@/lib/appUpdate'

describe('applyUpdateWhenIdle', () => {
  it('applies at once when nothing is uploading', () => {
    const apply = vi.fn()
    applyUpdateWhenIdle(() => false, apply)
    expect(apply).toHaveBeenCalledOnce()
  })

  it('waits for the uploads to finish, and applies only once', () => {
    const busy = ref(true)
    const apply = vi.fn()
    applyUpdateWhenIdle(() => busy.value, apply)
    expect(apply).not.toHaveBeenCalled()
    busy.value = false
    busy.value = true
    busy.value = false
    expect(apply).toHaveBeenCalledOnce()
  })
})
