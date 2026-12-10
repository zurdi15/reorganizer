<script setup lang="ts">
// Fila de la cola de subida: miniatura 56px (objectURL para imágenes; icono
// para vídeo/otros — sin extracción de frames en cliente), nombre mono
// COMPLETO, tamaño humano, progreso por bytes y acciones SIEMPRE visibles con
// diana ≥40px — nada solo-hover: esto se usa con el pulgar.
//
// NADA SE TRUNCA: en un móvil el nombre parte en las líneas que haga falta y
// cada dato va en su propia línea debajo (tamaño; velocidad, duración y
// reintentos; cancelado/saltado; el error entero). La fila mide lo que mida:
// la lista virtualizada mide cada fila al pintarla (useVirtualRows, de
// Audhumla). El nombre lo parte AuBreakText: tras _ - . y, si ni así cabe,
// por donde haga falta.
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuBreakText, AuIcon, AuIconButton, AuProgress } from 'audhumla'

import type { UploadItem } from '@/stores/uploads'
import { formatBytes } from '@/utils/format'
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

const errorText = computed(() => {
  const slug = props.item.errorSlug
  const key = `errors.${slug ?? 'generic'}`
  return te(key) ? t(key) : t('errors.generic')
})
</script>

<template>
  <li
    class="flex items-center gap-3 border-b border-line py-2 last:border-b-0"
    :data-status="item.status"
  >
    <!-- miniatura 56px: imagen real solo si hay objectURL (kind image) -->
    <div
      class="flex size-14 shrink-0 items-center justify-center self-start overflow-hidden rounded-ctl border border-line bg-surface"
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

    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <!-- el nombre entero: los de cámara no tienen espacios -->
      <AuBreakText as="p" class="au-metric text-sm text-ink" :text="item.name" data-testid="item-name" />
      <p class="au-metric text-xs text-ink-muted">{{ formatBytes(item.size) }}</p>
      <div
        v-if="item.metrics && (item.status === 'done' || item.status === 'error')"
        class="text-xs text-ink-faint"
        data-testid="item-metrics"
      >
        <p class="au-metric">
          {{
            t('upload.queue.speed', {
              speed: (item.metrics.speedBps / 1024 / 1024).toFixed(1),
              seconds: (item.metrics.durationMs / 1000).toFixed(1),
            })
          }}
        </p>
        <p>{{ t('upload.queue.retries', { n: item.metrics.retries }, item.metrics.retries) }}</p>
      </div>
      <p v-if="item.status === 'canceled'" class="text-xs text-ink-faint" data-testid="item-canceled">
        {{ t('upload.queue.canceled') }}
      </p>
      <!-- saltado: no se subió porque ese nombre ya estaba en la bandeja
           (ajuste de duplicados de subida) — informativo, no un error -->
      <p v-else-if="item.status === 'skipped'" class="text-xs text-ink-faint" data-testid="item-skipped">
        {{ item.localDuplicate ? t('upload.queue.localDuplicate') : t('upload.queue.skipped') }}
      </p>
      <AuProgress
        v-if="item.status === 'uploading'"
        class="mt-1"
        :value="item.progress * 100"
        :label="item.name"
      />
      <p
        v-else-if="item.status === 'error'"
        class="text-xs text-danger"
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
      <AuIconButton
        v-if="item.status === 'error' || item.status === 'canceled'"
        variant="secondary"
        :icon="icons.refresh"
        :label="t('common.retry')"
        data-testid="retry-btn"
        @click="emit('retry', item.id)"
      />
      <AuIconButton
        v-if="item.status === 'queued' || item.status === 'uploading'"
        :icon="icons.x"
        :label="t('common.cancel')"
        data-testid="cancel-btn"
        @click="emit('cancel', item.id)"
      />
    </div>
  </li>
</template>
