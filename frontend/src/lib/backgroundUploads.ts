import { ref } from 'vue'

export type BackgroundSyncState = 'unsupported' | 'idle' | 'registered' | 'running' | 'failed'
export const backgroundSyncState = ref<BackgroundSyncState>('idle')
export const backgroundSyncSupported = ref(false)

if (typeof navigator !== 'undefined') {
  backgroundSyncSupported.value = 'serviceWorker' in navigator
}

export async function registerUploadBackgroundSync(): Promise<void> {
  // Background Sync is implemented by Chromium-based browsers and some
  // Android webviews, but not by iOS Safari. On unsupported platforms this is
  // deliberately a no-op; the persisted resumable queue recovers on resume.
  if (!('serviceWorker' in navigator)) {
    backgroundSyncState.value = 'unsupported'
    return
  }
  try {
    const registration = await navigator.serviceWorker.ready
    const sync = (registration as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> }
    }).sync
    if (!sync) {
      backgroundSyncState.value = 'unsupported'
      return
    }
    await sync.register('reorganizer-uploads')
    backgroundSyncState.value = 'registered'
  } catch {
    // Background Sync is not available everywhere. The resumable page queue
    // still retries on the next foreground visit.
    backgroundSyncState.value = 'failed'
  }
}

export function cancelBackgroundUpload(id: number): void {
  navigator.serviceWorker?.controller?.postMessage({ type: 'cancel-upload', id })
}

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'background-upload-state') {
      backgroundSyncState.value = event.data.state as BackgroundSyncState
    }
  })
}
