// Subidas: dentro del paso «Archivos» del asistente de Organizar. La cola
// vive en stores/uploads y sigue aunque cambies de pantalla.
export const upload = {
  title: 'Subidas',
  dropzone: {
    cta: 'Toca para elegir fotos y vídeos',
    hint: 'o arrastra archivos aquí',
    addMore: 'Añadir fotos y vídeos',
  },
  queue: {
    canceled: 'Cancelado',
    skipped: 'Ya estaba en la bandeja',
    localDuplicate: 'Selección duplicada',
    // métricas de una subida terminada: velocidad media y duración en una
    // línea, reintentos en la siguiente: en el móvil no se corta nada
    speed: '{speed} · {time}',
    // la fila que sube: lo subido de su total, y su ritmo con lo que le queda
    sent: '{done} de {total}',
    eta: 'quedan ~{time}',
    retries: 'sin reintentos | 1 reintento | {n} reintentos',
    show: 'Ver archivos',
  },
  summary: {
    uploading: '{n} subiendo',
    queued: '{n} en cola',
    done: '{n} subidos',
    skipped: '{n} ya estaban',
    errors: '{n} errores',
    progress: '{done} de {total}',
    // bajo la barra del lote: bytes resueltos, velocidad y lo que queda
    transferred: '{done} de {total}',
    eta: 'quedan ~{time}',
    keepOpen: 'Mantén la app abierta hasta que termine la subida.',
    paused: 'Subidas en pausa.',
    pause: 'Pausar',
    resume: 'Reanudar',
    // solo se enseña cuando cambia algo para el usuario (ver UploadPanel)
    background: {
      registered: 'Si se corta la conexión, se reintentará en segundo plano.',
      running: 'Subiendo en segundo plano.',
      failed: 'No hay subida en segundo plano en este navegador: mantén la app abierta.',
    },
    doneTitle: 'Subida completada',
    retryFailed: 'Reintentar fallidos',
    cancelPending: 'Cancelar pendientes',
    clearFinished: 'Limpiar terminados',
  },
  toastDone: 'Subida completada | 1 archivo subido | {n} archivos subidos',
  toastSkipped:
    'Archivos ya en la bandeja | 1 archivo ya estaba en la bandeja | {n} archivos ya estaban en la bandeja',
  // los .LRF de DJI: se quitan de la selección antes de subir nada
  toastNotStored:
    'Sin archivos LRF | 1 archivo .LRF omitido: es una copia en baja resolución de DJI | {n} archivos .LRF omitidos: son copias en baja resolución de DJI',
} as const
