// El .LRF que los DJI graban junto a cada vídeo es una copia en baja
// resolución: Reorganizer no lo guarda. Ni se sube (stores/uploads lo quita
// de la selección; el server lo rechaza igualmente), y el que llega a la
// bandeja por otra vía se anuncia en su vídeo y se borra con él al moverlo.
export function isNotStored(name: string): boolean {
  return /\.lrf$/i.test(name)
}

// Los acompañantes de un vídeo se nombran por su extensión, que es lo que el
// usuario reconoce: «LRF», no el nombre entero, que es el del vídeo otra vez.
export function sidecarTags(names: readonly string[] | null | undefined): string {
  const tags = new Set<string>()
  // nombres sueltos (bandeja) o rutas relativas (items de un job)
  for (const path of names ?? []) {
    const name = path.slice(path.lastIndexOf('/') + 1)
    const dot = name.lastIndexOf('.')
    if (dot > 0 && dot < name.length - 1) tags.add(name.slice(dot + 1).toUpperCase())
  }
  return [...tags].join(' · ')
}
