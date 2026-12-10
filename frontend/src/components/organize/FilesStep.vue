<script setup lang="ts">
// Paso 1 del asistente: los archivos. Subir y repasar viven en la misma
// pantalla: la bandeja del servidor es la fuente (lo que llegó por otras vías
// también cuenta) y lo que se sube va cayendo en ella. Con la bandeja vacía y
// nada subiendo, la zona de subida ocupa la pantalla: es lo único que hacer.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuActionBar, AuButton, AuChip, AuDropzone, AuIconButton } from 'audhumla'

import InputGrid from './InputGrid.vue'
import UploadPanel from '@/components/upload/UploadPanel.vue'
import { icons } from '@/lib/icons'
import { useInputStore } from '@/stores/input'
import { useOrganizeStore } from '@/stores/organize'
import { useUploadsStore } from '@/stores/uploads'
import { toastApiError } from '@/utils/apiErrors'

const { t } = useI18n()
const input = useInputStore()
const uploads = useUploadsStore()
const organize = useOrganizeStore()

// la cola, o lo que no terminó de subirse la última vez que se abrió la app
const hasUploads = computed(() => uploads.items.length > 0 || uploads.interrupted.length > 0)
const hasFiles = computed(() => input.total > 0)
// la bandeja aún sin primera respuesta: ni losa grande ni rejilla vacía
const settling = computed(() => input.loading && !input.loaded)
const compactDropzone = computed(() => hasFiles.value || hasUploads.value || settling.value)

// accept="image/*,video/*" hace que Chrome en Android abra el Photo Picker del
// sistema, que LIMITA la multi-selección a ~100 (getPickImagesMaxLimit). En
// Android se omite el accept para usar el explorador clásico (sin tope); en
// iOS/desktop se conserva el filtro de galería (iOS no tiene ese límite).
const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
const pickerAccept = isAndroid ? undefined : 'image/*,video/*'

// recarga manual: el WS input-changed ya refresca solo; esto es el cinturón y
// tirantes para cuando alguien toca el folder por SSH/Samba
function refresh() {
  input.refresh().catch(toastApiError)
}
</script>

<template>
  <div class="flex flex-1 flex-col gap-4">

    <!-- la losa grande (~40dvh de diana con una mano) mientras no hay nada;
         una fila en cuanto hay archivos. Al pulsarla o arrastrar encima se
         ilumina con el acento (AuDropzone) -->
    <AuDropzone
      :label="compactDropzone ? t('upload.dropzone.addMore') : t('upload.dropzone.cta')"
      :hint="t('upload.dropzone.hint')"
      :accept="pickerAccept"
      :compact="compactDropzone"
      :icon="icons.upload"
      :class="!compactDropzone && 'min-h-[40dvh]'"
      data-testid="dropzone"
      @files="uploads.enqueue"
    />

    <UploadPanel v-if="hasUploads" />

    <section
      v-if="hasFiles || settling"
      class="flex flex-col gap-3"
      :aria-label="t('organize.files.inbox')"
    >
      <!-- título y refresco en una fila; el desglose debajo, que en móvil no
           cabe al lado sin empujar el botón a una línea suelta -->
      <div class="flex flex-col gap-2" data-testid="input-summary">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold">{{ t('organize.files.inbox') }}</h2>
          <AuIconButton
            :icon="icons.refresh"
            :label="t('organize.refresh')"
            :loading="input.loading"
            size="sm"
            data-testid="input-refresh"
            @click="refresh"
          />
        </div>
        <div v-if="input.summary" class="flex flex-wrap gap-1.5">
          <AuChip size="sm" tone="accent">{{ t('organize.summaryPhotos', input.summary.photo) }}</AuChip>
          <AuChip size="sm" tone="accent-2">{{ t('organize.summaryVideos', input.summary.video) }}</AuChip>
          <AuChip v-if="input.summary.unknown > 0" size="sm" tone="danger">
            {{ t('organize.summaryUnknown', input.summary.unknown) }}
          </AuChip>
        </div>
      </div>
      <InputGrid />
    </section>

    <AuActionBar class="-mx-4 mt-auto">
      <template #start>
        <span class="au-metric text-sm text-ink-muted" data-testid="files-bar-count">
          {{ t('organize.fileCount', input.total) }}
        </span>
      </template>
      <AuButton
        variant="primary"
        :icon-end="icons['arrow-right']"
        :disabled="!hasFiles"
        data-testid="files-next"
        @click="organize.goToDestination()"
      >
        {{ t('organize.files.next') }}
      </AuButton>
    </AuActionBar>
  </div>
</template>
