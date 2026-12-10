<script setup lang="ts">
// Compositor del destino (la pieza central del flujo Organizar — nunca fuerza
// estructura): un breadcrumb "estás aquí" con los segmentos confirmados como
// chips mono eliminables (+ `..` subir un nivel) SOBRE el navegador del árbol
// real de salida (OutputTreeBrowser: lista visible de subcarpetas + creación
// de carpeta nueva), y debajo la preview de la ruta completa. El detalle de
// carga/filtrado/creación vive en OutputTreeBrowser.vue; aquí solo se orquesta
// la ruta confirmada (store organize) y se muestra dónde estás en el árbol.
import { useI18n } from 'vue-i18n'
import { AuIcon } from 'audhumla'

import OutputTreeBrowser from './OutputTreeBrowser.vue'
import { useOrganizeStore } from '@/stores/organize'
import { icons } from '@/lib/icons'

const { t } = useI18n()
const organize = useOrganizeStore()
</script>

<template>
  <div class="flex flex-col gap-3">
    <!-- breadcrumb "estás aquí": raíz (icono, vuelve arriba) + segmentos
         confirmados como chips mono eliminables + `..`. Sin el `/output`
         literal: solo importa la ruta bajo output. Targets ≥40px. -->
    <div class="flex flex-wrap items-center gap-1.5" data-testid="dest-chips">
      <button
        type="button"
        class="au-press inline-flex min-h-10 items-center rounded-ctl border border-line bg-canvas px-2.5 text-ink-faint hover:border-line-strong hover:text-ink"
        :aria-label="t('organize.tree.root')"
        :title="t('organize.tree.root')"
        data-testid="dest-root"
        @click="organize.setFromPath('')"
      >
        <AuIcon :icon="icons['folder-open']" />
      </button>
      <template v-for="(segment, i) in organize.destSegments" :key="`${i}-${segment}`">
        <span class="text-ink-faint" aria-hidden="true">/</span>
        <button
          type="button"
          class="au-press au-metric inline-flex min-h-10 items-center gap-1.5 rounded-ctl border border-line bg-canvas px-2.5 text-sm text-ink hover:border-danger hover:text-danger"
          :aria-label="t('organize.builder.removeSegment', { segment })"
          data-testid="dest-chip"
          @click="organize.removeSegment(i)"
        >
          <span>{{ segment }}</span>
          <AuIcon :icon="icons.x" size="xs" />
        </button>
      </template>
      <button
        v-if="organize.destSegments.length > 0"
        type="button"
        class="au-press au-metric inline-flex min-h-10 items-center rounded-ctl border border-line bg-canvas px-2.5 text-sm text-ink-muted hover:border-line-strong hover:text-ink"
        :aria-label="t('organize.builder.up')"
        data-testid="dest-up"
        @click="organize.removeLastSegment()"
      >
        ..
      </button>
    </div>

    <!-- navegador del árbol real de /output + creación de carpeta nueva -->
    <OutputTreeBrowser />

    <!-- preview de la ruta compuesta, RELATIVA a output (sin el prefijo
         informativo) -->
    <!-- dónde acaba cada archivo, en una frase: la carpeta elegida y, dentro,
         la subcarpeta de su regla -->
    <p
      v-if="organize.destPath"
      class="text-sm text-pretty text-ink-muted"
      data-testid="dest-preview"
    >
      {{ t('organize.destination.explain', { path: organize.destPath }) }}
    </p>
  </div>
</template>
