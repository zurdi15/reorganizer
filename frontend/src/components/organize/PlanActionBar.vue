<script setup lang="ts">
// Barra de acción fija de la etapa plan: hermana de la de compose. El motivo
// es el mismo — los botones vivían al final de la tarjeta, DEBAJO de los
// grupos y de los avisos expandibles; desplegar «sin regla» con cientos de
// archivos los mandaba a tomar viento. Aquí quedan siempre a un dedo, con el
// recuento de lo que se va a ejecutar a la vista.
import { useI18n } from 'vue-i18n'
import { AuButton, AuIcon } from 'audhumla'

import { useOrganizeStore } from '@/stores/organize'
import { icons } from '@/lib/icons'

defineProps<{
  // archivos del plan: lo que se va a mover/copiar si se confirma
  count: number
}>()
const emit = defineEmits<{ organize: [] }>()

const { t } = useI18n()
const organize = useOrganizeStore()
</script>

<template>
  <footer class="rg-sticky-bar bg-canvas z-10 -mx-4 border-t border-line px-4 py-3">
    <div class="flex items-center gap-2">
      <AuButton variant="secondary" data-testid="plan-back" @click="organize.backToCompose()">
        {{ t('organize.plan.back') }}
      </AuButton>
      <!-- qué se va a ejecutar, en el mismo sitio donde se pulsa ejecutar -->
      <span
        class="au-metric min-w-0 flex-1 truncate text-center text-sm text-ink-muted"
        data-testid="plan-bar-count"
      >
        {{ t('organize.fileCount', count) }}
      </span>
      <AuButton
        variant="primary"
        class="shrink-0"
        :disabled="count === 0"
        data-testid="plan-organize"
        @click="emit('organize')"
      >
        {{ t('organize.plan.organizeCta') }}
        <AuIcon :icon="icons['arrow-right']" />
      </AuButton>
    </div>
  </footer>
</template>
