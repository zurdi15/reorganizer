<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { AuMenu, type AuMenuEntry } from 'audhumla'

import { icons } from '@/lib/icons'
import { useSessionStore } from '@/stores/session'
import { toastApiError } from '@/utils/apiErrors'

// Lo que cuelga del usuario: Ajustes y la salida. Dos disparadores distintos
// (pie del rail y barra inferior), un solo menú. Sin login configurado no hay
// de qué salir y se queda en Ajustes.
defineProps<{ side?: 'top' | 'bottom'; align?: 'start' | 'end' }>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const router = useRouter()
const session = useSessionStore()

const entries = computed<AuMenuEntry[]>(() => [
  { label: t('shell.nav.settings'), icon: icons.gear, onSelect: () => void router.push({ name: 'settings' }) },
  ...(session.user
    ? ([
        { type: 'separator' },
        { label: t('shell.account.logout'), icon: icons.logout, onSelect: () => void session.logout().catch(toastApiError) },
      ] satisfies AuMenuEntry[])
    : []),
])
</script>

<template>
  <AuMenu
    v-model:open="open"
    :items="entries"
    :title="session.user ?? t('shell.account.title')"
    :side="side"
    :align="align"
    :restore-focus="false"
  >
    <template #trigger>
      <slot />
    </template>
  </AuMenu>
</template>
