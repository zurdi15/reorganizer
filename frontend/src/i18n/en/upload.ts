export const upload = {
  title: 'Upload',
  dropzone: {
    cta: 'Tap to pick photos and videos',
    hint: 'or drag files here',
    addMore: 'Add more files',
  },
  queue: {
    canceled: 'Canceled',
    skipped: 'Already in the tray',
    localDuplicate: 'Duplicate selection',
  },
  summary: {
    uploading: '{n} uploading',
    queued: '{n} queued',
    done: '{n} uploaded',
    skipped: '{n} already there',
    errors: '{n} failed',
    keepOpen: 'Keep the app open until the upload finishes',
    paused: 'Uploads paused',
    pause: 'Pause',
    resume: 'Resume',
    background: {
      idle: 'Background Sync ready',
      registered: 'Background Sync will handle retries',
      running: 'Background Sync is uploading',
      failed: 'Background Sync unavailable; retrying in the app',
      unsupported: 'Background Sync is not supported',
    },
    doneTitle: 'Upload complete',
    organizeNow: 'Organize now',
    retryFailed: 'Retry failed',
    cancelPending: 'Cancel pending',
    clearFinished: 'Clear finished',
  },
  toastDone: 'Upload complete | 1 file uploaded | {n} files uploaded',
  toastSkipped:
    'Files already in the tray | 1 file was already in the tray | {n} files were already in the tray',
} as const
