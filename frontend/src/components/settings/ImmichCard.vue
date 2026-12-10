<script setup lang="ts">
// Integración Immich: credenciales + test de conexión + selector de librería.
// La API key llega SIEMPRE enmascarada ("****" + últimos 4) del server: el
// campo muestra esa máscara y solo un valor genuinamente nuevo (o vacío, que
// la borra) la sobrescribe — reenviar la máscara es un no-op (contrato PUT).
// "Probar conexión" usa las credenciales del formulario como override; si va
// bien, las persiste (GET /immich/libraries no acepta override: solo puede
// listar con credenciales guardadas) y carga las librerías en el AuSelect.
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuButton, AuCard, AuField, AuInput, AuSelect, AuSwitch, toast } from 'audhumla'

import type { ImmichLibrary } from '@/api/settings'
import { useSettingsStore } from '@/stores/settings'
import { toastApiError } from '@/utils/apiErrors'

const { t } = useI18n()
const store = useSettingsStore()

const enabled = ref(false)
const url = ref('')
const apiKey = ref('')
const libraryId = ref('')

const testing = ref(false)
const saving = ref(false)
const serverVersion = ref<string | null>(null)
const libraries = ref<ImmichLibrary[] | null>(null)

// siembra ÚNICA desde el store (un save de otra tarjeta también reemplaza
// settings — sin este guard, machacaría una edición a medias de este form)
let seeded = false
watch(
  () => store.settings,
  (settings) => {
    if (!settings || seeded) return
    seeded = true
    syncFrom(settings)
  },
  { immediate: true },
)

function syncFrom(settings: NonNullable<typeof store.settings>) {
  enabled.value = settings.immich_enabled
  url.value = settings.immich_url
  apiKey.value = settings.immich_api_key
  libraryId.value = settings.immich_library_id
}

// opciones del selector: las librerías reales (nombre, con el id debajo) si
// ya se cargaron; si no, el id guardado como única opción, para que el select
// no mienta en blanco
function libraryOptions() {
  if (libraries.value) {
    return libraries.value.map((library) => ({ value: library.id, label: library.name, description: library.id }))
  }
  return libraryId.value ? [{ value: libraryId.value, label: libraryId.value }] : []
}

// con Immich ya configurado, las librerías se piden solas al entrar: el
// selector enseña el nombre de la guardada en vez de su id. En silencio: si
// el servidor no responde, el botón de probar conexión lo contará.
// Una vez, cuando llegan los ajustes (puede ser después de montar).
let librariesRequested = false
watch(
  () => store.settings,
  async (settings) => {
    if (librariesRequested || !settings?.immich_url || !settings.immich_api_key) return
    librariesRequested = true
    try {
      libraries.value = await store.immichLibraries()
    } catch {
      // sin conexión: queda el id guardado y la pista de probar conexión
    }
  },
  { immediate: true },
)

async function testConnection() {
  if (testing.value) return
  // la prueba ya lista las librerías: la carga automática sobra
  librariesRequested = true
  testing.value = true
  serverVersion.value = null
  try {
    const result = await store.immichTest({ url: url.value.trim(), api_key: apiKey.value })
    serverVersion.value = result.version
    // persistir credenciales verificadas ANTES de listar librerías (el
    // endpoint de librerías solo mira las guardadas en DB)
    await store.save({ immich_url: url.value.trim(), immich_api_key: apiKey.value })
    if (store.settings) syncFrom(store.settings)
    libraries.value = await store.immichLibraries()
    toast.success(t('settings.immich.connected', { version: result.version }))
  } catch (error) {
    toastApiError(error)
  } finally {
    testing.value = false
  }
}

async function saveAll() {
  if (saving.value) return
  saving.value = true
  try {
    await store.save({
      immich_enabled: enabled.value,
      immich_url: url.value.trim(),
      immich_api_key: apiKey.value,
      immich_library_id: libraryId.value,
    })
    if (store.settings) syncFrom(store.settings)
    toast.success(t('settings.immich.saved'))
  } catch (error) {
    toastApiError(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AuCard :title="t('settings.immich.title')">
    <div class="flex flex-col gap-3">
      <AuSwitch v-model="enabled" class="py-2" data-testid="immich-enabled">
        {{ t('settings.immich.enabled') }}
      </AuSwitch>
      <AuField
        :label="t('settings.immich.url')"
        hint="https://immich.local"
        data-testid="immich-url"
      >
        <AuInput v-model="url" class="au-metric" autocomplete="off" />
      </AuField>
      <AuField :label="t('settings.immich.apiKey')" data-testid="immich-api-key">
        <AuInput v-model="apiKey" type="password" autocomplete="off" />
      </AuField>

      <div class="flex items-center gap-3">
        <AuButton variant="primary" :loading="testing" data-testid="immich-test" @click="testConnection">
          {{ t('settings.immich.test') }}
        </AuButton>
        <span v-if="serverVersion" class="text-sm text-success" data-testid="immich-version">
          {{ t('settings.immich.connected', { version: serverVersion }) }}
        </span>
      </div>

      <AuField :label="t('settings.immich.library')" :hint="libraries ? undefined : t('settings.immich.libraryHint')">
        <!-- buscador solo con listas largas: con pocas librerías sería ruido -->
        <AuSelect
          v-model="libraryId"
          :items="libraryOptions()"
          :searchable="libraryOptions().length > 15"
          data-testid="immich-library"
        />
      </AuField>

      <AuButton variant="primary" block :loading="saving" data-testid="immich-save" @click="saveAll">
        {{ t('settings.immich.save') }}
      </AuButton>
    </div>
  </AuCard>
</template>
