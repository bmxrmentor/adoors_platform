<script setup lang="ts">
import { useOnline } from '@/composables/useOnline';

const online = useOnline();
</script>

<template>
  <div v-if="!online" id="offline-banner" role="status" class="sticky top-0 z-[var(--z-nav)] bg-destructive px-4 py-2 text-center font-semibold text-destructive-foreground">
    Sin conexión
  </div>
</template>
