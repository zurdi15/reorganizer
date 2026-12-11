<script setup lang="ts">
import { AuAlert, AuButton, AuLoginScreen } from 'audhumla'
import { useI18n } from 'vue-i18n'

import { icons } from '@/lib/icons'
import { SSO_LOGIN_URL } from '@/stores/session'

const { t } = useI18n()
// el callback OIDC vuelve con ?sso=failed cuando no puede abrir sesión
const failed = new URLSearchParams(window.location.search).has('sso')
</script>

<template>
  <AuLoginScreen title="Reorganizer" :description="t('shell.login.description')" logo="/favicon.svg">
    <AuAlert v-if="failed" tone="danger" class="mb-3">{{ t('shell.login.failed') }}</AuAlert>
    <AuButton as="a" :href="SSO_LOGIN_URL" variant="primary" size="lg" block :icon="icons.login">SSO</AuButton>
  </AuLoginScreen>
</template>
