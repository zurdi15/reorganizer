// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { formatRelativeDate } from '../format'

describe('formatRelativeDate', () => {
  const now = new Date('2026-08-13T12:00:00Z')

  it('renders recent past in relative units (es)', () => {
    expect(formatRelativeDate('2026-08-13T11:59:30Z', 'es', now)).toContain('30')
    expect(formatRelativeDate('2026-08-13T11:57:00Z', 'es', now)).toBe('hace 3 minutos')
    expect(formatRelativeDate('2026-08-13T09:00:00Z', 'es', now)).toBe('hace 3 horas')
    expect(formatRelativeDate('2026-08-12T12:00:00Z', 'es', now)).toBe('ayer')
  })

  it('renders in the requested locale', () => {
    expect(formatRelativeDate('2026-08-12T12:00:00Z', 'en', now)).toBe('yesterday')
  })

  it('falls back to an absolute local date beyond a week (relative loses utility)', () => {
    const out = formatRelativeDate('2026-07-01T12:00:00Z', 'es', now)
    expect(out).toContain('2026')
    expect(out).not.toContain('hace')
  })

  it('degrades to a dash for invalid dates', () => {
    expect(formatRelativeDate('not-a-date', 'es', now)).toBe('—')
  })
})
