export const shell = {
  appName: 'Reorganizer',
  login: {
    description: 'Organize your photos and videos',
    failed: 'SSO sign-in failed. Try again.',
  },
  nav: {
    organize: 'Organize',
    history: 'History',
    settings: 'Settings',
    label: 'Main navigation',
  },
  uploadsActive: '{done}/{total}',
  uploadsActiveLabel: 'uploads in progress',
  activeJob: 'Organizing · {done}/{total}',
  activeJobPlanning: 'Preparing · {scanned}/{total}',
  activeJobPreparing: 'Preparing…',
  activeJobPlanned: 'Plan ready to review · {n} files',
} as const
