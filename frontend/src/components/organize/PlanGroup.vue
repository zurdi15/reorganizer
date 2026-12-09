<script setup lang="ts">
// Grupo colapsable de la preview del plan: subcarpeta destino + contador en
// cabecera; filas con mini-thumb, origen → destino relativo en mono. Todo
// nombre de archivo se renderiza como NODO DE TEXTO (anti-XSS, el pecado
// documentado del Reorganizer viejo). Colapsado por defecto (mobile-first).
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuIcon } from 'audhumla'

import { inputThumbUrl } from '@/api/input'
import type { JobItem } from '@/types/api'
import type { PlanGroup } from '@/utils/planGroups'
import { icons, type IconName } from '@/lib/icons'

const props = defineProps<{ group: PlanGroup }>()
const { t } = useI18n()

const open = ref(false)

// thumbs rotas (o media_type desconocido) caen a icono, nunca al icono roto
// del navegador
const failedThumbs = ref(new Set<number>())
function markFailed(id: number) {
  failedThumbs.value = new Set(failedThumbs.value).add(id)
}

function showThumb(item: JobItem): boolean {
  return (
    (item.media_type === 'photo' || item.media_type === 'video') && !failedThumbs.value.has(item.id)
  )
}

function fallbackIcon(item: JobItem): IconName {
  if (item.media_type === 'video') return 'video'
  if (item.media_type === 'photo') return 'photo'
  return 'warning'
}

const label = computed(() => props.group.subfolder || t('organize.plan.rootGroup'))
</script>

<template>
  <div class="rounded-ctl border border-line bg-canvas">
    <button
      type="button"
      class="flex min-h-10 w-full items-center justify-between gap-2 px-3 py-2 text-left"
      :aria-expanded="open ? 'true' : 'false'"
      data-testid="plan-group-toggle"
      @click="open = !open"
    >
      <span class="flex min-w-0 items-center gap-2">
        <AuIcon :icon="icons.folder" class="shrink-0 text-ink-faint" />
        <span class="au-metric truncate text-sm text-ink" data-testid="plan-group-name">{{ label }}</span>
      </span>
      <span class="flex shrink-0 items-center gap-2">
        <span class="au-metric text-sm text-ink-muted" data-testid="plan-group-count">
          {{ t('organize.fileCount', group.rows.length) }}
        </span>
        <AuIcon
          :icon="icons['chevron-down']"
          :class="open && 'rotate-180'"
          class="text-ink-faint transition-transform"
        />
      </span>
    </button>
    <ul v-if="open" class="border-t border-line" data-testid="plan-group-rows">
      <li
        v-for="row in group.rows"
        :key="row.item.id"
        class="flex items-center gap-2 px-3 py-1.5"
        data-testid="plan-row"
      >
        <img
          v-if="showThumb(row.item)"
          :src="inputThumbUrl(row.item.source_path)"
          alt=""
          loading="lazy"
          decoding="async"
          class="h-8 w-8 shrink-0 rounded-inner border border-line object-cover"
          @error="markFailed(row.item.id)"
        />
        <span v-else class="flex h-8 w-8 shrink-0 items-center justify-center text-ink-faint">
          <AuIcon :icon="icons[fallbackIcon(row.item)]" />
        </span>
        <span class="au-metric min-w-0 flex-1 truncate text-xs text-ink">{{ row.item.source_path }}</span>
        <AuIcon :icon="icons['arrow-right']" size="xs" class="shrink-0 text-ink-faint" />
        <span class="au-metric min-w-0 flex-1 truncate text-right text-xs text-ink-muted">{{ row.relDest }}</span>
      </li>
    </ul>
  </div>
</template>
