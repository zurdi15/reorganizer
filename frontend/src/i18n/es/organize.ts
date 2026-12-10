// Dominio Organizar (fase 10: grid del input + sheet de detalle; la oleada
// 4 añade destino, plan y progreso). Los mensajes con `|` usan la
// pluralización de vue-i18n: t(clave, n) elige la forma y rellena {n}.
export const organize = {
  title: 'Organizar',
  refresh: 'Actualizar',
  steps: {
    label: 'Pasos para organizar',
    files: 'Archivos',
    destination: 'Destino',
    review: 'Revisar',
    organize: 'Organizar',
  },
  files: {
    intro: 'Sube fotos y vídeos a la bandeja, o sigue con los que ya hay.',
    inbox: 'En la bandeja',
    next: 'Elegir destino',
  },
  destination: {
    intro: 'Elige la carpeta de destino. Dentro, cada archivo irá a la subcarpeta de su regla.',
    explain: 'Irán a {path}/ y, dentro, a la subcarpeta de su regla.',
    back: 'Atrás',
    next: 'Previsualizar',
    waitingUploads: 'Esperando a que terminen las subidas ({done}/{total})',
  },
  review: {
    summary: 'sin archivos → {path}/ | 1 archivo → {path}/ | {n} archivos → {path}/',
    options: 'Cómo organizarlos',
    // resumen plegado de las opciones: «Mover · renombrar duplicados»
    optionsSummary: '{mode} · {strategy}',
    summaryMode: { move: 'Mover', copy: 'Copiar' },
    summaryStrategy: {
      rename: 'renombrar duplicados',
      skip: 'saltar duplicados',
      overwrite: 'sobrescribir duplicados',
    },
    defaults: 'Por defecto',
    customized: 'Solo esta vez',
    defaultsHint: 'Lo que cambies aquí vale solo para esta organización. Los valores por defecto están en Ajustes.',
    groups: 'Dónde irá cada archivo',
    back: 'Atrás',
    modeHint: {
      move: 'Los archivos salen de la bandeja.',
      copy: 'Los archivos se copian y siguen también en la bandeja.',
    },
    strategyHint: {
      rename: 'Si el nombre ya existe en el destino, se guarda como «nombre (1)».',
      skip: 'Si el nombre ya existe en el destino, ese archivo no se toca.',
      overwrite: 'Si el nombre ya existe en el destino, se reemplaza.',
    },
  },
  fileCount: 'sin archivos | 1 archivo | {n} archivos',
  // resumen por kind en la cabecera (badges)
  summaryPhotos: '0 fotos | 1 foto | {n} fotos',
  summaryVideos: '0 vídeos | 1 vídeo | {n} vídeos',
  summaryUnknown: '0 sin clasificar | 1 sin clasificar | {n} sin clasificar',
  // strip de aviso sobre la grid: el fallback _unknown/ es literal (nombre
  // real de la carpeta), no se traduce
  unknownStrip:
    'Sin avisos | 1 archivo sin clasificar irá a _unknown/ al organizar | {n} archivos sin clasificar irán a _unknown/ al organizar',
  // fila bajo la grid mientras el scroll infinito trae la siguiente página
  loadingMore: 'Cargando más…',
  kinds: {
    photo: 'Foto',
    video: 'Vídeo',
    unknown: 'Sin clasificar',
  },
  // acompañantes de un vídeo (el .LRF de los DJI): no se guardan
  sidecars: {
    // trozo del aria-label de la celda
    with: 'con {tags}',
    // el clip de las filas del plan
    discarded: 'su {tags} se descarta',
    heading: 'Copia en baja resolución',
    hint: 'No se guarda: al organizar moviendo, se borra de la bandeja con el vídeo.',
    deleteToo: 'También se borrará {names}. | También se borrarán {names}.',
  },
  // sheet de detalle de archivo
  sheet: {
    title: 'Archivo',
    probing: 'Leyendo metadatos…',
    mediaType: 'Tipo',
    orientation: 'Orientación',
    takenAt: 'Capturado',
    camera: 'Cámara',
    rule: 'Regla',
    noRule: 'Sin regla → _unknown/',
    delete: 'Borrar de la bandeja',
    deleteWarning: 'Se borrará del disco. Esto no se puede deshacer.',
    deleteConfirm: 'Confirmar borrado',
    deleted: 'Archivo borrado de la bandeja.',
  },
  // etapa compose: path builder por segmentos
  builder: {
    title: 'Destino',
    fieldLabel: 'Añadir carpeta…',
    fieldHint: 'Enter confirma; / encadena segmentos. Las carpetas nuevas se crean al organizar.',
    invalidSegment: 'Nombre de carpeta no válido.',
    up: 'Quitar el último segmento',
    removeSegment: 'Quitar {segment}',
    pathPreview: 'Ruta completa',
    suggestionsExif: 'EXIF',
    suggestionsRecent: 'Recientes',
  },
  // navegador del árbol de salida: lista visible de subcarpetas + creación
  tree: {
    root: 'Volver a la raíz',
    loading: 'Cargando carpetas…',
    empty: 'Sin subcarpetas aquí.',
    noMatches: 'Ninguna carpeta coincide.',
    newFolder: 'Nueva carpeta…',
    newFolderHint: 'Enter crea la carpeta; / encadena niveles.',
    willCreate: 'se creará',
    open: 'Abrir {name}',
  },
  // paso Revisar: dry-run + plan agrupado
  plan: {
    planning: 'Planificando…',
    planningProgress: '{scanned}/{total} analizados',
    itemsLoading: 'Cargando el plan…',
    empty: 'El plan no contiene archivos.',
    unknownWarning: 'Sin avisos | 1 archivo sin regla → _unknown/ | {n} archivos sin regla → _unknown/',
    collisionWarning:
      'Sin duplicados | 1 duplicado previsto → {strategy} | {n} duplicados previstos → {strategy}',
    rootGroup: './',
  },
  // opciones de la ejecución y el botón que la lanza (paso Revisar)
  confirm: {
    mode: 'Modo',
    modeMove: 'Mover',
    modeCopy: 'Copiar',
    strategy: 'Duplicados',
    strategyRename: 'Renombrar',
    strategySkip: 'Saltar',
    strategyOverwrite: 'Sobrescribir',
    replanning: 'Actualizando el plan…',
    commitMove: 'Mover 0 archivos | Mover 1 archivo | Mover {n} archivos',
    commitCopy: 'Copiar 0 archivos | Copiar 1 archivo | Copiar {n} archivos',
  },
  // etapa running + done: progreso en vivo y estado final
  progress: {
    title: 'Organizando',
    ok: '{n} ok',
    errors: '0 errores | 1 error | {n} errores',
    skipped: '0 saltados | 1 saltado | {n} saltados',
    log: 'Registro',
    cancel: 'Cancelar trabajo',
  },
  result: {
    title: 'Resultado',
    completed: 'Completado',
    completed_with_errors: 'Completado con errores',
    cancelled: 'Cancelado',
    failed: 'Falló',
    interrupted: 'Interrumpido',
    discarded: 'Descartado',
    summary: 'sin archivos organizados | 1 archivo organizado | {n} archivos organizados',
    immichPending: 'Avisando a Immich…',
    immichOk: 'Immich ok',
    immichFailed: 'Immich falló',
    immichSkipped: 'Immich omitido',
    toHistory: 'Ver en historial',
    organizeMore: 'Organizar más',
  },
} as const
