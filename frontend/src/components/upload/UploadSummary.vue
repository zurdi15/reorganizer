<script setup lang="ts">
// Resumen pegajoso al pie de la vista: la foto del lote de un vistazo
// ("3 subiendo · 12 en cola · 2 errores") + acciones de conjunto. Al drenar
// con éxito se convierte en el puente al flujo principal ("Organizar
// ahora") — Subir y Organizar son sesiones distintas cross-linkeadas.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { AuButton, AuIcon } from 'audhumla'

import { useUploadsStore } from '@/stores/uploads'
import { backgroundSyncState } from '@/lib/backgroundUploads'
import { icons } from '@/lib/icons'

const { t } = useI18n()
const router = useRouter()
const uploads = useUploadsStore()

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

// drenado con el lote resuelto: estado de éxito (aunque haya errores al lado —
// esos conservan su retry). Los saltados cuentan: sus archivos YA están en la
// bandeja, así que "Organizar ahora" sigue siendo el siguiente paso.
const drained = computed(
  () => !uploads.active && uploads.stats.done + uploads.stats.skipped > 0,
)
// "Limpiar terminados" SOLO cuenta lo que de verdad barre (completados +
// saltados + cancelados). Los fallidos NO se limpian (se reintentan), así que
// el botón ni aparece por ellos ni da a entender que los va a tocar.
const finishedCount = computed(
  () => uploads.stats.done + uploads.stats.skipped + uploads.stats.canceled,
)
</script>

<template>
  <footer class="rg-sticky-bar bg-canvas z-10 -mx-4 border-t border-line px-4 py-3">
    <p v-if="line" class="au-metric text-sm text-ink-muted" data-testid="summary-line">
      {{ line }}
    </p>
    <!-- hint pasivo del riesgo iOS: los XHR mueren en background -->
    <p v-if="uploads.active" class="mt-1 text-xs text-ink-faint" data-testid="summary-keep-open">
      {{ uploads.paused ? t('upload.summary.paused') : t('upload.summary.keepOpen') }}
    </p>
    <p class="mt-1 text-xs text-ink-faint" data-testid="background-sync-status">
      {{ t(`upload.summary.background.${backgroundSyncState}`) }}
    </p>
    <p v-if="drained" class="mt-1 flex items-center gap-2 text-sm text-success" data-testid="summary-drained">
      <AuIcon :icon="icons.check" />
      {{ t('upload.summary.doneTitle') }}
    </p>
    <div class="mt-3 flex flex-wrap items-center gap-2">
      <AuButton
        variant="secondary"
        v-if="uploads.active && !uploads.paused"
        data-testid="pause-uploads"
        @click="uploads.pause()"
      >
        {{ t('upload.summary.pause') }}
      </AuButton>
      <AuButton
        variant="secondary"
        v-if="uploads.active && uploads.paused"
        data-testid="resume-uploads"
        @click="uploads.resume()"
      >
        {{ t('upload.summary.resume') }}
      </AuButton>
      <AuButton
        variant="primary"
        v-if="drained"
        data-testid="organize-now"
        @click="router.push({ name: 'organize' })"
      >
        {{ t('upload.summary.organizeNow') }}
        <AuIcon :icon="icons['arrow-right']" />
      </AuButton>
      <AuButton
        variant="secondary"
        v-if="uploads.stats.error > 0"
        data-testid="retry-failed"
        @click="uploads.retryFailed()"
      >
        {{ t('upload.summary.retryFailed') }}
      </AuButton>
      <AuButton
        variant="secondary"
        v-if="uploads.stats.queued > 0"
        data-testid="cancel-pending"
        @click="uploads.cancelPending()"
      >
        {{ t('upload.summary.cancelPending') }}
      </AuButton>
      <AuButton
        variant="secondary"
        v-if="finishedCount > 0"
        data-testid="clear-finished"
        @click="uploads.clearFinished()"
      >
        {{ t('upload.summary.clearFinished') }}
      </AuButton>
    </div>
  </footer>
</template>
