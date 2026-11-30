<script setup lang="ts">
import { computed } from 'vue';

/** Cifra clicable: al abrirla se ve el desglose con exactamente las filas que la suman. */
const props = defineProps<{ label: string; value: string | number; hint?: string; tone?: 'default' | 'alert' | 'positive'; disabled?: boolean }>();
defineEmits<{ open: [] }>();
const tones = { default: 'text-foreground', alert: 'text-destructive', positive: 'text-profit-positive' };
const aria = computed(() => `${props.label}: ${props.value}${props.hint ? `, ${props.hint}` : ''}`);
</script>

<template>
  <button
    type="button"
    :disabled="disabled"
    :aria-label="aria"
    class="flex w-full flex-col rounded-xl border bg-card p-4 text-left shadow-sm transition-[border-color,box-shadow] duration-[var(--t-fast)] enabled:[@media(hover:hover)]:hover:border-primary/40 enabled:[@media(hover:hover)]:hover:shadow-md disabled:cursor-default"
    @click="$emit('open')"
  >
    <span :class="['font-numero text-3xl font-semibold tabular-nums', tones[tone ?? 'default']]">{{ value }}</span>
    <span class="t-label mt-1 text-muted-foreground">{{ label }}</span>
    <span v-if="hint" class="t-body-sm mt-1 text-muted-foreground">{{ hint }}</span>
  </button>
</template>
