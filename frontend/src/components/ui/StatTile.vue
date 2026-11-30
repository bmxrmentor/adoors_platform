<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ label: string; value: string | number; tone?: 'default' | 'alert' | 'positive'; hint?: string }>();
const aria = computed(() => `${props.value} ${props.label}`);
const tones = { default: 'text-foreground', alert: 'text-destructive', positive: 'text-profit-positive' };
</script>

<template>
  <div role="group" :aria-label="aria" class="rounded-xl border bg-card p-4 shadow-sm sm:p-5">
    <p :class="['font-numero text-3xl font-semibold tabular-nums', tones[tone ?? 'default']]">{{ value }}</p>
    <p class="t-label mt-1 text-muted-foreground">{{ label }}</p>
    <p v-if="hint" class="t-body-sm mt-1 text-muted-foreground">{{ hint }}</p>
  </div>
</template>
