import { describe, expect, it } from 'vitest'

import { sidecarTags } from '../sidecars'

describe('sidecarTags', () => {
  it('names sidecars by their extension, once each, from names or relative paths', () => {
    expect(sidecarTags(['DJI_0001.LRF'])).toBe('LRF')
    expect(sidecarTags(['dron.2024/DJI_0001.lrf', 'dron.2024/DJI_0001.LRF'])).toBe('LRF')
  })

  it('is empty when there is nothing to carry', () => {
    expect(sidecarTags(undefined)).toBe('')
    expect(sidecarTags(null)).toBe('')
    expect(sidecarTags([])).toBe('')
  })
})
