<script setup lang="ts">
// Apariencia: tema (oscuro/claro/sistema) e idioma (es/en). Preferencias
// LOCALES al dispositivo (localStorage vía useColorScheme e i18n/applyLocale),
// sin backend — cada miembro de la casa ve la app a su gusto. Pie con la
// versión de la app: el workflow de release la inyecta desde el tag en
// VITE_APP_VERSION; en dev cae al version de package.json.
import { AuCard, AuSegmented, useColorScheme, type ColorSchemePreference } from 'audhumla'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import pkg from '../../../package.json'
import { applyLocale, type Locale } from '@/i18n'
import { THEME_KEY } from '@/utils/uiPrefs'

const { t, locale } = useI18n()
const { preference, setPreference } = useColorScheme({ storageKey: THEME_KEY })

// versión mostrada: la del tag (inyectada en el build) o package.json en dev
const appVersion = import.meta.env.VITE_APP_VERSION || pkg.version

const themeOptions = computed(() => [
  { value: 'dark' as const, label: t('settings.appearance.dark') },
  { value: 'light' as const, label: t('settings.appearance.light') },
  { value: 'system' as const, label: t('settings.appearance.system') },
])
const languageOptions = [
  { value: 'es' as const, label: 'ES' },
  { value: 'en' as const, label: 'EN' },
]

const themeModel = computed<ColorSchemePreference>({
  get: () => preference.value,
  set: (value) => setPreference(value),
})

// idioma: el locale vivo de vue-i18n ES el estado; applyLocale persiste
const languageModel = computed<Locale>({
  get: () => (locale.value === 'en' ? 'en' : 'es'),
  set: (value) => applyLocale(value),
})
</script>

<template>
  <AuCard :title="t('settings.appearance.title')">
    <div class="flex flex-col gap-4">
      <div class="flex flex-col gap-1.5">
        <span class="text-sm text-ink-muted">{{ t('settings.appearance.theme') }}</span>
        <AuSegmented
          v-model="themeModel"
          :items="themeOptions"
          :label="t('settings.appearance.theme')"
          class="w-full [&>button]:flex-1"
          data-testid="appearance-theme"
        />
      </div>
      <div class="flex flex-col gap-1.5">
        <span class="text-sm text-ink-muted">{{ t('settings.appearance.language') }}</span>
        <AuSegmented
          v-model="languageModel"
          :items="languageOptions"
          :label="t('settings.appearance.language')"
          class="w-full [&>button]:flex-1"
          data-testid="appearance-language"
        />
      </div>
      <p class="au-metric text-center text-xs text-ink-faint" data-testid="app-version">
        {{ t('settings.appearance.version', { version: appVersion }) }}
      </p>
    </div>
  </AuCard>
</template>
