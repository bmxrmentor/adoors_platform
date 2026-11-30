<script setup lang="ts">
import { useRoute } from 'vue-router';
import EmptyState from '@/components/ui/EmptyState.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import { Hammer } from '@lucide/vue';

/** Pantalla que todavía no se construye: dice cuál spec la define (el flujo es spec-driven). */
const route = useRoute();
</script>

<template>
  <PageHeader :title="String(route.meta.title)" />
  <EmptyState title="Esta sección aún no está construida" :description="`Su comportamiento está definido en ${route.meta.spec}.`">
    <template #icon><Hammer class="size-10" /></template>
  </EmptyState>
</template>
