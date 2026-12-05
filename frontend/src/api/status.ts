import { api } from './client'

export interface SystemHealth {
  status: 'ok' | string
  version: string
  storage: {
    free_bytes: number
    total_bytes: number
  }
}

export function fetchSystemHealth(): Promise<SystemHealth> {
  return api<SystemHealth>('/health')
}
