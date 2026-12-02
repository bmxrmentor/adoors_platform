<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { useGoBack } from '@/composables/useGoBack';

/** Encabezado de cada vista: control Volver (donde hay a dónde volver), título con su raya dorada y la acción principal. */
defineProps<{ title: string; description?: string }>();
const { canGoBack, goBack } = useGoBack();
</script>

<template>
  <header class="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div class="flex min-w-0 items-start gap-2">
      <Button v-if="canGoBack" variant="ghost" size="icon" class="-ml-2 shrink-0" aria-label="Volver" @click="goBack"><ArrowLeft aria-hidden="true" /></Button>
      <div class="min-w-0">
        <h1 class="t-h1 raya-arena">{{ title }}</h1>
        <p v-if="description" class="mt-3 text-muted-foreground">{{ description }}</p>
      </div>
    </div>
    <!-- Una acción primaria por pantalla -->
    <div v-if="$slots.action" class="shrink-0"><slot name="action" /></div>
  </header>
</template>
