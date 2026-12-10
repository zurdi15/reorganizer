<script setup lang="ts">
// Tarjeta de un job del historial: cabecera compacta (pill de estado, modo,
// fecha relativa, dest en mono, contadores, chip Immich) que expande un
// acordeón inline con los items (NO una sheet: los listados pueden ser
// largos y merecen el scroll de la página). "Repetir con esta ruta" existe
// en TODO job sin importar su estado: los fallos se quedan en el input por
// diseño, así que re-ejecutar = organizar de nuevo (contrato con la vista
// Organizar: query param `dest`, nada más).
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { AuButton, AuChip, AuCollapse, AuIcon, AuMarquee } from 'audhumla'

import JobItemsList from './JobItemsList.vue'
import type { JobRead, JobStatus } from '@/types/api'
import { formatRelativeDate } from '@/utils/format'
import { icons, type IconName } from '@/lib/icons'
import { BADGE_TONES } from '@/lib/tones'

const props = defineProps<{ job: JobRead }>()

const { t, te, locale } = useI18n()
const router = useRouter()

// acordeón perezoso (AuCollapse, de Audhumla): se despliega y se repliega
// animado; los items se piden en la PRIMERA expansión y el panel queda
// montado para que replegar/expandir no re-descargue nada
const expanded = ref(false)
const panelId = useId()
// el panel no existe hasta la primera expansión: aria-controls solo apunta
// a él desde entonces
const opened = ref(false)
function toggle() {
  expanded.value = !expanded.value
  if (expanded.value) opened.value = true
}

interface PillSpec {
  variant: 'ok' | 'error' | 'neutral' | 'cobalt'
  key: string
  icon?: IconName
  iconClass?: string
  /** un punto en vez de icono; `live` lo hace latir (está pasando ahora) */
  dot?: 'live' | 'still'
}

// completed_with_errors va en neutral + icono warning en ámbar (terminó,
// pero pide mirar los errores). planning y running son la pill cobalto "en
// curso", con el punto latiendo; planned es un plan que nadie ha confirmado
// todavía: "por confirmar", quieto — no está pasando nada
const STATUS_PILLS: Record<JobStatus, PillSpec> = {
  completed: { variant: 'ok', key: 'completed', icon: 'check' },
  completed_with_errors: {
    variant: 'neutral',
    key: 'completedWithErrors',
    icon: 'warning',
    iconClass: 'text-accent',
  },
  cancelled: { variant: 'neutral', key: 'cancelled' },
  interrupted: { variant: 'neutral', key: 'interrupted' },
  discarded: { variant: 'neutral', key: 'discarded' },
  failed: { variant: 'error', key: 'failed' },
  planning: { variant: 'cobalt', key: 'inProgress', dot: 'live' },
  planned: { variant: 'neutral', key: 'pending', dot: 'still' },
  running: { variant: 'cobalt', key: 'inProgress', dot: 'live' },
}

const pill = computed(() => STATUS_PILLS[props.job.status])
// sin terminar no se ha movido nada: el chip de modo habla en infinitivo
// ("Mover") y los contadores (todos a cero) dejan paso al tamaño del lote
const finished = computed(() => !['planning', 'planned', 'running'].includes(props.job.status))
const modeKey = computed(() => (finished.value ? 'history.mode' : 'history.modePending'))

const IMMICH_CHIPS: Record<'ok' | 'failed' | 'skipped', { variant: 'ok' | 'error' | 'neutral'; icon?: IconName }> = {
  ok: { variant: 'ok', icon: 'check' },
  failed: { variant: 'error', icon: 'warning' },
  skipped: { variant: 'neutral' },
}
const immich = computed(() =>
  props.job.immich_status ? IMMICH_CHIPS[props.job.immich_status] : null,
)

const dateText = computed(() => formatRelativeDate(props.job.created_at, locale.value))
// la absoluta va en el title (tooltip/long-press): el relativo orienta, la
// absoluta desambigua
const dateTitle = computed(() => {
  const date = new Date(props.job.created_at)
  return Number.isNaN(date.getTime()) ? undefined : date.toLocaleString(locale.value)
})

// slug fatal del job (jobs `failed` — no confundir con el CONTADOR
// `errors`): resuelto contra errors.* con fallback al slug crudo, mismo
// criterio que los errores por item
const fatalError = computed(() => props.job.error)
function slugText(slug: string): string {
  const key = `errors.${slug}`
  return te(key) ? t(key) : slug
}

// contrato de integración con la vista Organizar: SOLO empujar la ruta con
// el query param — Organizar siembra su path builder desde ahí
function repeat() {
  void router.push({ name: 'organize', query: { dest: props.job.dest_path } })
}
</script>

<template>
  <article class="overflow-hidden rounded-card border border-line bg-surface shadow-raised" data-testid="job-card">
    <button
      type="button"
      class="au-press block w-full min-h-10 p-4 text-left"
      :aria-expanded="expanded ? 'true' : 'false'"
      :aria-controls="opened ? panelId : undefined"
      data-testid="job-card-toggle"
      @click="toggle"
    >
      <span class="flex items-center gap-2">
        <AuChip
          size="sm"
          :tone="BADGE_TONES[pill.variant]"
          :dot="pill.dot !== undefined"
          :live="pill.dot === 'live'"
          data-testid="job-status-pill"
        >
          <template v-if="pill.icon" #leading>
            <AuIcon :icon="icons[pill.icon]" size="xs" :class="pill.iconClass" />
          </template>
          {{ t(`history.status.${pill.key}`) }}
        </AuChip>
        <AuChip size="sm" tone="neutral" data-testid="job-mode">
          {{ t(`${modeKey}.${job.transfer_mode}`) }}
        </AuChip>
        <span class="ml-auto text-2xs text-ink-faint" :title="dateTitle" data-testid="job-date">
          {{ dateText }}
        </span>
        <AuIcon
          :icon="icons['chevron-down']"
          :class="expanded ? 'rotate-180' : ''"
          class="shrink-0 text-ink-faint transition-transform duration-base ease-bounce"
        />
      </span>

      <!-- ruta en mono, COMPLETA en una línea: si no cabe, se desplaza en
           bucle (AuMarquee) en vez de truncarse o partirse; SIEMPRE nodo de
           texto (anti-XSS) -->
      <AuMarquee
        class="au-metric mt-2 text-sm text-ink"
        :text="job.dest_path"
        :title="job.dest_path"
        data-testid="job-dest"
      />

      <!-- contadores desde los campos planos del JobRead del backend
           (done/errors/skipped); los que están a cero no aportan y se
           ocultan. No hay contador de duplicados en JobRead: solo se ve en
           el detalle de items -->
      <span class="mt-2 flex flex-wrap items-center gap-1.5">
        <AuChip v-if="!finished && job.status !== 'running'" size="sm" tone="neutral" data-testid="job-counter-total">
          {{ t('organize.fileCount', job.total) }}
        </AuChip>
        <AuChip v-else size="sm" tone="success" data-testid="job-counter-done">
          {{ t('history.counters.done', job.done) }}
        </AuChip>
        <AuChip size="sm" v-if="job.errors > 0" tone="danger" data-testid="job-counter-errors">
          {{ t('history.counters.errors', job.errors) }}
        </AuChip>
        <AuChip size="sm" v-if="job.skipped > 0" tone="neutral" data-testid="job-counter-skipped">
          {{ t('history.counters.skipped', job.skipped) }}
        </AuChip>
        <AuChip
          v-if="immich"
          size="sm"
          :tone="BADGE_TONES[immich.variant]"
          :icon="immich.icon ? icons[immich.icon] : undefined"
          data-testid="job-immich"
        >
          {{ t(`history.immich.${job.immich_status}`) }}
        </AuChip>
      </span>
    </button>

    <AuCollapse :id="panelId" :open="expanded" class="border-t border-line px-4 pb-4 pt-3" data-testid="job-card-panel">
      <p
        v-if="fatalError"
        class="mb-3 flex items-center gap-2 text-sm text-danger"
        data-testid="job-fatal-error"
      >
        <AuIcon :icon="icons.warning" class="shrink-0" />
        {{ slugText(fatalError) }}
      </p>

      <AuButton variant="secondary" block data-testid="job-repeat-btn" @click="repeat">
        {{ t('history.repeat') }}
        <AuIcon :icon="icons['arrow-right']" />
      </AuButton>

      <JobItemsList :job-id="job.id" class="mt-3" />
    </AuCollapse>
  </article>
</template>
