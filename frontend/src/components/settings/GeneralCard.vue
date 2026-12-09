<script setup lang="ts">
// Ajustes de usuario: duplicados al SUBIR (efecto inmediato en la bandeja) y
// los defaults de los jobs (duplicados al organizar y mover/copiar). Se
// persisten al cambiar el segmento, sin botón de guardar. El toast de
// confirmación va con debounce: dos taps seguidos → un solo aviso.
import { computed, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuCard, AuSegmented, toast } from 'audhumla'

import { useSettingsStore } from '@/stores/settings'
import type { DuplicateStrategy, TransferMode, UploadDuplicateStrategy } from '@/types/api'
import { toastApiError } from '@/utils/apiErrors'

const { t } = useI18n()
const store = useSettingsStore()

// al subir no existe «sobrescribir»: pisar un archivo aún sin organizar sería
// perder datos en silencio (el backend tampoco lo acepta)
const uploadDuplicateOptions = computed(() => [
  { value: 'skip', label: t('settings.general.skip') },
  { value: 'rename', label: t('settings.general.rename') },
])
const duplicateOptions = computed(() => [
  { value: 'rename', label: t('settings.general.rename') },
  { value: 'skip', label: t('settings.general.skip') },
  { value: 'overwrite', label: t('settings.general.overwrite') },
])
const transferOptions = computed(() => [
  { value: 'move', label: t('settings.general.move') },
  { value: 'copy', label: t('settings.general.copy') },
])

let toastTimer: ReturnType<typeof setTimeout> | null = null
onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer)
})

// toast de "guardado" con debounce: se re-arma en cada cambio y solo suena
// cuando el usuario deja de tocar (600 ms)
function scheduleSavedToast() {
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toast.success(t('settings.saved')), 600)
}

async function persist(partial: Parameters<typeof store.save>[0]) {
  try {
    await store.save(partial)
    scheduleSavedToast()
  } catch (error) {
    toastApiError(error)
  }
}

// modelos computados sobre el store: leer del server, escribir persiste
const uploadDuplicateStrategy = computed({
  get: () => store.settings?.upload_duplicate_strategy ?? 'skip',
  set: (value: string) => {
    void persist({ upload_duplicate_strategy: value as UploadDuplicateStrategy })
  },
})
const duplicateStrategy = computed({
  get: () => store.settings?.default_duplicate_strategy ?? 'rename',
  set: (value: string) => {
    void persist({ default_duplicate_strategy: value as DuplicateStrategy })
  },
})
const transferMode = computed({
  get: () => store.settings?.default_transfer_mode ?? 'move',
  set: (value: string) => {
    void persist({ default_transfer_mode: value as TransferMode })
  },
})
</script>

<template>
  <AuCard :title="t('settings.general.title')">
    <div class="flex flex-col gap-4">
      <div class="flex flex-col gap-1.5">
        <span class="text-sm text-ink-muted">{{ t('settings.general.uploadDuplicates') }}</span>
        <AuSegmented
          v-model="uploadDuplicateStrategy"
          :items="uploadDuplicateOptions"
          :label="t('settings.general.uploadDuplicates')"
          data-testid="general-upload-duplicates"
          class="w-full [&>button]:flex-1"
        />
        <span class="text-xs text-ink-faint">{{ t('settings.general.uploadDuplicatesHint') }}</span>
      </div>
      <div class="flex flex-col gap-1.5">
        <span class="text-sm text-ink-muted">{{ t('settings.general.duplicates') }}</span>
        <AuSegmented
          v-model="duplicateStrategy"
          :items="duplicateOptions"
          :label="t('settings.general.duplicates')"
          data-testid="general-duplicates"
          class="w-full [&>button]:flex-1"
        />
      </div>
      <div class="flex flex-col gap-1.5">
        <span class="text-sm text-ink-muted">{{ t('settings.general.transfer') }}</span>
        <AuSegmented
          v-model="transferMode"
          :items="transferOptions"
          :label="t('settings.general.transfer')"
          data-testid="general-transfer"
          class="w-full [&>button]:flex-1"
        />
      </div>
    </div>
  </AuCard>
</template>
