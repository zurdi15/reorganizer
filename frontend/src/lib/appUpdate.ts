import { watch } from 'vue'

/**
 * Aplica una versión nueva (que recarga la página) en cuanto no haya subidas
 * en curso: recargar a media subida soltaría los archivos elegidos.
 */
export function applyUpdateWhenIdle(isBusy: () => boolean, apply: () => void): void {
  let applied = false
  const stop = watch(
    isBusy,
    (busy) => {
      if (busy || applied) return
      applied = true
      queueMicrotask(() => stop())
      apply()
    },
    { immediate: true, flush: 'sync' },
  )
}
