<script setup lang="ts">
// Utilidad de Ajustes: busca los .LRF de DJI que quedaron en la biblioteca de
// antes de que Reorganizer dejara de guardarlos, y los borra. Los que están
// junto a su vídeo se van por defecto (son una copia del mismo clip); los
// sueltos, que quizá sean lo único que queda de ese clip, solo si se marcan.
// El borrado va en dos pasos dentro del diálogo, como el de la bandeja.
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  AuAlert,
  AuButton,
  AuCheckbox,
  AuDialog,
  AuDisclosure,
  AuEmptyState,
  AuIcon,
  AuSpinner,
  formatBytes,
  toast,
} from 'audhumla'

import { deleteLrf, scanLrf } from '@/api/maintenance'
import { icons } from '@/lib/icons'
import type { LrfScan } from '@/types/api'
import { resolveApiErrorMessage, toastApiError } from '@/utils/apiErrors'

const open = defineModel<boolean>('open', { default: false })

const { t, locale } = useI18n()

const scan = ref<LrfScan | null>(null)
const scanning = ref(false)
const scanError = ref<string | null>(null)
const includeOrphans = ref(false)
const confirming = ref(false)
const deleting = ref(false)
const failed = ref<string[]>([])

// se busca al abrir, y cada vez: la biblioteca pudo cambiar entre medias
watch(
  open,
  (value) => {
    if (value) void search()
  },
  { immediate: true },
)

async function search() {
  scanning.value = true
  scanError.value = null
  confirming.value = false
  try {
    scan.value = await scanLrf()
    includeOrphans.value = false
  } catch (error) {
    scanError.value = resolveApiErrorMessage(error)
  } finally {
    scanning.value = false
  }
}

const size = (bytes: number) => formatBytes(bytes, locale.value)
const orphanCount = computed(() => scan.value?.orphans.length ?? 0)
const empty = computed(() => scan.value !== null && scan.value.paired === 0 && orphanCount.value === 0)

// lo que se borraría con lo marcado ahora
const target = computed(() => {
  const s = scan.value
  if (!s) return { n: 0, bytes: 0 }
  return includeOrphans.value
    ? { n: s.paired + s.orphans.length, bytes: s.paired_bytes + s.orphan_bytes }
    : { n: s.paired, bytes: s.paired_bytes }
})

async function confirmDelete() {
  if (deleting.value) return
  deleting.value = true
  try {
    const result = await deleteLrf(includeOrphans.value)
    failed.value = result.failed
    toast.success(t('settings.tools.lrf.deleted', { n: result.deleted, size: size(result.bytes) }, result.deleted))
    await search()
  } catch (error) {
    toastApiError(error)
    confirming.value = false
  } finally {
    deleting.value = false
  }
}

// al cerrar se olvida el aviso de los que fallaron: la próxima búsqueda los
// vuelve a encontrar si siguen ahí
watch(open, (value) => {
  if (!value) failed.value = []
})
</script>

<template>
  <AuDialog v-model:open="open" :title="t('settings.tools.lrf.dialogTitle')">
    <div class="flex flex-col gap-4" data-testid="lrf-cleanup">
      <div v-if="scanning && !scan" class="flex items-center gap-2 py-6 text-sm text-ink-muted" data-testid="lrf-scanning">
        <AuSpinner :label="t('settings.tools.lrf.scanning')" class="text-accent" />
        <span>{{ t('settings.tools.lrf.scanning') }}</span>
      </div>

      <AuAlert v-else-if="scanError" tone="danger" data-testid="lrf-error">
        {{ scanError }}
        <template #actions>
          <AuButton size="sm" @click="search">{{ t('settings.tools.lrf.again') }}</AuButton>
        </template>
      </AuAlert>

      <template v-else-if="scan">
        <AuAlert v-if="failed.length > 0" tone="warning" data-testid="lrf-failed">
          {{ t('settings.tools.lrf.failed', { n: failed.length }, failed.length) }}
          <span v-for="path in failed" :key="path" class="au-metric block break-all text-xs">{{ path }}</span>
        </AuAlert>

        <AuEmptyState
          v-if="empty"
          :icon="icons.check"
          :title="t('settings.tools.lrf.none')"
          data-testid="lrf-none"
        />

        <template v-else>
          <!-- los prescindibles: copia del mismo clip junto a su vídeo -->
          <div v-if="scan.paired > 0" class="flex items-start gap-3" data-testid="lrf-paired">
            <AuIcon :icon="icons.paperclip" class="mt-0.5 text-ink-muted" />
            <div class="min-w-0 flex-1">
              <p class="flex items-baseline justify-between gap-3 text-sm text-ink">
                <span>{{ t('settings.tools.lrf.paired', { n: scan.paired }, scan.paired) }}</span>
                <span class="au-metric shrink-0">{{ size(scan.paired_bytes) }}</span>
              </p>
              <p class="text-xs text-ink-muted">{{ t('settings.tools.lrf.pairedHint') }}</p>
            </div>
          </div>

          <!-- los sueltos: quizá lo único de ese clip, fuera salvo que se marquen -->
          <div v-if="orphanCount > 0" class="flex items-start gap-3" data-testid="lrf-orphans">
            <AuIcon :icon="icons.warning" class="mt-0.5 text-warning" />
            <div class="flex min-w-0 flex-1 flex-col gap-2">
              <div>
                <p class="flex items-baseline justify-between gap-3 text-sm text-ink">
                  <span>{{ t('settings.tools.lrf.orphans', { n: orphanCount }, orphanCount) }}</span>
                  <span class="au-metric shrink-0">{{ size(scan.orphan_bytes) }}</span>
                </p>
                <p class="text-xs text-ink-muted">{{ t('settings.tools.lrf.orphansHint') }}</p>
              </div>
              <AuCheckbox v-model="includeOrphans" :disabled="deleting" data-testid="lrf-include-orphans">
                {{ t('settings.tools.lrf.includeOrphans', { n: orphanCount }, orphanCount) }}
              </AuCheckbox>
              <AuDisclosure :title="t('settings.tools.lrf.showOrphans')" :count="orphanCount">
                <ul class="flex flex-col gap-1">
                  <li
                    v-for="orphan in scan.orphans"
                    :key="orphan.path"
                    class="flex items-baseline justify-between gap-3 text-xs"
                  >
                    <span class="au-metric min-w-0 break-all text-ink">{{ orphan.path }}</span>
                    <span class="au-metric shrink-0 text-ink-muted">{{ size(orphan.bytes) }}</span>
                  </li>
                </ul>
              </AuDisclosure>
            </div>
          </div>

          <AuDisclosure
            :title="t('settings.tools.lrf.folders')"
            :icon="icons.folder"
            :count="scan.folders.length"
            data-testid="lrf-folders"
          >
            <ul class="flex flex-col gap-1">
              <li
                v-for="folder in scan.folders"
                :key="folder.path"
                class="flex items-baseline justify-between gap-3 text-xs"
                data-testid="lrf-folder"
              >
                <span class="au-metric min-w-0 truncate text-ink" :title="folder.path">
                  {{ folder.path || t('settings.tools.lrf.root') }}
                </span>
                <span class="au-metric shrink-0 text-ink-muted">
                  {{ t('settings.tools.lrf.folderCount', { n: folder.paired + folder.orphans }) }} · {{ size(folder.bytes) }}
                </span>
              </li>
            </ul>
          </AuDisclosure>

          <!-- borrado en dos pasos: el primer toque arma la confirmación -->
          <div v-if="target.n > 0" class="flex flex-col gap-2">
            <AuButton
              v-if="!confirming"
              variant="secondary"
              tone="danger"
              block
              :disabled="scanning"
              data-testid="lrf-delete"
              @click="confirming = true"
            >
              {{ t('settings.tools.lrf.delete', { n: target.n, size: size(target.bytes) }, target.n) }}
            </AuButton>
            <template v-else>
              <p class="text-center text-sm text-danger">{{ t('settings.tools.lrf.deleteWarning') }}</p>
              <AuButton
                variant="primary"
                tone="danger"
                block
                :loading="deleting"
                data-testid="lrf-delete-confirm"
                @click="confirmDelete"
              >
                {{ t('settings.tools.lrf.deleteConfirm') }}
              </AuButton>
              <AuButton variant="secondary" block :disabled="deleting" @click="confirming = false">
                {{ t('common.cancel') }}
              </AuButton>
            </template>
          </div>
        </template>
      </template>
    </div>
  </AuDialog>
</template>
