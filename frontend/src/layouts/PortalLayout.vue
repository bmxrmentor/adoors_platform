<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Menu } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import AppLogo from '@/components/ui/AppLogo.vue';
import SidebarNav from '@/components/layout/SidebarNav.vue';
import PendingPaymentsBanner from '@/components/payments/PendingPaymentsBanner.vue';
import InstallAppBanner from '@/components/layout/InstallAppBanner.vue';
import { useNavCountsStore } from '@/stores/navCounts';
import { useSessionStore } from '@/stores/session';
import { useBreakpoint } from '@/composables/useBreakpoint';
import { useNotify } from '@/composables/useNotify';
import { useOnline } from '@/composables/useOnline';

const session = useSessionStore();
const route = useRoute();
const router = useRouter();
const notify = useNotify();
const online = useOnline();
const { isDesktop } = useBreakpoint();
const drawer = ref(false);
const navCounts = useNavCountsStore();

// Globos del menú: al entrar, cada 60 s y al cambiar de pantalla (para que se actualicen tras mover una orden).
// El instalador no tiene globos.
const REFRESH_MS = 60_000;
let timer: ReturnType<typeof setInterval> | undefined;
const refreshCounts = () => session.role && session.role !== 'INSTALLER' && navCounts.refresh();
onMounted(() => {
  refreshCounts();
  timer = setInterval(refreshCounts, REFRESH_MS);
});
onBeforeUnmount(() => {
  clearInterval(timer);
  navCounts.reset();
});
watch(() => route.fullPath, refreshCounts);

// Al navegar o al pasar a escritorio la hoja se cierra
watch(() => route.fullPath, () => (drawer.value = false));
watch(isDesktop, (desktop) => desktop && (drawer.value = false));

// Un rol que abrió una pantalla ajena vuelve a su inicio con este aviso
watch(
  () => route.query.denied,
  (denied) => {
    if (!denied) return;
    notify.error('No tienes acceso a esa sección');
    router.replace({ query: {} });
  },
  { immediate: true },
);

const logout = async () => {
  await session.logout();
  router.push({ name: 'login' });
};
</script>

<template>
  <div class="min-h-dvh">
    <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-3 focus:text-primary-foreground">Saltar al contenido</a>
    <div v-if="!online" role="status" class="sticky top-0 z-[var(--z-nav)] bg-destructive px-4 py-2 text-center font-semibold text-destructive-foreground">Sin conexión</div>

    <!-- Barra superior: solo en móvil y tablet -->
    <header class="fondo-reticula sticky top-0 z-[var(--z-nav)] flex items-center justify-between bg-navy-deep px-4 py-2 md:hidden">
      <AppLogo tone="light" class="w-30" />
      <Button variant="ghost" size="icon" aria-label="Abrir menú" class="text-on-navy" @click="drawer = true"><Menu class="size-6" aria-hidden="true" /></Button>
    </header>

    <!-- Escritorio: sidebar fijo. Móvil: la misma navegación en una hoja lateral -->
    <aside class="fondo-reticula fixed inset-y-0 left-0 z-[var(--z-nav)] hidden w-[var(--sidebar-w)] overflow-y-auto bg-navy-deep p-4 md:block">
      <SidebarNav @logout="logout" />
    </aside>
    <Sheet v-model:open="drawer">
      <SheetContent side="left" class="fondo-reticula w-[85vw] max-w-[var(--sidebar-w)] border-none bg-navy-deep p-4 text-on-navy [&>button]:text-on-navy">
        <SheetTitle class="sr-only">Menú</SheetTitle>
        <SheetDescription class="sr-only">Navegación principal</SheetDescription>
        <SidebarNav @navigate="drawer = false" @logout="logout" />
      </SheetContent>
    </Sheet>

    <main id="main" class="mx-auto w-full max-w-[var(--max-content)] px-4 py-6 sm:px-6 md:ml-[var(--sidebar-w)] md:w-[calc(100%-var(--sidebar-w))] md:max-w-none md:px-8 md:py-8 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <InstallAppBanner />
      <PendingPaymentsBanner v-if="session.isOperations" />
      <RouterView />
    </main>
  </div>
</template>
