// Preferencias de UI puramente de cliente, sin backend — persisten en
// localStorage para sobrevivir a un refresco o una nueva sesión. Si
// localStorage no está disponible (modo privado agresivo, almacenamiento
// lleno) se degrada al default en memoria sin romper la app: leer/escribir
// la preferencia nunca debe tirar por sí sola. Patrón heredado de berserk.

// Tema: lo guarda y aplica useColorScheme de Audhumla con esta clave ('light',
// 'dark' o 'system'). Es la misma de siempre, así nadie pierde su elección; está
// duplicada a propósito en el script inline de index.html (que no puede
// importar este módulo) e indexHtmlTheme.spec.ts las mantiene en sincronía.
export const THEME_KEY = 'rg:theme'

// Idioma: es por defecto (instancia LAN familiar), en como alternativa.
// Local al dispositivo, igual que el tema.
export type LocalePref = 'es' | 'en'
const LOCALE_KEY = 'rg:lang'

export function getLocalePref(): LocalePref {
  try {
    const raw = localStorage.getItem(LOCALE_KEY)
    return raw === 'en' || raw === 'es' ? raw : 'es'
  } catch {
    return 'es'
  }
}

export function setLocalePref(locale: LocalePref): void {
  try {
    localStorage.setItem(LOCALE_KEY, locale)
  } catch {
    // sin persistencia: el idioma vive lo que la sesión de página
  }
}
