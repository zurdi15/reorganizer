<script setup lang="ts">
// Vista Organizar: el asistente de cuatro pasos sobre la máquina de etapas del
// store organize — archivos (subir + bandeja) → destino → revisar el plan →
// organizar. El paso sale del store: si al entrar hay un job vivo
// (state-sync), el store lo adopta y la vista aterriza directa en su paso.
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { AuSteps } from 'audhumla'

import DestinationStep from '@/components/organize/DestinationStep.vue'
import FilesStep from '@/components/organize/FilesStep.vue'
import JobProgressPanel from '@/components/organize/JobProgressPanel.vue'
import ReviewStep from '@/components/organize/ReviewStep.vue'
import { useInputStore } from '@/stores/input'
import { useOrganizeStore, type WizardStep } from '@/stores/organize'
import { toastApiError } from '@/utils/apiErrors'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const input = useInputStore()
const organize = useOrganizeStore()

const steps = computed(() =>
  (['files', 'destination', 'review', 'organize'] as const).map((value) => ({
    value,
    label: t(`organize.steps.${value}`),
  })),
)

// atrás desde los pasos hechos: con el plan en pie, volver lo descarta
const navigable = computed(() => organize.stage === 'compose' || organize.stage === 'plan')

function goTo(step: WizardStep) {
  if (step !== 'files' && step !== 'destination') return
  if (organize.stage === 'plan') organize.backToCompose(step)
  else if (step === 'files') organize.goToFiles()
  else organize.goToDestination()
}

onMounted(() => {
  input.refresh().catch(toastApiError)
  // contrato con el historial ("Repetir con esta ruta"): ?dest=<ruta> siembra
  // el builder — los segmentos inválidos se descartan en setFromPath — y la
  // query se limpia de la URL para que un reload no re-siembre
  const dest = route.query.dest
  if (typeof dest === 'string' && dest.length > 0) {
    organize.setFromPath(dest)
    void router.replace({ query: {} })
  }
})
</script>

<template>
  <section class="flex flex-1 flex-col gap-4">
    <!-- sin título visible: la sección ya la marca la navegación; el h1 queda
         para lectores de pantalla -->
    <header class="flex flex-col gap-3">
      <h1 class="sr-only">
        {{ t('organize.title') }}
      </h1>
      <AuSteps
        :steps="steps"
        :current="organize.wizardStep"
        :complete="organize.stage === 'done'"
        :navigable="navigable"
        :label="t('organize.steps.label')"
        class="rg-organize-steps"
        data-testid="organize-steps"
        @select="goTo"
      />
    </header>

    <!-- un paso por pantalla, cada uno con su barra de acciones al pie -->
    <FilesStep v-if="organize.wizardStep === 'files'" />
    <DestinationStep v-else-if="organize.wizardStep === 'destination'" />
    <ReviewStep v-else-if="organize.wizardStep === 'review'" />
    <JobProgressPanel v-else />
  </section>
</template>
