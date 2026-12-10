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
    metrics: '{speed} MB/s · {seconds} s · no retries | {speed} MB/s · {seconds} s · 1 retry | {speed} MB/s · {seconds} s · {n} retries',
    show: 'Show files',
  },
  summary: {
    uploading: '{n} uploading',
    queued: '{n} queued',
    done: '{n} uploaded',
    skipped: '{n} already there',
    errors: '{n} failed',
    progress: '{done} of {total}',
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
} as const
