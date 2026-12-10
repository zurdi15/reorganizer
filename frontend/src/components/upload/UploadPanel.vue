<script setup lang="ts">
// El lote de subidas de un vistazo, dentro del paso «Archivos»: progreso
// global, el recuento por estado y las acciones de conjunto. La cola fila a
// fila queda plegada (con cientos de fotos es ruido); lo subido aparece en la
// bandeja, justo debajo.
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuButton, AuDisclosure, AuIcon, AuProgress, formatBytes, formatDuration, formatRate, useRate } from 'audhumla'

import UploadQueue from './UploadQueue.vue'
import { backgroundSyncState } from '@/lib/backgroundUploads'
import { icons } from '@/lib/icons'
import { useUploadsStore } from '@/stores/uploads'

const { t, locale } = useI18n()
const uploads = useUploadsStore()

// subiendo de verdad (no en pausa, no solo en cola): la barra brilla y hay ritmo
const moving = computed(() => uploads.active && !uploads.paused && uploads.stats.uploading > 0)

// el ritmo sale de los bytes que cruzan la red, suavizado (useRate); lo que
// queda, de los bytes del lote aún sin resolver a ese ritmo
const { rate } = useRate(() => uploads.sentBytes, { active: moving })
const transfer = computed(() => {
  if (!uploads.active || uploads.batchBytes <= 0) return null
  const parts = [
    t('upload.summary.transferred', {
      done: formatBytes(uploads.batchDoneBytes, locale.value),
      total: formatBytes(uploads.batchBytes, locale.value),
    }),
  ]
  if (moving.value && rate.value > 0) {
    parts.push(formatRate(rate.value, locale.value))
    const left = Math.max(0, uploads.batchBytes - uploads.batchDoneBytes)
    parts.push(t('upload.summary.eta', { time: formatDuration(left / rate.value, locale.value, { estimate: true }) }))
  }
  return parts.join(' · ')
})

const line = computed(() => {
  const s = uploads.stats
  const parts: string[] = []
  if (s.uploading > 0) parts.push(t('upload.summary.uploading', { n: s.uploading }))
  if (s.queued > 0) parts.push(t('upload.summary.queued', { n: s.queued }))
  if (s.done > 0) parts.push(t('upload.summary.done', { n: s.done }))
  if (s.skipped > 0) parts.push(t('upload.summary.skipped', { n: s.skipped }))
  if (s.error > 0) parts.push(t('upload.summary.errors', { n: s.error }))
  return parts.join(' · ')
})

// drenado con el lote resuelto: los saltados cuentan, sus archivos YA están
// en la bandeja
const drained = computed(() => !uploads.active && uploads.stats.done + uploads.stats.skipped > 0)

// "Limpiar terminados" solo cuenta lo que de verdad barre (completados,
// saltados y cancelados); los fallidos se reintentan, no se limpian
const finishedCount = computed(
  () => uploads.stats.done + uploads.stats.skipped + uploads.stats.canceled,
)

// la cola fila a fila, plegada; con errores se abre sola: es ahí donde está
// cada reintento
const queueOpen = ref(uploads.stats.error > 0)
watch(
  () => uploads.stats.error > 0,
  (hasErrors) => {
    if (hasErrors) queueOpen.value = true
  },
)

// el estado de Background Sync solo se cuenta cuando cambia algo para el
// usuario: mientras sube, y en lenguaje de a pie
const backgroundHint = computed(() => {
  if (!uploads.active) return null
  const state = backgroundSyncState.value
  return state === 'registered' || state === 'running' || state === 'failed'
    ? t(`upload.summary.background.${state}`)
    : null
})
</script>

<template>
  <section
    class="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-raised"
    :aria-label="t('upload.title')"
    data-testid="upload-panel"
  >
    <div class="flex items-center justify-between gap-3">
      <h2 class="flex items-center gap-2 text-sm font-semibold">
        <AuIcon
          v-if="drained"
          :icon="icons.check"
          class="text-success"
        />
        {{ drained ? t('upload.summary.doneTitle') : t('upload.title') }}
      </h2>
      <span
        v-if="uploads.total > 0"
        class="au-metric text-xs text-ink-muted"
        data-testid="upload-progress-count"
      >{{ t('upload.summary.progress', { done: uploads.processed, total: uploads.total }) }}</span>
    </div>

    <!-- por BYTES, no por archivos: un vídeo grande también la mueve; el
         brillo que la recorre dice que sigue viva entre paso y paso -->
    <AuProgress
      v-if="uploads.active"
      :value="uploads.batchDoneBytes"
      :max="uploads.batchBytes || 1"
      :live="moving"
      :label="t('upload.title')"
      size="md"
      data-testid="upload-progress"
    />
    <p v-if="transfer" class="au-metric text-xs text-ink-muted" data-testid="summary-transfer">{{ transfer }}</p>

    <p v-if="line" class="au-metric text-sm text-ink-muted" data-testid="summary-line">{{ line }}</p>
    <!-- iOS mata los XHR en segundo plano: el aviso pasivo se queda mientras sube -->
    <p v-if="uploads.active" class="text-xs text-ink-faint" data-testid="summary-keep-open">
      {{ uploads.paused ? t('upload.summary.paused') : t('upload.summary.keepOpen') }}
      <template v-if="backgroundHint">{{ backgroundHint }}</template>
    </p>

    <div class="flex flex-wrap items-center gap-2">
      <AuButton
        v-if="uploads.active && !uploads.paused"
        size="sm"
        :icon="icons.pause"
        data-testid="pause-uploads"
        @click="uploads.pause()"
      >
        {{ t('upload.summary.pause') }}
      </AuButton>
      <AuButton
        v-if="uploads.active && uploads.paused"
        size="sm"
        :icon="icons.play"
        data-testid="resume-uploads"
        @click="uploads.resume()"
      >
        {{ t('upload.summary.resume') }}
      </AuButton>
      <AuButton
        v-if="uploads.stats.error > 0"
        size="sm"
        :icon="icons.refresh"
        data-testid="retry-failed"
        @click="uploads.retryFailed()"
      >
        {{ t('upload.summary.retryFailed') }}
      </AuButton>
      <AuButton
        v-if="uploads.stats.queued > 0"
        size="sm"
        variant="ghost"
        data-testid="cancel-pending"
        @click="uploads.cancelPending()"
      >
        {{ t('upload.summary.cancelPending') }}
      </AuButton>
      <AuButton
        v-if="finishedCount > 0"
        size="sm"
        variant="ghost"
        data-testid="clear-finished"
        @click="uploads.clearFinished()"
      >
        {{ t('upload.summary.clearFinished') }}
      </AuButton>
    </div>

    <AuDisclosure
      v-model:open="queueOpen"
      :title="t('upload.queue.show')"
      :count="uploads.items.length"
      panel-class="px-0 py-0"
      data-testid="upload-queue-toggle"
    >
      <div class="px-3">
        <UploadQueue />
      </div>
    </AuDisclosure>
  </section>
</template>
