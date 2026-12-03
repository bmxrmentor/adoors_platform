<script setup lang="ts">
import { computed } from 'vue';

/** `emphasis`: la cifra principal de la pantalla (borde y fondo suave del color de su tono). */
const props = defineProps<{ label: string; value: string | number; tone?: 'default' | 'alert' | 'positive'; hint?: string; emphasis?: boolean }>();
const aria = computed(() => `${props.value} ${props.label}`);
const tones = { default: 'text-foreground', alert: 'text-destructive', positive: 'text-profit-positive' };
const frames = { default: 'border-primary/40 bg-primary/5', alert: 'border-destructive/40 bg-destructive/5', positive: 'border-profit-positive/40 bg-profit-positive/5' };
</script>

<template>
  <div role="group" :aria-label="aria" :class="['rounded-xl border p-4 shadow-sm sm:p-5', emphasis ? frames[tone ?? 'default'] : 'bg-card']">
    <p :class="['font-numero text-3xl font-semibold tabular-nums', tones[tone ?? 'default']]">{{ value }}</p>
    <p class="t-label mt-1 text-muted-foreground">{{ label }}</p>
    <p v-if="hint" class="t-body-sm mt-1 text-muted-foreground">{{ hint }}</p>
  </div>
</template>
