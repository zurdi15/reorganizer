import type { AuChipTone } from 'audhumla'

// El lenguaje de color de Reorganizer en las pills: foto↔ámbar (accent),
// vídeo↔cobalto (accent-2), unknown y error en danger, ok en verde, neutral
// para el resto (contadores, estados intermedios). `cobalt` es el alias para
// estados que no son «vídeo» (job en curso en el historial).
export type BadgeVariant = 'photo' | 'video' | 'unknown' | 'ok' | 'error' | 'neutral' | 'cobalt'

export const BADGE_TONES: Record<BadgeVariant, AuChipTone> = {
  photo: 'accent',
  video: 'accent-2',
  cobalt: 'accent-2',
  unknown: 'danger',
  error: 'danger',
  ok: 'success',
  neutral: 'neutral',
}
