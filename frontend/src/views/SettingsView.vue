<script setup lang="ts">
// Vista de Ajustes (fase 13): tarjetas apiladas mobile-first. Las tres
// primeras dependen del server (settings + reglas, cargadas una vez vía
// ensureLoaded); Apariencia es local al dispositivo y se pinta siempre.
import { onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuSpinner } from 'audhumla'

import AppearanceCard from '@/components/settings/AppearanceCard.vue'
import GeneralCard from '@/components/settings/GeneralCard.vue'
import ImmichCard from '@/components/settings/ImmichCard.vue'
import RulesCard from '@/components/settings/RulesCard.vue'
import SessionCard from '@/components/settings/SessionCard.vue'
import SystemStatusCard from '@/components/settings/SystemStatusCard.vue'
import ToolsCard from '@/components/settings/ToolsCard.vue'
import { useSettingsStore } from '@/stores/settings'
import { toastApiError } from '@/utils/apiErrors'

const { t } = useI18n()
const store = useSettingsStore()

onMounted(() => {
  store.ensureLoaded().catch(toastApiError)
})
</script>

<template>
  <section class="flex flex-col gap-4">
    <!-- sin título visible: la sección ya la marca la navegación -->
    <h1 class="sr-only">
      {{ t('settings.title') }}
    </h1>
    <SystemStatusCard />

    <div v-if="!store.loaded" class="flex justify-center py-10">
      <AuSpinner :label="$t('common.loading')" size="2xl" class="text-accent" />
    </div>
    <template v-else>
      <RulesCard />
      <ImmichCard />
      <GeneralCard />
    </template>

    <ToolsCard />

    <AppearanceCard />

    <SessionCard />
  </section>
</template>
