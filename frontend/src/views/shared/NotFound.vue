<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { Button } from '@/components/ui/button';
import AppLogo from '@/components/ui/AppLogo.vue';
</script>

<template>
  <div class="fondo-reticula flex min-h-dvh flex-col items-center justify-center gap-4 bg-navy-deep px-4 text-center text-on-navy">
    <AppLogo tone="light" />
    <h1 class="t-h1">Esa página no existe</h1>
    <p class="text-on-navy/80">Revisa la dirección o vuelve al inicio.</p>
    <Button as-child><RouterLink to="/portal">Ir al inicio</RouterLink></Button>
  </div>
</template>
