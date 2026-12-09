<script setup lang="ts">
// Fila de la cola de subida: miniatura 56px (objectURL para imágenes; icono
// para vídeo/otros — sin extracción de frames en cliente), nombre mono
// truncado POR EL MEDIO (el final del nombre es lo que distingue los
// sufijos numerados), tamaño humano, progreso por bytes y acciones SIEMPRE
// visibles con diana ≥40px — nada solo-hover: esto se usa con el pulgar.
//
// ALTO FIJO (ROW_HEIGHT_PX, borde incluido): la lista se virtualiza y la
// ventana se calcula con aritmética de filas, así que una fila más alta que
// otra desalinearía el scroll. Por eso cada línea de texto va truncada a una
// sola: el nombre por el medio, el mensaje de estado con ellipsis.
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuButton, AuIcon, AuProgress } from 'audhumla'

import type { UploadItem } from '@/stores/uploads'
import { formatBytes, middleTruncate } from '@/utils/format'
import { icons } from '@/lib/icons'

const props = defineProps<{ item: UploadItem }>()
const emit = defineEmits<{ retry: [id: number]; cancel: [id: number] }>()

const { t, te } = useI18n()

// La miniatura la crea y la LIBERA esta fila, no el store: con la lista
// virtualizada solo hay ~20 filas montadas, así que en vez de miles de blob
// URLs vivas a la vez (un lote de 2000 fotos las tenía todas) hay las de la
// ventana visible. Vue no proxifica un File, así que item.file es el original.
const objectUrl = ref<string | undefined>(
  props.item.kind === 'image' ? URL.createObjectURL(props.item.file) : undefined,
)
onBeforeUnmount(() => {
  if (objectUrl.value) URL.revokeObjectURL(objectUrl.value)
})

// (ya no hay aviso de "archivo grande": la subida por trozos reanudable hace
// que los archivos de varios GB suban de forma fiable — el tamaño se muestra
// como en cualquier archivo)
const shownName = computed(() => middleTruncate(props.item.name, 34))

const errorText = computed(() => {
  const slug = props.item.errorSlug
  const key = `errors.${slug ?? 'generic'}`
  return te(key) ? t(key) : t('errors.generic')
})
</script>

<template>
  <li
    class="flex h-18 items-center gap-3 border-b border-line last:border-b-0"
    :data-status="item.status"
  >
    <!-- miniatura 56px: imagen real solo si hay objectURL (kind image) -->
    <div
      class="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-ctl border border-line bg-surface"
    >
      <img
        v-if="objectUrl"
        :src="objectUrl"
        alt=""
        loading="lazy"
        decoding="async"
        class="h-full w-full object-cover"
        data-testid="item-thumb"
      />
      <AuIcon
        v-else
        :icon="icons[item.kind === 'video' ? 'video' : 'file']"
        size="xl"
        data-testid="item-glyph"
        class="text-ink-faint"
      />
    </div>

    <div class="min-w-0 flex-1">
      <!-- title con el nombre COMPLETO: el truncado es solo visual -->
      <p class="au-metric truncate text-sm text-ink" :title="item.name" data-testid="item-name">
        {{ shownName }}
      </p>
      <div class="mt-0.5 flex items-center gap-2 text-xs text-ink-muted">
        <span class="au-metric shrink-0">{{ formatBytes(item.size) }}</span>
        <span
          v-if="item.metrics && (item.status === 'done' || item.status === 'error')"
          class="truncate text-ink-faint"
          data-testid="item-metrics"
        >
          {{ (item.metrics.speedBps / 1024 / 1024).toFixed(1) }} MB/s ·
          {{ (item.metrics.durationMs / 1000).toFixed(1) }}s ·
          {{ item.metrics.retries }} retries
        </span>
        <span v-if="item.status === 'canceled'" class="truncate text-ink-faint" data-testid="item-canceled">
          {{ t('upload.queue.canceled') }}
        </span>
        <!-- saltado: no se subió porque ese nombre ya estaba en la bandeja
             (ajuste de duplicados de subida) — informativo, no un error -->
        <span v-else-if="item.status === 'skipped'" class="truncate text-ink-faint" data-testid="item-skipped">
          {{ item.localDuplicate ? t('upload.queue.localDuplicate') : t('upload.queue.skipped') }}
        </span>
      </div>
      <AuProgress
        v-if="item.status === 'uploading'"
        class="mt-1.5"
        :value="item.progress * 100"
        :label="item.name"
      />
      <!-- una línea (el alto de la fila es fijo); el texto completo en title -->
      <p
        v-else-if="item.status === 'error'"
        class="mt-0.5 truncate text-xs text-danger"
        :title="errorText"
        data-testid="item-error"
      >
        {{ errorText }}
      </p>
    </div>

    <!-- estado + acciones: ghost buttons ≥40px SIEMPRE visibles -->
    <div class="flex shrink-0 items-center gap-1.5">
      <AuIcon
        v-if="item.status === 'queued'"
        :icon="icons.clock"
        data-testid="status-queued"
        class="text-ink-faint"
      />
      <AuIcon
        v-else-if="item.status === 'done'"
        :icon="icons.check"
        data-testid="status-done"
        class="text-success"
      />
      <!-- el saltado también está resuelto: mismo check, pero apagado — no
           es una subida celebrable ni un fallo -->
      <AuIcon
        v-else-if="item.status === 'skipped'"
        :icon="icons.check"
        data-testid="status-skipped"
        class="text-ink-faint"
      />
      <AuIcon
        v-else-if="item.status === 'error'"
        :icon="icons.warning"
        data-testid="status-error"
        class="text-danger"
      />
      <AuButton
        variant="secondary"
        v-if="item.status === 'error' || item.status === 'canceled'"
        size="md"
        :aria-label="t('common.retry')"
        data-testid="retry-btn"
        @click="emit('retry', item.id)"
      >
        <AuIcon :icon="icons.refresh" size="lg" />
      </AuButton>
      <AuButton
        variant="secondary"
        v-if="item.status === 'queued' || item.status === 'uploading'"
        size="md"
        :aria-label="t('common.cancel')"
        data-testid="cancel-btn"
        @click="emit('cancel', item.id)"
      >
        <AuIcon :icon="icons.x" size="lg" />
      </AuButton>
    </div>
  </li>
</template>
