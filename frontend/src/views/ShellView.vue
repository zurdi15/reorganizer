<script setup lang="ts">
// Shell de la app con identidad PROPIA de Reorganizer (herramienta de
// fototeca / cuarto oscuro), deliberadamente DISTINTA del shell de berserk
// del que se portó. Se retiran sus firmas: la barra superior centrada con
// subrayado deslizante, el slab CTA elevado con glow ámbar, el indicador por
// 1/4 del móvil y el gesto de swipe entre secciones.
//
// En su lugar:
//   - desktop (≥sm): RAIL VERTICAL a la izquierda (patrón Lightroom/gestor de
//     medios) — marca arriba, filas ancho completo, la fila activa marcada
//     con filo ámbar + relleno bg-surface-raised + texto ámbar (NO subrayado).
//   - móvil (<sm): AuBottomNav, barra inferior de items iguales; una píldora
//     ámbar viaja detrás del icono activo al cambiar de sección. Publica su
//     alto medido como --au-dock-bottom (la barra de acciones se pega justo
//     encima, sin rendija).
//   - subidas en curso: badge ámbar discreto en el item Organizar, donde
//     viven (n/total en el rail, punto en la barra inferior).
import { computed, h, ref, watch, type FunctionalComponent } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import { AuAvatar, AuBottomNav, AuIcon, type AuBottomNavItem } from 'audhumla'

import ActiveJobBand from '@/components/shell/ActiveJobBand.vue'
import UserMenu from '@/components/shell/UserMenu.vue'
import { useSessionStore } from '@/stores/session'
import { useUploadsStore } from '@/stores/uploads'
import { icons, type IconName } from '@/lib/icons'

// 2 secciones: subir es el primer paso de Organizar, no una pestaña aparte, y
// Ajustes cuelga del menú de usuario. El rail de desktop y la barra inferior
// de móvil comparten este array.
const items: { name: string; label: string; icon: IconName }[] = [
  { name: 'organize', label: 'shell.nav.organize', icon: 'folder-open' },
  { name: 'history', label: 'shell.nav.history', icon: 'history' },
]

const route = useRoute()
const uploads = useUploadsStore()
const session = useSessionStore()
const { t } = useI18n()

const userName = computed(() => session.user ?? t('shell.account.title'))
const railMenuOpen = ref(false)
const bottomMenuOpen = ref(false)

// los mismos items para la barra inferior; el punto ámbar de subidas en curso
// va en Organizar, visible desde cualquier sección
const bottomItems = computed<AuBottomNavItem[]>(() => [
  ...items.map((item) => ({
    value: item.name,
    label: t(item.label),
    icon: icons[item.icon],
    to: { name: item.name },
    badge: item.name === 'organize' && uploads.active ? true : undefined,
    badgeLabel: item.name === 'organize' ? t('shell.uploadsActiveLabel') : undefined,
  })),
  // sin `to`: no navega, abre el menú
  { value: 'account', label: userName.value, icon: icons.gear },
])
// Ajustes se abre desde el menú de usuario, así que marca ese hueco
const activeSection = computed(() => {
  if (route.name === 'settings') return 'account'
  return typeof route.name === 'string' ? route.name : undefined
})

const NavTarget: FunctionalComponent<{ to?: object }> = (props, { attrs, slots }) =>
  props.to
    ? h(RouterLink, { ...attrs, to: props.to }, slots)
    : h('button', { ...attrs, type: 'button' }, slots.default?.())
NavTarget.props = ['to']
NavTarget.inheritAttrs = false

function onBottomSelect(value: string) {
  if (value === 'account') bottomMenuOpen.value = true
}

// <main> es el ÚNICO scroller de la app y las vistas fluyen. El reset de
// scroll al cambiar de sección se hace aquí, explícito, sobre el PATH.
// Asignación directa a scrollTop (no scrollTo()): mismo efecto y happy-dom la
// soporta sin mock.
const mainEl = ref<HTMLElement | null>(null)
watch(() => route.path, () => {
  if (mainEl.value) mainEl.value.scrollTop = 0
})
</script>

<template>
  <!-- el marco ocupa la caja de lo fijo (fixed inset-0), no 100dvh: en el
       móvil dvh y lo fijo pueden no coincidir mientras se mueve la barra del
       navegador, y la barra de acciones acababa debajo de la de navegación -->
  <div class="fixed inset-0 flex">
    <!-- RAIL VERTICAL (desktop): dos columnas — rail fijo + columna de
         contenido. hidden en móvil; ahí manda la barra inferior. -->
    <aside class="hidden sm:flex sm:flex-col w-56 shrink-0 border-r border-line bg-surface">
      <!-- marca: apertura de cámara ámbar + wordmark en la tipografía display
           (identidad fototeca/cuarto oscuro, no chat/workout) -->
      <div class="flex items-center gap-2.5 px-4 h-14 border-b border-line">
        <svg
          class="text-accent shrink-0"
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z" />
          <path d="M14.31 8L20.05 17.94" />
          <path d="M9.69 8L21.17 8" />
          <path d="M7.38 12L13.12 2.06" />
          <path d="M9.69 16L3.95 6.06" />
          <path d="M14.31 16L2.83 16" />
          <path d="M16.62 12L10.88 21.94" />
        </svg>
        <span class="font-display text-lg font-semibold tracking-tight text-ink">
          {{ $t('shell.appName') }}
        </span>
      </div>
      <!-- filas de navegación: fila ancho completo (icono + etiqueta), target
           generoso. active-state por comparación de route.name (RouterLink ya
           pone aria-current="page" en el enlace activo). -->
      <nav
        class="flex-1 flex flex-col gap-1 p-2"
        :aria-label="$t('shell.nav.label')"
        data-testid="rail-nav"
      >
        <RouterLink
          v-for="item in items"
          :key="item.name"
          :to="{ name: item.name }"
          class="relative flex items-center gap-3 rounded-ctl pl-4 pr-3 py-2.5 text-sm transition-colors"
          :class="route.name === item.name
            ? 'bg-surface-raised text-accent font-medium'
            : 'text-ink-muted hover:bg-surface-raised hover:text-ink'"
        >
          <!-- filo ámbar de la fila activa: marca vertical en el borde, NO un
               subrayado deslizante (firma berserk retirada) -->
          <span
            v-if="route.name === item.name"
            class="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-pill bg-accent"
            aria-hidden="true"
          />
          <AuIcon :icon="icons[item.icon]" size="lg" />
          <span>{{ $t(item.label) }}</span>
          <!-- badge de subidas en curso (reemplaza al slab CTA con glow):
               n/total del lote, visible desde cualquier sección -->
          <span
            v-if="item.name === 'organize' && uploads.active"
            class="ml-auto au-metric text-2xs px-1.5 py-0.5 rounded-pill bg-accent/15 text-accent"
            data-testid="upload-badge-rail"
          >{{ $t('shell.uploadsActive', { done: uploads.processed, total: uploads.total }) }}</span>
        </RouterLink>
      </nav>
      <!-- pie del rail: quién ha entrado; de ahí cuelgan Ajustes y la salida -->
      <div class="p-2 border-t border-line">
        <UserMenu v-model:open="railMenuOpen" side="top" align="start">
          <button
            type="button"
            class="flex w-full cursor-pointer items-center gap-3 rounded-ctl pl-3 pr-2 py-2 text-left text-sm transition-colors"
            :class="route.name === 'settings'
              ? 'bg-surface-raised text-accent font-medium'
              : 'text-ink-muted hover:bg-surface-raised hover:text-ink'"
            data-testid="rail-user"
          >
            <AuAvatar :name="userName" size="lg" />
            <span class="min-w-0 flex-1 truncate">{{ userName }}</span>
            <AuIcon :icon="icons['chevron-down']" class="rotate-180" />
          </button>
        </UserMenu>
      </div>
    </aside>

    <!-- columna de contenido: banda de job activo (arriba, visible en toda la
         app) + el único scroller <main>. min-w-0 para que el rail no se
         comprima cuando una vista trae contenido ancho. -->
    <div class="flex-1 min-w-0 flex flex-col">
      <!-- banda de job activo: al inicio de la columna de contenido; navega a
           /organize al tocarla (ver ActiveJobBand.vue) -->
      <ActiveJobBand />
      <!-- EL MODELO DE SCROLL (estable, heredado): <main> es el ÚNICO scroller
           de la app, a ancho completo (la columna centrada vive en el wrapper
           de abajo). Las vistas FLUYEN (altura por contenido) y su chrome se
           pega con sticky top-0 contra este scrollport. -->
      <main
        ref="mainEl"
        class="flex-1 min-h-0 overflow-y-auto rg-scroll-stable w-full"
      >
        <!-- wrapper de FLUJO — columna centrada, al menos tan alta como el
             scroller para que la barra de acciones de un paso corto quede al
             pie. au-dock-pb deja un respiro al final (la barra inferior ya no
             tapa nada: va después del <main>), salvo si la vista termina en
             una AuActionBar: ahí el respiro haría que la barra pegada saltase
             al llegar al final del scroll. -->
        <div class="au-dock-pb mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 pt-4">
          <RouterView />
        </div>
      </main>

      <!-- BARRA INFERIOR (móvil), EN EL FLUJO tras el <main>: el scroller acaba
           justo donde empieza la barra, así que la barra de acciones se apoya
           en ella por construcción. Oculta en desktop: ahí el dock vuelve a 0 -->
      <AuBottomNav
        class="sm:hidden"
        :items="bottomItems"
        :active="activeSection"
        :as="NavTarget"
        @select="onBottomSelect"
        :fixed="false"
        :label="$t('shell.nav.label')"
        data-testid="bottom-nav"
      >
        <template #icon="{ item, active }">
          <AuAvatar v-if="item.value === 'account'" :name="userName" size="md" />
          <AuIcon v-else :icon="item.icon" size="lg" :class="active ? 'text-accent' : 'text-ink-muted'" />
        </template>
      </AuBottomNav>
      <UserMenu v-model:open="bottomMenuOpen">
        <span hidden />
      </UserMenu>
    </div>
  </div>
</template>
