<script setup lang="ts">
// El lote de subidas de un vistazo, dentro del paso «Archivos»: progreso
// global, el recuento por estado y las acciones de conjunto. La cola fila a
// fila queda plegada (con cientos de fotos es ruido); lo subido aparece en la
// bandeja, justo debajo.
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  AuAlert,
  AuButton,
  AuDisclosure,
  AuIcon,
  AuProgress,
  formatBytes,
  formatDuration,
  formatRate,
  useRate,
} from 'audhumla'

import UploadQueue from './UploadQueue.vue'
import { icons } from '@/lib/icons'
import { useUploadsStore } from '@/stores/uploads'

const { t, locale } = useI18n()
const uploads = useUploadsStore()

// subiendo de verdad (no en pausa, no solo en cola): la barra brilla y hay ritmo
const moving = computed(() => uploads.active && !uploads.paused && uploads.stats.uploading > 0)

// el ritmo sale de los bytes que cruzan la red, suavizado (useRate); lo que
// queda, de los bytes del lote aún sin resolver a ese ritmo
const { rate } = useRate(() => uploads.sentBytes, { active: moving })
const showTransfer = computed(() => uploads.active && uploads.batchBytes > 0)
const transfer = computed(() =>
  t('upload.summary.transferred', {
    done: formatBytes(uploads.batchDoneBytes, locale.value),
    total: formatBytes(uploads.batchBytes, locale.value),
  }),
)
const flowing = computed(() => moving.value && rate.value > 0)
const speed = computed(() => (flowing.value ? formatRate(rate.value, locale.value) : ''))
const eta = computed(() => {
  if (!flowing.value) return ''
  const left = Math.max(0, uploads.batchBytes - uploads.batchDoneBytes)
  return t('upload.summary.eta', { time: formatDuration(left / rate.value, locale.value, { estimate: true }) })
})

const line = computed(() => {
  const s = uploads.stats
  const parts: string[] = []
  if (s.uploading > 0) parts.push(t('upload.summary.uploading', { n: s.uploading }))
  if (s.queued > 0) parts.push(t('upload.summary.queued', { n: s.queued }))
  if (s.done > 0) parts.push(t('upload.summary.done', { n: s.done }, s.done))
  if (s.skipped > 0) parts.push(t('upload.summary.skipped', { n: s.skipped }, s.skipped))
  if (s.error > 0) parts.push(t('upload.summary.errors', { n: s.error }, s.error))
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

// «Cancelar» corta lo que está subiendo y lo que espera
const cancellable = computed(() => uploads.stats.queued + uploads.stats.uploading > 0)
const hasActions = computed(() => uploads.active || uploads.stats.error > 0)

// la cola fila a fila, plegada; con errores se abre sola: es ahí donde está
// cada reintento
const queueOpen = ref(uploads.stats.error > 0)
watch(
  () => uploads.stats.error > 0,
  (hasErrors) => {
    if (hasErrors) queueOpen.value = true
  },
)

// la nota bajo el resumen: en pausa lo dice; subiendo, qué pasa si se corta
// la conexión (cada archivo sigue desde lo que el servidor ya tiene)
const note = computed(() => {
  if (!uploads.active) return null
  return uploads.paused ? t('upload.summary.paused') : t('upload.summary.connection')
})

const interruptedCount = computed(() => uploads.interrupted.length)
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

    <!-- como en cada fila de la cola: lo enviado de su total, la barra y, debajo,
         la velocidad a la izquierda y el tiempo restante a la derecha, con su
         alto aunque aún estén vacíos. La barra va por BYTES, no por archivos: un vídeo
         grande también la mueve; su brillo dice que sigue viva entre paso y paso -->
    <div v-if="uploads.active" class="flex flex-col gap-1">
      <p v-if="showTransfer" class="au-metric min-h-4 text-xs text-ink-muted" data-testid="summary-transfer">{{ transfer }}</p>
      <AuProgress
        :value="uploads.batchDoneBytes"
        :max="uploads.batchBytes || 1"
        :live="moving"
        :label="t('upload.title')"
        size="md"
        data-testid="upload-progress"
      />
      <div v-if="showTransfer" class="flex items-start justify-between gap-3 text-xs text-ink-muted">
        <p class="au-metric min-h-4 whitespace-nowrap" data-testid="summary-speed">{{ speed || '\u00a0' }}</p>
        <p class="au-metric min-h-4 whitespace-nowrap text-right" data-testid="summary-eta">{{ eta || '\u00a0' }}</p>
      </div>
    </div>

    <p v-if="line" class="au-metric text-sm text-ink-muted" data-testid="summary-line">{{ line }}</p>
    <p v-if="note" class="min-h-8 text-xs text-ink-faint" data-testid="summary-note">{{ note }}</p>

    <!-- las acciones del lote en una rejilla de dos, con el mismo peso; si
         quedan impares, la última ocupa la fila. Lo de la lista (quitar lo
         terminado) va dentro de «Ver archivos», con la lista -->
    <div
      v-if="hasActions"
      class="grid grid-cols-2 gap-2 [&>*:last-child:nth-child(odd)]:col-span-2"
      data-testid="upload-actions"
    >
      <AuButton
        v-if="uploads.active && !uploads.paused"
        size="sm"
        block
        :icon="icons.pause"
        data-testid="pause-uploads"
        @click="uploads.pause()"
      >
        {{ t('upload.summary.pause') }}
      </AuButton>
      <AuButton
        v-if="uploads.active && uploads.paused"
        size="sm"
        block
        :icon="icons.play"
        data-testid="resume-uploads"
        @click="uploads.resume()"
      >
        {{ t('upload.summary.resume') }}
      </AuButton>
      <AuButton
        v-if="uploads.stats.error > 0"
        size="sm"
        block
        :icon="icons.refresh"
        data-testid="retry-failed"
        @click="uploads.retryFailed()"
      >
        {{ t('upload.summary.retryFailed') }}
      </AuButton>
      <AuButton
        v-if="cancellable"
        size="sm"
        tone="danger"
        block
        :icon="icons.x"
        data-testid="cancel-uploads"
        @click="uploads.cancelAll()"
      >
        {{ t('upload.summary.cancel') }}
      </AuButton>
    </div>

    <AuDisclosure
      v-if="uploads.items.length > 0"
      v-model:open="queueOpen"
      :title="t('upload.queue.show')"
      :count="uploads.items.length"
      panel-class="px-0 py-0"
      data-testid="upload-queue-toggle"
    >
      <div v-if="finishedCount > 0" class="flex justify-end border-b border-line px-3 py-2">
        <AuButton
          size="sm"
          variant="ghost"
          :icon="icons['list-done']"
          data-testid="clear-finished"
          @click="uploads.clearFinished()"
        >
          {{ t('upload.summary.clearFinished') }}
        </AuButton>
      </div>
      <div class="px-3">
        <UploadQueue />
      </div>
    </AuDisclosure>

    <!-- lo que no terminó la última vez: el navegador no guarda los archivos
         (ocuparían GB), así que se vuelven a añadir y siguen donde iban -->
    <AuAlert
      v-if="interruptedCount > 0"
      tone="warning"
      :title="t('upload.interrupted.title', { n: interruptedCount }, interruptedCount)"
      data-testid="upload-interrupted"
    >
      <p>{{ t('upload.interrupted.body', interruptedCount) }}</p>
      <ul class="mt-2 flex flex-col gap-0.5">
        <li
          v-for="record in uploads.interrupted.slice(0, 5)"
          :key="record.id"
          class="au-metric flex justify-between gap-3 text-xs"
        >
          <span class="min-w-0 truncate">{{ record.name }}</span>
          <span class="shrink-0">{{ formatBytes(record.size, locale) }}</span>
        </li>
        <li v-if="interruptedCount > 5" class="text-xs">
          {{ t('upload.interrupted.more', { n: interruptedCount - 5 }) }}
        </li>
      </ul>
      <template #actions>
        <AuButton size="sm" data-testid="discard-interrupted" @click="uploads.discardInterrupted()">
          {{ t('upload.interrupted.discard') }}
        </AuButton>
      </template>
    </AuAlert>
  </section>
</template>
