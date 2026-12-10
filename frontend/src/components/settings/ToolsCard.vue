<script setup lang="ts">
// Utilidades de mantenimiento de la biblioteca. Hoy una: borrar los .LRF de
// DJI que quedaron de antes de que dejaran de guardarse.
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuButton, AuCard } from 'audhumla'

import LrfCleanupDialog from './LrfCleanupDialog.vue'
import { icons } from '@/lib/icons'

const { t } = useI18n()
const lrfOpen = ref(false)
</script>

<template>
  <AuCard :title="t('settings.tools.title')" data-testid="tools-card">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="min-w-0">
        <p class="text-sm text-ink">{{ t('settings.tools.lrf.name') }}</p>
        <p class="text-xs text-ink-muted">{{ t('settings.tools.lrf.description') }}</p>
      </div>
      <AuButton
        size="sm"
        :icon="icons.paperclip"
        class="self-start sm:self-auto"
        data-testid="tools-lrf-open"
        @click="lrfOpen = true"
      >
        {{ t('settings.tools.lrf.open') }}
      </AuButton>
    </div>
    <LrfCleanupDialog v-model:open="lrfOpen" />
  </AuCard>
</template>
