<script setup lang="ts">
import { computed } from 'vue';

/** `emphasis`: la cifra principal de la pantalla (borde y fondo suave del color de su tono). */
const props = defineProps<{ label: string; value: string | number; tone?: 'default' | 'alert' | 'positive'; hint?: string; emphasis?: boolean; action?: string }>();
/** Con `action` la tarjeta es un botón: se ve clickeable (borde de color, flecha y texto de acción) */
defineEmits<{ click: [] }>();
const aria = computed(() => `${props.value} ${props.label}`);
const tones = { default: 'text-foreground', alert: 'text-destructive', positive: 'text-profit-positive' };
const frames = { default: 'border-primary/40 bg-primary/5', alert: 'border-destructive/40 bg-destructive/5', positive: 'border-profit-positive/40 bg-profit-positive/5' };
</script>

<template>
  <component
    :is="action ? 'button' : 'div'"
    :type="action ? 'button' : undefined"
    :role="action ? undefined : 'group'"
    :aria-label="action ? `${aria}. ${action}` : aria"
    :class="[
      'rounded-xl border p-4 text-left shadow-sm sm:p-5',
      emphasis ? frames[tone ?? 'default'] : 'bg-card',
      action && 'group cursor-pointer border-primary/50 transition-shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [@media(hover:hover)]:hover:border-primary [@media(hover:hover)]:hover:shadow-md',
    ]"
    @click="action && $emit('click')"
  >
    <p :class="['font-numero text-3xl font-semibold tabular-nums', tones[tone ?? 'default']]">{{ value }}</p>
    <p class="t-label mt-1 text-muted-foreground">{{ label }}</p>
    <p v-if="hint" class="t-body-sm mt-1 text-muted-foreground">{{ hint }}</p>
    <p v-if="action" class="t-body-sm mt-3 inline-flex items-center gap-1 font-semibold text-primary">
      {{ action }} <span aria-hidden="true" class="transition-transform [@media(hover:hover)]:group-hover:translate-x-0.5">→</span>
    </p>
  </component>
</template>
