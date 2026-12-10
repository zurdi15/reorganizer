<script setup lang="ts">
// Banda fina bajo el nav mientras hay un job vivo, fuera de Organizar (allí
// lo cuenta el asistente): el usuario puede irse al Historial o a Ajustes sin
// perder de vista el progreso, y un tap le devuelve a /organize. Alimentada
// por el store de jobs (WS):
//   - planning  → "Preparando · scanned/total" (plan-progress), o
//                 "Preparando…" si aún no llegó el primer tick
//   - planned   → "Plan listo para revisar · n archivos"
//   - running   → "Organizando · done/total" (counters de ejecución)
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { useJobsStore } from '@/stores/jobs'

const jobs = useJobsStore()
const router = useRouter()
const route = useRoute()
const { t } = useI18n()

// en Organizar sobra: el propio asistente enseña el paso y el progreso
const visible = computed(() => jobs.activeJob !== null && route.name !== 'organize')

const label = computed(() => {
  const job = jobs.activeJob
  if (!job) return ''
  // plan calculado esperando confirmación: aún no se está organizando nada
  if (job.status === 'planned') return t('shell.activeJobPlanned', { n: job.total })
  if (job.status === 'planning') {
    const plan = jobs.planProgress
    if (!plan) return t('shell.activeJobPreparing')
    return t('shell.activeJobPlanning', { scanned: plan.scanned, total: plan.total })
  }
  return t('shell.activeJob', { done: job.done, total: job.total })
})

function goOrganize() {
  router.push({ name: 'organize' })
}
</script>

<template>
  <!-- informativa pero tappable entera (target generoso, no un link chico
       dentro): un <button> de banda completa -->
  <button
    v-if="visible"
    type="button"
    class="bg-canvas block w-full border-b border-line px-4 py-1.5 text-center text-xs text-accent"
    data-testid="active-job-band"
    @click="goOrganize"
  >
    {{ label }}
  </button>
</template>
