import type { AuChipTone } from 'audhumla'

// El lenguaje de color de Reorganizer en las pills: foto↔ámbar (accent),
// vídeo↔cobalto, unknown y error en danger, ok en verde, neutral para el
// resto (contadores, estados intermedios). El cobalto va por `info`, que en el
// tema reorganizer de Audhumla ES el cobalto (accent-2). `cobalt` es el alias
// para estados que no son «vídeo» (job en curso en el historial).
export type BadgeVariant = 'photo' | 'video' | 'unknown' | 'ok' | 'error' | 'neutral' | 'cobalt'

export const BADGE_TONES: Record<BadgeVariant, AuChipTone> = {
  photo: 'accent',
  video: 'info',
  cobalt: 'info',
  unknown: 'danger',
  error: 'danger',
  ok: 'success',
  neutral: 'neutral',
}
