<script setup lang="ts">
// Grupo colapsable de la preview del plan: subcarpeta destino + contador en
// cabecera; filas con mini-thumb, origen → destino relativo en mono. Todo
// nombre de archivo se renderiza como NODO DE TEXTO (anti-XSS, el pecado
// documentado del Reorganizer viejo). Colapsado por defecto (mobile-first);
// las filas se montan al abrirlo por primera vez (AuDisclosure lazy).
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuDisclosure, AuIcon } from 'audhumla'

import { inputThumbUrl } from '@/api/input'
import type { JobItem } from '@/types/api'
import type { PlanGroup } from '@/utils/planGroups'
import { icons, type IconName } from '@/lib/icons'
import { sidecarTags } from '@/lib/sidecars'

const props = defineProps<{ group: PlanGroup }>()
const { t } = useI18n()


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
  <AuDisclosure
    :icon="icons.folder"
    :count="t('organize.fileCount', group.rows.length)"
    data-testid="plan-group"
  >
    <template #summary>
      <span class="au-metric block truncate" data-testid="plan-group-name">{{ label }}</span>
    </template>
    <ul class="-mx-3 -my-2" data-testid="plan-group-rows">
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
          class="size-8 shrink-0 rounded-inner border border-line object-cover"
          @error="markFailed(row.item.id)"
        />
        <span v-else class="flex size-8 shrink-0 items-center justify-center text-ink-faint">
          <AuIcon :icon="icons[fallbackIcon(row.item)]" />
        </span>
        <span class="au-metric min-w-0 flex-1 truncate text-xs text-ink">{{ row.item.source_path }}</span>
        <!-- su .LRF no se guarda: el clip avisa sin otra fila -->
        <AuIcon
          v-if="sidecarTags(row.item.sidecars)"
          :icon="icons.paperclip"
          size="xs"
          :label="t('organize.sidecars.discarded', { tags: sidecarTags(row.item.sidecars) })"
          class="shrink-0 text-ink-muted"
          data-testid="plan-row-sidecar"
        />
        <AuIcon :icon="icons['arrow-right']" size="xs" class="shrink-0 text-ink-faint" />
        <span class="au-metric min-w-0 flex-1 truncate text-right text-xs text-ink-muted">{{ row.relDest }}</span>
      </li>
    </ul>
  </AuDisclosure>
</template>
