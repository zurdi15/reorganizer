// Formateadores puros (testeables sin DOM): fechas relativas. Tamaños,
// velocidades y duraciones vienen de Audhumla (formatBytes, formatRate,
// formatDuration). El locale llega por parámetro con default es — los consumidores
// de componentes pasan el locale activo de vue-i18n.

// fecha → relativo corto ("hace 3 min", "ayer") con Intl.RelativeTimeFormat;
// más de una semana → fecha absoluta local (el relativo pierde utilidad).
// `now` inyectable para tests deterministas.
export function formatRelativeDate(iso: string | Date, locale = 'es', now: Date = new Date()): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(date.getTime())) return '—'

  const diffMs = date.getTime() - now.getTime()
  const diffSec = Math.round(diffMs / 1000)
  const abs = Math.abs(diffSec)

  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  if (abs < 60) return rtf.format(Math.trunc(diffSec / 1), 'second')
  if (abs < 3600) return rtf.format(Math.trunc(diffSec / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.trunc(diffSec / 3600), 'hour')
  if (abs < 604800) return rtf.format(Math.trunc(diffSec / 86400), 'day')

  return date.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' })
}
