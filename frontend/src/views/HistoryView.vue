<script setup lang="ts">
// Historial (fase 13): lista de JobCards del más reciente al más antiguo
// (orden que ya garantiza el server, id desc). Sin job seleccionado ni
// subrutas: cada tarjeta expande su propio acordeón. La banda de "trabajo en
// curso" es un atajo sutil a /organize, donde vive el progreso real.
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { AuButton, AuEmptyState, AuField, AuIcon, AuInput, AuSelect, AuSpinner } from 'audhumla'

import JobCard from '@/components/history/JobCard.vue'
import { useJobsStore } from '@/stores/jobs'
import type { JobStatus } from '@/types/api'
import { toastApiError } from '@/utils/apiErrors'
import { icons } from '@/lib/icons'

const { t } = useI18n()
const router = useRouter()
const jobs = useJobsStore()

// el store no captura fallos de carga (contrato de oleada 3): aquí se
// convierten en toast + estado vacío con reintento, en vez de un throw mudo
const loadFailed = ref(false)
const statusFilter = ref('all')
const query = ref('')
// «Todos» deja fuera los planes descartados: previsualizaciones que nunca se
// ejecutaron (cada «Atrás» desde Revisar deja uno). Siguen a mano con su
// propio filtro. «En curso» abarca los tres estados vivos.
const LIVE: readonly JobStatus[] = ['planning', 'planned', 'running']
function matchesStatus(status: JobStatus): boolean {
  switch (statusFilter.value) {
    case 'all':
      return status !== 'discarded'
    case 'running':
      return LIVE.includes(status)
    default:
      return status === statusFilter.value
  }
}

const filteredHistory = computed(() => jobs.history.filter((job) => {
  const statusOk = matchesStatus(job.status)
  const q = query.value.trim().toLocaleLowerCase()
  return statusOk && (!q || job.dest_path.toLocaleLowerCase().includes(q))
}))
const statusOptions = computed(() => [
  { value: 'all', label: t('history.filters.all') },
  { value: 'completed', label: t('history.status.completed') },
  { value: 'completed_with_errors', label: t('history.status.completedWithErrors') },
  { value: 'failed', label: t('history.status.failed') },
  { value: 'cancelled', label: t('history.status.cancelled') },
  { value: 'running', label: t('history.status.inProgress') },
  { value: 'discarded', label: t('history.status.discarded') },
])

async function load() {
  loadFailed.value = false
  try {
    await jobs.loadHistory()
  } catch (error) {
    loadFailed.value = true
    toastApiError(error)
  }
}

onMounted(load)

// el CTA del vacío cambia de papel según el porqué del vacío: sin trabajos →
// a organizar; fallo de red → reintentar aquí mismo
function onEmptyAction() {
  if (loadFailed.value) void load()
  else void router.push({ name: 'organize' })
}
</script>

<template>
  <section>
    <!-- sin título visible: la sección ya la marca la navegación; el h1 queda
         para lectores de pantalla y Actualizar se une a los filtros -->
    <h1 class="sr-only">
      {{ t('history.title') }}
    </h1>
    <div class="mb-4 flex flex-wrap gap-2">
      <AuField :label="t('history.filters.search')" hide-label class="min-w-0 basis-full sm:flex-1 sm:basis-0">
        <AuInput v-model="query" type="search" clearable :placeholder="t('history.filters.search')" data-testid="history-search" />
      </AuField>
      <AuSelect v-model="statusFilter" :items="statusOptions" :label="t('history.filters.status')" class="min-w-0 flex-1 sm:w-48 sm:flex-none" />
      <!-- cargando, el spinner ocupa el sitio del icono: el botón no cambia
           de tamaño ni de forma. Estirado al alto de la fila: el de los
           campos, algo mayor que el de un botón -->
      <AuButton
        :icon="icons.refresh"
        :loading="jobs.historyLoading"
        :aria-label="t('history.refresh')"
        class="h-auto self-stretch pointer-coarse:h-auto"
        data-testid="history-refresh"
        @click="load"
      >
        <span class="hidden sm:inline">{{ t('history.refresh') }}</span>
      </AuButton>
    </div>

    <RouterLink
      v-if="jobs.activeJob"
      :to="{ name: 'organize' }"
      class="au-press mb-4 flex min-h-10 items-center gap-2 rounded-ctl border border-accent-2/40 bg-accent-2/10 px-3 py-2 text-sm text-accent-2"
      data-testid="history-active-banner"
    >
      <AuIcon :icon="icons.clock" class="shrink-0" />
      <span>{{ t('history.activeBanner') }}</span>
      <AuIcon :icon="icons['arrow-right']" class="ml-auto shrink-0" />
    </RouterLink>

    <div v-if="jobs.historyLoading && jobs.history.length === 0" class="flex justify-center py-10">
      <AuSpinner :label="$t('common.loading')" size="2xl" class="text-accent" />
    </div>

    <AuEmptyState
      v-else-if="jobs.history.length === 0"
      :icon="icons.history"
      :title="loadFailed ? t('history.loadFailed') : t('history.empty')"
    >
      <template #actions>
        <AuButton variant="primary" data-testid="history-empty-action" @click="onEmptyAction">
          {{ loadFailed ? t('common.retry') : t('history.emptyCta') }}
        </AuButton>
      </template>
    </AuEmptyState>

    <ul v-else-if="filteredHistory.length > 0" class="space-y-3">
      <li v-for="job in filteredHistory" :key="job.id">
        <JobCard :job="job" />
      </li>
    </ul>
    <AuEmptyState v-else :icon="icons.history" :title="t('history.filters.none')" />
  </section>
</template>
