<script setup lang="ts">
// La cola de subidas fila a fila. Virtualizada: con 2000 ficheros en cola,
// montar 2000 filas cuesta caro (crear los componentes y su DOM es justo lo
// que content-visibility NO ahorra) y además se queda en memoria. Se montan
// las visibles más un margen; por debajo del umbral del composable la lista
// va entera.
import { computed } from 'vue'

import UploadQueueItem from './UploadQueueItem.vue'
import { useVirtualRows } from '@/composables/useVirtualRows'
import { useUploadsStore } from '@/stores/uploads'

// Alto de una fila (h-18 = 72px con su borde) como ESTIMACIÓN inicial: el
// composable lo corrige midiendo la primera fila pintada. Lo que sí es
// contrato es que TODAS las filas midan igual (alto fijo de UploadQueueItem).
const ROW_HEIGHT_PX = 72

const uploads = useUploadsStore()

const itemCount = computed(() => uploads.items.length)
const { listEl, start, end, padTop, padBottom } = useVirtualRows(itemCount, {
  rowHeight: ROW_HEIGHT_PX,
})
const visibleItems = computed(() => uploads.items.slice(start.value, end.value))
</script>

<template>
  <!-- el padding de arriba y abajo reserva el hueco de las filas NO montadas:
       el alto total de la lista y la barra de scroll siguen siendo los de la
       cola completa -->
  <ul
    ref="listEl"
    :style="{ paddingTop: `${padTop}px`, paddingBottom: `${padBottom}px` }"
    data-testid="upload-queue"
  >
    <UploadQueueItem
      v-for="item in visibleItems"
      :key="item.id"
      :item="item"
      @retry="uploads.retry"
      @cancel="uploads.cancel"
    />
  </ul>
</template>
