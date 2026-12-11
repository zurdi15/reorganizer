// Shell: navegación (rail + barra inferior), badge de subidas y banda de job.
export const shell = {
  // wordmark del rail: nombre de la app (marca, igual en ambos idiomas)
  appName: 'Reorganizer',
  login: {
    description: 'Organiza tus fotos y vídeos',
    failed: 'No se pudo entrar con SSO. Inténtalo de nuevo.',
  },
  account: {
    title: 'Cuenta',
    logout: 'Cerrar sesión',
  },
  nav: {
    organize: 'Organizar',
    history: 'Historial',
    settings: 'Ajustes',
    label: 'Navegación principal',
  },
  // badge del item Subir mientras hay subidas en curso: "3/12"
  uploadsActive: '{done}/{total}',
  uploadsActiveLabel: 'subidas en curso',
  // banda persistente bajo el nav mientras corre un job
  activeJob: 'Organizando · {done}/{total}',
  // la misma banda durante la fase de planificación (dry-run asíncrono)
  activeJobPlanning: 'Preparando · {scanned}/{total}',
  // planificación recién arrancada, sin primer plan-progress todavía
  activeJobPreparing: 'Preparando…',
  // plan calculado esperando confirmación: no está organizando nada todavía
  activeJobPlanned: 'Plan listo para revisar · {n} archivos',
} as const
