<script setup lang="ts">
// La cola de subidas fila a fila. Virtualizada: con 2000 ficheros en cola,
// montar 2000 filas cuesta caro (crear los componentes y su DOM es justo lo
// que content-visibility NO ahorra) y además se queda en memoria. Se montan
// las visibles más un margen; por debajo del umbral del composable la lista
// va entera. La ventana la calcula useVirtualRows, de Audhumla.
import { computed } from 'vue'
import { useVirtualRows } from 'audhumla'

import UploadQueueItem from './UploadQueueItem.vue'
import { useUploadsStore } from '@/stores/uploads'

// Alto ESTIMADO de una fila (miniatura de 56px + su margen): las filas miden
// distinto (un nombre largo parte en dos líneas, un error va debajo), así que
// el composable mide cada una al pintarla y recuerda su alto por id
const ROW_HEIGHT_PX = 80

const uploads = useUploadsStore()

const itemCount = computed(() => uploads.items.length)
const { listEl, start, end, padTop, padBottom } = useVirtualRows(itemCount, {
  rowHeight: ROW_HEIGHT_PX,
  keyOf: (index) => uploads.items[index]?.id ?? index,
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
