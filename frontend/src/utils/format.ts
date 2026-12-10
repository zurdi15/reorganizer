// Formateadores puros (testeables sin DOM): tamaños de archivo y fechas
// relativas. El locale llega por parámetro con default es — los consumidores
// de componentes pasan el locale activo de vue-i18n.

// bytes → texto humano en base 1024, un decimal solo cuando aporta
// (12.3 MB sí, 12.0 MB no). Techo en TB: nadie sube nada mayor.
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 'B'
  for (const next of units) {
    if (value < 1024) break
    value /= 1024
    unit = next
  }
  const rounded = Math.round(value * 10) / 10
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
  return `${text} ${unit}`
}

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
