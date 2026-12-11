import { h, type FunctionalComponent } from 'vue'

// Set de iconos propio de Reorganizer (sustituye a las runas de berserk):
// SVG inline de 24×24, stroke consistente (currentColor, width 2, caps y
// joins redondeados, fill none). Cada icono es una lista de `d` de <path> —
// nunca markup crudo (nada de v-html): draw() los renderiza como nodos.
// Los círculos se expresan como pares de arcos para no necesitar <circle>.

const paths = {
  // flecha que sale por una puerta
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  // flecha que entra por una puerta
  login: ['M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4', 'M10 17l5-5-5-5', 'M15 12H3'],
  // marco + sol + montaña
  photo: [
    'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
    'M8.5 10.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
    'M21 15.5l-5-5L6.5 19',
  ],
  // cuerpo de cámara + lente saliente
  video: [
    'M3 7a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
    'M15 10l6-3v10l-6-3',
  ],
  // cuadricóptero: cuerpo central, brazos en X y rotores
  drone: [
    'M10 10h4v4h-4z',
    'M10 10L7.4 7.4M14 10l2.6-2.6M10 14l-2.6 2.6M14 14l2.6 2.6',
    'M5.5 8a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z',
    'M18.5 8a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z',
    'M5.5 21a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z',
    'M18.5 21a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z',
  ],
  // flecha hacia arriba sobre bandeja
  upload: ['M12 16V4', 'M6 10l6-6 6 6', 'M4 20h16'],
  folder: [
    'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  ],
  // carpeta abierta: centrada en la caja de 20 (2–22) como el resto de la
  // barra de navegación
  'folder-open': [
    'M3 18.5V7a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v1.3',
    'M3 18.5l2.6-7A2 2 0 0 1 7.5 10.3h14l-2.6 7a2 2 0 0 1-1.9 1.2H3z',
  ],
  check: ['M5 13l4 4L19 7'],
  // triángulo + exclamación
  warning: ['M12 3.5L2.5 20h19z', 'M12 10v4', 'M12 17.2v.01'],
  clock: ['M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z', 'M12 7v5l3 3'],
  // rueda dentada: contorno de 8 dientes (raíz r=6.3, punta r=8.6, arcos entre
  // ellos) + agujero central. Cabe en la caja de 20 (2–22) de la barra de
  // navegación; el de antes llegaba a 1.5–22.5 y se veía más grande
  gear: [
    'M10.37 5.91L10.65 3.51A8.6 8.6 0 0 1 13.35 3.51L13.63 5.91A6.3 6.3 0 0 1 15.15 6.54L17.05 5.04A8.6 8.6 0 0 1 18.96 6.95L17.46 8.85A6.3 6.3 0 0 1 18.09 10.37L20.49 10.65A8.6 8.6 0 0 1 20.49 13.35L18.09 13.63A6.3 6.3 0 0 1 17.46 15.15L18.96 17.05A8.6 8.6 0 0 1 17.05 18.96L15.15 17.46A6.3 6.3 0 0 1 13.63 18.09L13.35 20.49A8.6 8.6 0 0 1 10.65 20.49L10.37 18.09A6.3 6.3 0 0 1 8.85 17.46L6.95 18.96A8.6 8.6 0 0 1 5.04 17.05L6.54 15.15A6.3 6.3 0 0 1 5.91 13.63L3.51 13.35A8.6 8.6 0 0 1 3.51 10.65L5.91 10.37A6.3 6.3 0 0 1 6.54 8.85L5.04 6.95A8.6 8.6 0 0 1 6.95 5.04L8.85 6.54A6.3 6.3 0 0 1 10.37 5.91z',
    'M12 14.6a2.6 2.6 0 1 1 0-5.2 2.6 2.6 0 0 1 0 5.2z',
  ],
  // reloj con flecha hacia atrás: círculo r=9 centrado en (12,12) abierto
  // arriba a la izquierda, donde la flecha remata en esquina. El de antes
  // tenía el centro en (11.6,14.7) y se salía del lienzo por abajo
  history: ['M3 12a9 9 0 1 0 2.64-6.36L3 8.5', 'M3 3.5v5h5', 'M12 7.5V12l3 2'],
  'chevron-down': ['M6 9l6 6 6-6'],
  x: ['M6 6l12 12', 'M18 6L6 18'],
  pause: ['M9 5v14', 'M15 5v14'],
  play: ['M8 5.5v13l10-6.5z'],
  'arrow-left': ['M20 12H4', 'M11 5l-7 7 7 7'],
  'arrow-right': ['M4 12h16', 'M13 5l7 7-7 7'],
  // dos flechas circulares (recargar/reintentar)
  refresh: ['M20 5v4h-4', 'M19.4 9a8 8 0 1 0 .6 3'],
  // lista con una marca: los terminados que se quitan de la cola
  'list-done': ['M4 6h11', 'M4 12h11', 'M4 18h7', 'M15 18l2 2 4-4'],
  // clip: un archivo que va prendido a otro (el .LRF de un vídeo DJI)
  paperclip: [
    'M15.5 8v8.5a3.5 3.5 0 0 1-7 0V6a2.5 2.5 0 0 1 5 0v9.5a1 1 0 0 1-2 0V8',
  ],
  // documento genérico: hoja con esquina doblada
  file: [
    'M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z',
    'M14 3v4h4',
  ],
} as const

export type IconName = keyof typeof paths

// Cada icono como componente, que es lo que piden AuIcon, AuButton y
// AuEmptyState (`:icon`). Atributos explícitos y sin herencia automática: así
// el stroke-width y la clase de tamaño que pone AuIcon pisan los de aquí.
function draw(d: readonly string[]): FunctionalComponent {
  const icon: FunctionalComponent = (_, { attrs }) =>
    h(
      'svg',
      {
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'aria-hidden': 'true',
        ...attrs,
      },
      d.map((path) => h('path', { d: path })),
    )
  icon.inheritAttrs = false
  return icon
}

export const icons = Object.fromEntries(
  Object.entries(paths).map(([name, d]) => [name, draw(d)]),
) as Record<IconName, FunctionalComponent>
