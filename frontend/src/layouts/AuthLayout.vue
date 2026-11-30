<script setup lang="ts">
import AppLogo from '@/components/ui/AppLogo.vue';
</script>

<template>
  <div class="fondo-reticula flex min-h-dvh flex-col items-center justify-center bg-navy-deep px-4 py-10">
    <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:rounded-md focus:bg-primary focus:px-4 focus:py-3 focus:text-primary-foreground">Saltar al contenido</a>
    <AppLogo tone="light" class="mb-8" />
    <main id="main" class="w-full max-w-md rounded-2xl bg-card p-6 shadow-2xl sm:p-8">
      <RouterView />
    </main>
    <p class="t-body-sm mt-6 text-on-navy/70">Portal operativo · acceso para personal autorizado</p>
  </div>
</template>
