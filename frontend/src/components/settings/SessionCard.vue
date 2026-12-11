<script setup lang="ts">
import { AuButton, AuCard } from 'audhumla'
import { useI18n } from 'vue-i18n'

import { useSessionStore } from '@/stores/session'
import { toastApiError } from '@/utils/apiErrors'

const { t } = useI18n()
const session = useSessionStore()
</script>

<template>
  <AuCard v-if="session.user" :title="t('settings.session.title')">
    <div class="flex items-center justify-between gap-3">
      <span class="min-w-0 truncate text-sm text-ink-muted">
        {{ t('settings.session.signedInAs', { user: session.user }) }}
      </span>
      <AuButton data-testid="logout-btn" @click="session.logout().catch(toastApiError)">
        {{ t('settings.session.logout') }}
      </AuButton>
    </div>
  </AuCard>
</template>
