export async function registerUploadBackgroundSync(): Promise<void> {
  // Background Sync is implemented by Chromium-based browsers and some
  // Android webviews, but not by iOS Safari. On unsupported platforms this is
  // deliberately a no-op; the persisted resumable queue recovers on resume.
  if (!('serviceWorker' in navigator)) return
  try {
    const registration = await navigator.serviceWorker.ready
    const sync = (registration as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> }
    }).sync
    await sync?.register('reorganizer-uploads')
  } catch {
    // Background Sync is not available everywhere. The resumable page queue
    // still retries on the next foreground visit.
  }
}
