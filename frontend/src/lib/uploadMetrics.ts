import type { UploadMetrics } from '@/api/uploads'

export interface UploadMetricEvent extends UploadMetrics {
  uploadId: number
  status: 'done' | 'error' | 'canceled' | 'skipped'
  timestamp: number
}

const recent: UploadMetricEvent[] = []

export function recordUploadMetric(event: UploadMetricEvent): void {
  recent.unshift(event)
  recent.splice(50)
  // Keep the payload machine-readable for browser diagnostics without making
  // normal uploads noisy in the console.
  if (import.meta.env?.DEV) console.debug('[upload]', JSON.stringify(event))
}

export function recentUploadMetrics(): readonly UploadMetricEvent[] {
  return recent
}
