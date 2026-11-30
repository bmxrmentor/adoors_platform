<script setup lang="ts">
defineProps<{ title: string; description?: string }>();
</script>

<template>
  <header class="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <h1 class="t-h1 raya-arena">{{ title }}</h1>
      <p v-if="description" class="mt-3 text-muted-foreground">{{ description }}</p>
    </div>
    <!-- Una acción primaria por pantalla -->
    <div v-if="$slots.action" class="shrink-0"><slot name="action" /></div>
  </header>
</template>
