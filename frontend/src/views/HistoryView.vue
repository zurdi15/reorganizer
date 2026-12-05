<script setup lang="ts">
// Historial (fase 13): lista de JobCards del más reciente al más antiguo
// (orden que ya garantiza el server, id desc). Sin job seleccionado ni
// subrutas: cada tarjeta expande su propio acordeón. La banda de "trabajo en
// curso" es un atajo sutil a /organize, donde vive el progreso real.
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import JobCard from '@/components/history/JobCard.vue'
import RgButton from '@/lib/RgButton.vue'
import RgEmpty from '@/lib/RgEmpty.vue'
import RgIcon from '@/lib/RgIcon.vue'
import RgSpinner from '@/lib/RgSpinner.vue'
import RgSelect from '@/lib/RgSelect.vue'
import { useJobsStore } from '@/stores/jobs'
import { toastApiError } from '@/utils/apiErrors'

const { t } = useI18n()
const router = useRouter()
const jobs = useJobsStore()

// el store no captura fallos de carga (contrato de oleada 3): aquí se
// convierten en toast + estado vacío con reintento, en vez de un throw mudo
const loadFailed = ref(false)
const statusFilter = ref('all')
const query = ref('')
const filteredHistory = computed(() => jobs.history.filter((job) => {
  const statusOk = statusFilter.value === 'all' || job.status === statusFilter.value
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
    <header class="mb-4 flex items-center justify-between gap-2">
      <h1 class="font-display font-semibold uppercase tracking-wider text-lg">
        {{ t('history.title') }}
      </h1>
      <!-- no hay icono "refresh" dedicado en el set: history (flecha
           circular) comunica lo mismo aquí -->
      <RgButton
        variant="ghost"
        :loading="jobs.historyLoading"
        :aria-label="t('history.refresh')"
        data-testid="history-refresh"
        @click="load"
      >
        <RgIcon name="refresh" :size="16" />
        <span class="hidden sm:inline">{{ t('history.refresh') }}</span>
      </RgButton>
    </header>
    <div class="mb-4 grid gap-2 sm:grid-cols-[1fr_12rem]">
      <input v-model="query" type="search" :placeholder="t('history.filters.search')"
        class="rg-form-control rounded-sm border border-line bg-stone px-3 py-2.5 text-ink"
        data-testid="history-search" />
      <RgSelect v-model="statusFilter" :label="t('history.filters.status')" :options="statusOptions" />
    </div>

    <RouterLink
      v-if="jobs.activeJob"
      :to="{ name: 'organize' }"
      class="rg-press mb-4 flex min-h-10 items-center gap-2 rounded-sm border border-cobalt/40 bg-cobalt/10 px-3 py-2 text-sm text-cobalt"
      data-testid="history-active-banner"
    >
      <RgIcon name="clock" :size="16" class="shrink-0" />
      <span>{{ t('history.activeBanner') }}</span>
      <RgIcon name="arrow-right" :size="16" class="ml-auto shrink-0" />
    </RouterLink>

    <div v-if="jobs.historyLoading && jobs.history.length === 0" class="flex justify-center py-10">
      <RgSpinner size="lg" />
    </div>

    <RgEmpty
      v-else-if="jobs.history.length === 0"
      icon="history"
      :message="loadFailed ? t('history.loadFailed') : t('history.empty')"
      :action-label="loadFailed ? t('common.retry') : t('history.emptyCta')"
      action-testid="history-empty-action"
      @action="onEmptyAction"
    />

    <ul v-else-if="filteredHistory.length > 0" class="space-y-3">
      <li v-for="job in filteredHistory" :key="job.id">
        <JobCard :job="job" />
      </li>
    </ul>
    <RgEmpty v-else icon="history" :message="t('history.filters.none')" />
  </section>
</template>
