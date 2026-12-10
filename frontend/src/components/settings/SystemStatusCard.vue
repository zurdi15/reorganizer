<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuButton, AuCard, AuChip, AuSpinner } from 'audhumla'

import { fetchSystemHealth, type SystemHealth } from '@/api/status'
import { formatBytes } from '@/utils/format'
import { useUploadsStore } from '@/stores/uploads'
import { BADGE_TONES } from '@/lib/tones'

const { t } = useI18n()
const uploads = useUploadsStore()
const health = ref<SystemHealth | null>(null)
const loading = ref(true)
const failed = ref(false)

async function load() {
  loading.value = true
  failed.value = false
  try {
    health.value = await fetchSystemHealth()
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

const recentUploads = computed(() => uploads.items.slice().reverse().slice(0, 5))
onMounted(load)
</script>

<template>
  <AuCard :title="t('settings.status.title')" data-testid="system-status">
    <div v-if="loading" class="flex justify-center py-4"><AuSpinner :label="$t('common.loading')" size="xl" class="text-accent" /></div>
    <div v-else class="grid gap-3 sm:grid-cols-3">
      <div>
        <p class="text-xs text-ink-faint">{{ t('settings.status.version') }}</p>
        <p class="au-metric text-sm text-ink">{{ health?.version ?? '—' }}</p>
      </div>
      <div>
        <p class="text-xs text-ink-faint">{{ t('settings.status.backend') }}</p>
        <AuChip size="sm" :tone="BADGE_TONES[failed ? 'error' : 'ok']">
          {{ failed ? t('settings.status.unavailable') : t('settings.status.healthy') }}
        </AuChip>
      </div>
      <div>
        <p class="text-xs text-ink-faint">{{ t('settings.status.storage') }}</p>
        <p class="au-metric text-sm text-ink">
          {{ health ? `${formatBytes(health.storage.free_bytes)} / ${formatBytes(health.storage.total_bytes)}` : '—' }}
        </p>
      </div>
    </div>
    <div class="mt-4 border-t border-line pt-3">
      <div class="mb-2 flex items-center justify-between">
        <h3 class="text-xs font-display uppercase tracking-wide text-ink-muted">{{ t('settings.status.recentUploads') }}</h3>
        <AuButton variant="secondary" size="sm" :loading="loading" @click="load">{{ t('settings.status.refresh') }}</AuButton>
      </div>
      <p v-if="recentUploads.length === 0" class="text-sm text-ink-faint">{{ t('settings.status.noUploads') }}</p>
      <ul v-else class="space-y-1">
        <li v-for="item in recentUploads" :key="item.id" class="flex items-center justify-between gap-2 text-sm">
          <span class="truncate text-ink" :title="item.name">{{ item.name }}</span>
          <AuChip size="sm" tone="neutral">{{ t(`settings.status.uploadStates.${item.status}`) }}</AuChip>
        </li>
      </ul>
    </div>
  </AuCard>
</template>
