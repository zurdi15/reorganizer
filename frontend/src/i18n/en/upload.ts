export const upload = {
  title: 'Uploads',
  dropzone: {
    cta: 'Tap to pick photos and videos',
    hint: 'or drag files here',
    addMore: 'Add photos and videos',
  },
  queue: {
    canceled: 'Canceled',
    skipped: 'Already in the inbox',
    localDuplicate: 'Duplicate selection',
    // speed and time on one line, retries on the next: nothing is cut on a phone
    speed: '{speed} · {time}',
    sent: '{done} of {total}',
    eta: '~{time} left',
    retries: 'no retries | 1 retry | {n} retries',
    show: 'Show files',
  },
  summary: {
    uploading: '{n} uploading',
    queued: '{n} queued',
    done: '{n} uploaded',
    skipped: '{n} already there',
    errors: '{n} failed',
    progress: '{done} of {total}',
    transferred: '{done} of {total}',
    eta: '~{time} left',
    keepOpen: 'Keep the app open until the upload finishes.',
    paused: 'Uploads paused.',
    pause: 'Pause',
    resume: 'Resume',
    background: {
      registered: 'If the connection drops, retries continue in the background.',
      running: 'Uploading in the background.',
      failed: 'This browser cannot upload in the background: keep the app open.',
    },
    doneTitle: 'Upload complete',
    retryFailed: 'Retry failed',
    cancelPending: 'Cancel pending',
    clearFinished: 'Clear finished',
  },
  toastDone: 'Upload complete | 1 file uploaded | {n} files uploaded',
  toastSkipped:
    'Files already in the inbox | 1 file was already in the inbox | {n} files were already in the inbox',
  toastNotStored:
    'No LRF files | 1 .LRF file left out: it is a low-resolution DJI copy | {n} .LRF files left out: they are low-resolution DJI copies',
} as const
