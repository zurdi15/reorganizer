<script setup lang="ts">
// Paso 2 del asistente: la carpeta de destino. El árbol del output, las
// sugerencias (EXIF y recientes) y, en la barra, el paso siguiente.
// Previsualizar espera a que terminen las subidas: el plan es una foto de la
// bandeja y lo que aún no ha llegado se quedaría fuera.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuActionBar, AuButton, AuCard } from 'audhumla'

import DestinationBuilder from './DestinationBuilder.vue'
import SuggestionChips from './SuggestionChips.vue'
import { icons } from '@/lib/icons'
import { useOrganizeStore } from '@/stores/organize'
import { useUploadsStore } from '@/stores/uploads'

const { t } = useI18n()
const organize = useOrganizeStore()
const uploads = useUploadsStore()

const waitingUploads = computed(() => uploads.active)
// dest_path nunca puede ir vacío al backend
const disabled = computed(() => organize.destSegments.length === 0 || waitingUploads.value)
</script>

<template>
  <div class="flex flex-1 flex-col gap-4">
    <p class="text-sm text-ink-muted">{{ t('organize.destination.intro') }}</p>

    <AuCard :title="t('organize.builder.title')">
      <div class="flex flex-col gap-3">
        <DestinationBuilder />
        <SuggestionChips />
      </div>
    </AuCard>

    <AuActionBar class="rg-organize-action-bar -mx-4 mt-auto">
      <template #start>
        <AuButton
          :icon="icons['arrow-left']"
          data-testid="destination-back"
          @click="organize.goToFiles()"
        >
          {{ t('organize.destination.back') }}
        </AuButton>
      </template>
      <!-- la ruta no se repite aquí: ya está en las migas y en la frase de la
           tarjeta. Solo el motivo por el que aún no se puede seguir -->
      <template v-if="waitingUploads" #status>
        <p class="truncate text-xs sm:text-center" data-testid="destination-waiting">
          {{ t('organize.destination.waitingUploads', { done: uploads.processed, total: uploads.total }) }}
        </p>
      </template>
      <AuButton
        variant="primary"
        :icon-end="icons['arrow-right']"
        :loading="organize.creating"
        :disabled="disabled"
        data-testid="organize-preview-cta"
        @click="organize.createPlan()"
      >
        {{ t('organize.destination.next') }}
      </AuButton>
    </AuActionBar>
  </div>
</template>
