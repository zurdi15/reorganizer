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
  interrupted: {
    title: 'No unfinished uploads | 1 file did not finish uploading | {n} files did not finish uploading',
    body:
      'The app closed before it was done. Add it again and it picks up where it left off. | The app closed before it was done. Add them again and each one picks up where it left off.',
    more: 'and {n} more',
    discard: 'Discard',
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
    paused: 'Uploads paused.',
    pause: 'Pause',
    resume: 'Resume',
    connection: 'If the connection drops, each file picks up where it left off once it is back.',
    doneTitle: 'Upload complete',
    retryFailed: 'Retry',
    cancel: 'Cancel',
    clearFinished: 'Clear finished',
  },
  toastDone: 'Upload complete | 1 file uploaded | {n} files uploaded',
  toastSkipped:
    'Files already in the inbox | 1 file was already in the inbox | {n} files were already in the inbox',
  toastNotStored:
    'No LRF files | 1 .LRF file left out: it is a low-resolution DJI copy | {n} .LRF files left out: they are low-resolution DJI copies',
} as const
