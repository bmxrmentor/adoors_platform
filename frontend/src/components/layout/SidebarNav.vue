<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink } from 'vue-router';
import { KeyRound, LogOut } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import AppLogo from '@/components/ui/AppLogo.vue';
import ChangePasswordModal from '@/components/account/ChangePasswordModal.vue';
import { useNavCountsStore } from '@/stores/navCounts';
import { useSessionStore } from '@/stores/session';
import type { NavBadge } from '@/router/nav';
import { NAV, ROLE_LABEL } from '@/router/nav';
import { initials } from '@/utils/format';

/** Contenido ÚNICO del menú: lo pintan el sidebar de escritorio y la hoja del móvil (mismas opciones y permisos). */
defineEmits<{ navigate: []; logout: [] }>();
const session = useSessionStore();
const counts = useNavCountsStore();
const passwordOpen = ref(false);

/** Cantidad del globo de una opción (0 u oculto si no hay pendientes) */
const badgeOf = (kind?: NavBadge): number => (kind ? (counts[kind] ?? 0) : 0);
const badgeText = (n: number) => (n > 99 ? '99+' : String(n));
</script>

<template>
  <div class="flex h-full flex-col gap-3 text-on-navy">
    <div class="px-2"><AppLogo tone="light" class="w-28!" /></div>

    <nav aria-label="Navegación principal" class="flex flex-1 flex-col gap-3 overflow-y-auto">
      <section v-for="group in session.role ? NAV[session.role] : []" :key="group.title" class="rounded-2xl bg-white/5 p-2">
        <h2 class="t-label mb-1 px-2 uppercase tracking-wide text-arena">{{ group.title }}</h2>
        <ul class="flex flex-col gap-1">
          <li v-for="item in group.items" :key="item.to">
            <RouterLink
              :to="item.to"
              class="flex min-h-11 items-center gap-3 rounded-md px-3 md:min-h-9 md:py-1 transition-colors duration-[var(--t-fast)] [@media(hover:hover)]:hover:bg-white/10"
              active-class="bg-white/10 font-semibold"
              @click="$emit('navigate')"
            >
              <component :is="item.icon" class="size-5 shrink-0" aria-hidden="true" />
              <span class="min-w-0 flex-1">{{ item.label }}</span>
              <span
                v-if="badgeOf(item.badge) > 0"
                class="inline-flex min-w-6 shrink-0 items-center justify-center rounded-full bg-destructive px-1.5 text-xs font-semibold leading-6 text-destructive-foreground"
                :aria-label="`${badgeOf(item.badge)} pendientes`"
              >{{ badgeText(badgeOf(item.badge)) }}</span>
            </RouterLink>
          </li>
        </ul>
      </section>
    </nav>

    <RouterLink to="/" class="shrink-0 px-3 text-sm text-on-navy/70 transition-colors [@media(hover:hover)]:hover:text-on-navy" @click="$emit('navigate')">← Volver al sitio web</RouterLink>

    <div class="flex shrink-0 items-center gap-3 rounded-2xl bg-white/5 p-3">
      <span class="flex size-10 shrink-0 items-center justify-center rounded-full bg-arena font-semibold text-navy-deep" aria-hidden="true">{{ initials(session.user?.fullName ?? '') }}</span>
      <div class="min-w-0 flex-1">
        <p class="truncate font-semibold">{{ session.user?.fullName }}</p>
        <p class="t-body-sm text-on-navy/70">{{ session.role ? ROLE_LABEL[session.role] : '' }}</p>
      </div>
      <Button variant="ghost" size="icon" aria-label="Cambiar contraseña" title="Cambiar contraseña" class="text-on-navy" @click="passwordOpen = true"><KeyRound class="size-5" aria-hidden="true" /></Button>
      <Button variant="ghost" size="icon" aria-label="Cerrar sesión" class="text-on-navy" @click="$emit('logout')"><LogOut class="size-5" aria-hidden="true" /></Button>
    </div>
    <ChangePasswordModal v-model:open="passwordOpen" />
  </div>
</template>
