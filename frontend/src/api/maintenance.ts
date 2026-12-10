// Utilidades de mantenimiento de la biblioteca: los .LRF de DJI que se
// organizaron antes de que Reorganizer dejara de guardarlos.
import { api } from './client'
import type { LrfDeleteResult, LrfScan } from '@/types/api'

// recorre la biblioteca entera: unos segundos en una de decenas de miles de archivos
export function scanLrf(): Promise<LrfScan> {
  return api<LrfScan>('/maintenance/lrf')
}

// el server vuelve a buscar y borra lo que toca en ese momento: los que están
// junto a su vídeo y, si se pide, también los sueltos. 409 maintenance_busy
// si ya hay un borrado en marcha.
export function deleteLrf(includeOrphans: boolean): Promise<LrfDeleteResult> {
  return api<LrfDeleteResult>('/maintenance/lrf/delete', {
    method: 'POST',
    body: { include_orphans: includeOrphans },
  })
}
