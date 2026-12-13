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
//
// MIENTRAS SUBE no se queda quieta: lo subido de su total, su ritmo y lo que
// le queda (useRate), y un brillo que recorre la barra (AuProgress live). Un
// vídeo de varios GB se ve avanzar aunque el % tarde en moverse.
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  AuBreakText,
  AuIcon,
  AuIconButton,
  AuProgress,
  formatBytes,
  formatDuration,
  formatRate,
  useRate,
} from 'audhumla'

import type { UploadItem } from '@/stores/uploads'
import { icons } from '@/lib/icons'

const props = defineProps<{ item: UploadItem }>()
const emit = defineEmits<{ retry: [id: number]; cancel: [id: number] }>()

const { t, te, locale } = useI18n()

const uploading = computed(() => props.item.status === 'uploading')
const { rate, remaining } = useRate(() => props.item.progress * props.item.size, {
  active: uploading,
  total: () => props.item.size,
})
const speedText = computed(() => (uploading.value && rate.value > 0 ? formatRate(rate.value, locale.value) : ''))
const etaText = computed(() =>
  uploading.value && rate.value > 0 && remaining.value !== undefined
    ? t('upload.queue.eta', { time: formatDuration(remaining.value, locale.value, { estimate: true }) })
    : '',
)

// Dos filas de detalle y una ranura de barra que existen SIEMPRE (en cola,
// subiendo, hecho o fallado): lo que cambia es su contenido, no el alto de la
// fila, así que nada se mueve cuando una subida arranca, coge ritmo o termina.
const finished = computed(() => props.item.status === 'done' || props.item.status === 'error')
const detailLines = computed<[string, string]>(() => {
  const { item: current } = props
  if (uploading.value) return [speedText.value, etaText.value]
  if (finished.value && current.metrics) {
    return [
      t('upload.queue.speed', {
        speed: formatRate(current.metrics.speedBps, locale.value),
        time: formatDuration(current.metrics.durationMs / 1000, locale.value),
      }),
      t('upload.queue.retries', { n: current.metrics.retries }, current.metrics.retries),
    ]
  }
  if (current.status === 'canceled') return [t('upload.queue.canceled'), '']
  if (current.status === 'skipped') {
    return [current.localDuplicate ? t('upload.queue.localDuplicate') : t('upload.queue.skipped'), '']
  }
  return ['', '']
})
const barValue = computed(() => {
  if (props.item.status === 'done') return 100
  return props.item.progress * 100
})
const barTone = computed(() => {
  if (props.item.status === 'done') return 'success'
  if (props.item.status === 'error') return 'danger'
  return 'accent'
})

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
      <p class="au-metric text-xs text-ink-muted" data-testid="item-size">
        {{
          uploading
            ? t('upload.queue.sent', {
              done: formatBytes(item.progress * item.size, locale),
              total: formatBytes(item.size, locale),
            })
            : formatBytes(item.size, locale)
        }}
      </p>
      <!-- ranura de la barra: alto fijo, haya barra o no (un saltado no la
           lleva: ya estaba en la bandeja) -->
      <div class="mt-1 flex h-2 items-center" data-testid="item-bar-slot">
        <AuProgress
          v-if="item.status !== 'skipped'"
          class="w-full"
          size="sm"
          :value="barValue"
          :tone="barTone"
          :label="item.name"
          :live="uploading"
        />
      </div>
      <!-- una fila de detalle con su alto aunque esté vacía: la velocidad a la
           izquierda y lo que queda a la derecha, cada uno anclado a su lado, así
           que cambiar de longitud no recoloca al otro. Saltado/cancelado:
           informativo, no error -->
      <div class="flex items-start justify-between gap-3 text-xs text-ink-faint" data-testid="item-details">
        <p
          class="au-metric min-h-4"
          :class="{ 'whitespace-nowrap': uploading }"
          :data-testid="uploading ? 'item-speed' : item.status === 'canceled' ? 'item-canceled' : item.status === 'skipped' ? 'item-skipped' : 'item-metrics'"
        >{{ detailLines[0] || '\u00a0' }}</p>
        <p
          class="au-metric min-h-4 text-right"
          :class="{ 'whitespace-nowrap': uploading }"
          :data-testid="uploading ? 'item-eta' : 'item-retries'"
        >{{ detailLines[1] || '\u00a0' }}</p>
      </div>
      <p
        v-if="item.status === 'error'"
        class="text-xs text-danger"
        data-testid="item-error"
      >
        {{ errorText }}
      </p>
    </div>

    <!-- estado + acciones: dos ranuras de tamaño fijo (icono 24px, botón ≥40px)
         ocupen lo que ocupen, así que la columna del texto y su barra no
         cambian de ancho al pasar de en cola a subiendo o hecho -->
    <div class="flex shrink-0 items-center gap-1.5">
      <span class="grid size-6 shrink-0 place-items-center">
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
      </span>
      <span class="grid size-10 shrink-0 place-items-center">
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
      </span>
    </div>
  </li>
</template>
