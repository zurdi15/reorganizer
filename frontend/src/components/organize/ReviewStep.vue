<script setup lang="ts">
// Paso 3 del asistente: revisar el plan antes de tocar nada. Arriba, cuántos
// archivos van a dónde y cómo (modo y duplicados), plegado en una línea: los
// valores por defecto ya se eligen en Ajustes y rara vez se cambian para una
// organización concreta. Desplegado, cada opción con su explicación; cambiar
// una re-planifica (el backend descarta el plan obsoleto) sin que el
// desplegable se mueva de su sitio. Debajo, a dónde va cada
// archivo: el progreso del dry-run mientras el job está `planning`; en
// `planned`, los avisos fijados (sin regla → _unknown/, duplicados → la
// estrategia elegida) y los grupos por subcarpeta. La barra cierra el paso
// con un botón que dice exactamente lo que va a pasar: «Mover 39 archivos».
import { computed, ref, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuActionBar, AuButton, AuChip, AuDisclosure, AuField, AuProgress, AuSegmented, AuSpinner } from 'audhumla'

import PlanGroup from './PlanGroup.vue'
import { icons } from '@/lib/icons'
import { useJobsStore } from '@/stores/jobs'
import { useOrganizeStore } from '@/stores/organize'
import type { DuplicateStrategy, JobItem, TransferMode } from '@/types/api'
import { groupPlanItems, isUnknownDest } from '@/utils/planGroups'

const { t } = useI18n()
const organize = useOrganizeStore()
const jobs = useJobsStore()

const job = computed(() => organize.currentJob)
const planning = computed(() => job.value?.status === 'planning')
const destPath = computed(() => job.value?.dest_path ?? organize.destPath)
// re-planificando (opciones recién cambiadas): ejecutar espera al plan nuevo
const replanning = computed(() => organize.creating || planning.value)
const count = computed(() => job.value?.total ?? organize.planItems.length)
// mientras se re-planifica, el job nuevo aún no sabe cuántos son: el botón
// sigue diciendo los del último plan en vez de «Mover 0 archivos»
const shownCount = ref(0)
watchEffect(() => {
  if (!replanning.value) shownCount.value = count.value
})

// UNA pasada sobre los items del plan (hasta 2000). Los sin regla tienen su
// aviso con lista propia y salen de los grupos; las colisiones se quedan en
// el suyo (la anotación no cambia dónde acaba el archivo).
const partition = computed(() => {
  const dest = destPath.value
  const unknown: JobItem[] = []
  const collisions: JobItem[] = []
  const classified: JobItem[] = []
  for (const item of organize.planItems) {
    if (item.collision === true) collisions.push(item)
    if (isUnknownDest(item, dest)) unknown.push(item)
    else classified.push(item)
  }
  return { unknown, collisions, groups: groupPlanItems(classified, dest) }
})

const mode = computed<TransferMode>({
  get: () => organize.options.transfer_mode ?? job.value?.transfer_mode ?? 'move',
  set: (value) => void organize.updateOptions({ transfer_mode: value }),
})
const strategy = computed<DuplicateStrategy>({
  get: () => organize.options.duplicate_strategy ?? job.value?.duplicate_strategy ?? 'rename',
  set: (value) => void organize.updateOptions({ duplicate_strategy: value }),
})

const modeOptions = computed(() => [
  { value: 'move' as const, label: t('organize.confirm.modeMove') },
  { value: 'copy' as const, label: t('organize.confirm.modeCopy') },
])
const STRATEGY_KEYS = { rename: 'strategyRename', skip: 'strategySkip', overwrite: 'strategyOverwrite' } as const
const strategyOptions = computed(() =>
  (Object.keys(STRATEGY_KEYS) as DuplicateStrategy[]).map((value) => ({
    value,
    label: t(`organize.confirm.${STRATEGY_KEYS[value]}`),
  })),
)
// plegado: «Mover · renombrar duplicados», y si es lo de siempre o solo esta vez
const optionsSummary = computed(() =>
  t('organize.review.optionsSummary', {
    mode: t(`organize.review.summaryMode.${mode.value}`),
    strategy: t(`organize.review.summaryStrategy.${strategy.value}`),
  }),
)
const customized = computed(
  () => organize.options.transfer_mode !== undefined || organize.options.duplicate_strategy !== undefined,
)
const optionsOpen = ref(false)

const strategyLabel = computed(() => t(`organize.confirm.${STRATEGY_KEYS[job.value?.duplicate_strategy ?? 'rename']}`))

const commitLabel = computed(() =>
  t(mode.value === 'copy' ? 'organize.confirm.commitCopy' : 'organize.confirm.commitMove', shownCount.value),
)

function commit() {
  if (replanning.value || organize.executing || count.value === 0) return
  void organize.execute()
}

</script>

<template>
  <div class="flex flex-1 flex-col gap-4">
    <section class="flex flex-col gap-2" :aria-label="t('organize.review.options')">
      <!-- n archivos → destino: lo primero que hay que poder comprobar -->
      <p
        v-if="replanning"
        class="flex min-h-6 items-center gap-2 text-sm text-ink-muted"
        data-testid="confirm-replanning"
      >
        <AuSpinner :label="t('organize.confirm.replanning')" size="sm" class="text-accent" />
        {{ t('organize.confirm.replanning') }}
      </p>
      <p v-else class="au-metric min-h-6 text-sm wrap-break-word text-ink" data-testid="confirm-summary">
        {{ t('organize.review.summary', { n: count, path: destPath }, count) }}
      </p>

      <AuDisclosure v-model:open="optionsOpen" :icon="icons.gear" data-testid="review-options">
        <template #summary>
          <span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span class="font-medium text-ink" data-testid="review-options-summary">{{ optionsSummary }}</span>
            <AuChip size="sm" :tone="customized ? 'accent' : 'neutral'" data-testid="review-options-origin">
              {{ customized ? t('organize.review.customized') : t('organize.review.defaults') }}
            </AuChip>
          </span>
        </template>
        <div class="flex flex-col gap-4 py-2">
          <AuField :label="t('organize.confirm.mode')" :hint="t(`organize.review.modeHint.${mode}`)">
            <AuSegmented
              v-model="mode"
              :items="modeOptions"
              :label="t('organize.confirm.mode')"
              data-testid="confirm-mode"
              block
            />
          </AuField>
          <AuField :label="t('organize.confirm.strategy')" :hint="t(`organize.review.strategyHint.${strategy}`)">
            <AuSegmented
              v-model="strategy"
              :items="strategyOptions"
              :label="t('organize.confirm.strategy')"
              data-testid="confirm-strategy"
              block
            />
          </AuField>
          <p class="text-xs text-pretty text-ink-faint">{{ t('organize.review.defaultsHint') }}</p>
        </div>
      </AuDisclosure>
    </section>

    <section class="flex flex-col gap-2" :aria-label="t('organize.review.groups')">
      <h2 class="text-sm font-semibold">{{ t('organize.review.groups') }}</h2>

      <!-- dry-run en marcha: progreso del planner (plan-progress WS) -->
      <div
        v-if="planning || organize.creating"
        class="flex flex-col gap-3 rounded-card border border-line bg-surface p-4"
        data-testid="plan-planning"
      >
        <AuProgress
          :value="jobs.planProgress?.scanned"
          :max="jobs.planProgress?.total || 1"
          :indeterminate="!jobs.planProgress"
          :label="t('organize.plan.planning')"
          size="md"
        />
        <!-- sin botón de cancelar: «Atrás» ya lo es (el plan se descarta en
             cuanto termina de calcularse) -->
        <span class="au-metric text-sm text-ink-muted">
          {{
            jobs.planProgress
              ? t('organize.plan.planningProgress', { scanned: jobs.planProgress.scanned, total: jobs.planProgress.total })
              : t('organize.plan.planning')
          }}
        </span>
      </div>

      <AuProgress
        v-else-if="organize.planItemsLoading"
        indeterminate
        :label="t('organize.plan.itemsLoading')"
        data-testid="plan-items-loading"
      />

      <template v-else>
        <!-- avisos fijados, SIEMPRE antes de los grupos -->
        <AuDisclosure
          v-if="partition.unknown.length > 0"
          tone="danger"
          :icon="icons.warning"
          :title="t('organize.plan.unknownWarning', partition.unknown.length)"
          data-testid="plan-warning-unknown"
        >
          <ul data-testid="plan-warning-unknown-list">
            <li v-for="item in partition.unknown" :key="item.id" class="au-metric py-0.5 text-xs break-all">
              {{ item.source_path }}
            </li>
          </ul>
        </AuDisclosure>
        <AuDisclosure
          v-if="partition.collisions.length > 0"
          tone="warning"
          :icon="icons.warning"
          :title="t('organize.plan.collisionWarning', { n: partition.collisions.length, strategy: strategyLabel }, partition.collisions.length)"
          data-testid="plan-warning-collisions"
        >
          <ul data-testid="plan-warning-collisions-list">
            <li v-for="item in partition.collisions" :key="item.id" class="au-metric py-0.5 text-xs break-all">
              {{ item.source_path }}
            </li>
          </ul>
        </AuDisclosure>
        <p v-if="organize.planItems.length === 0" class="text-sm text-ink-muted" data-testid="plan-empty">
          {{ t('organize.plan.empty') }}
        </p>
        <PlanGroup v-for="group in partition.groups" :key="group.subfolder" :group="group" />
      </template>
    </section>

    <AuActionBar class="rg-organize-action-bar -mx-4 mt-auto">
      <template #start>
        <AuButton :icon="icons['arrow-left']" data-testid="plan-back" @click="organize.backToCompose()">
          {{ t('organize.review.back') }}
        </AuButton>
      </template>
      <AuButton
        variant="primary"
        :loading="organize.executing"
        :disabled="replanning || shownCount === 0"
        data-testid="confirm-commit"
        @click="commit"
      >
        {{ commitLabel }}
      </AuButton>
    </AuActionBar>
  </div>
</template>
