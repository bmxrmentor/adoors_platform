<script setup lang="ts">
defineProps<{ title: string; description?: string }>();
</script>

<template>
  <div class="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card px-6 py-10 text-center">
    <div v-if="$slots.icon" class="text-muted-foreground" aria-hidden="true"><slot name="icon" /></div>
    <h3 class="t-h3">{{ title }}</h3>
    <p v-if="description" class="max-w-prose text-muted-foreground">{{ description }}</p>
    <div v-if="$slots.action" class="mt-1"><slot name="action" /></div>
  </div>
</template>
