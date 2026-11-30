<script setup lang="ts">
import { computed } from 'vue';
import { formatMXN } from '@/utils/format';

/**
 * Utilidad por día de venta (barras). Los valores ya vienen calculados del servidor; aquí solo se dibujan.
 * Verde = utilidad, rojo = pérdida. Debajo va una tabla para lectores de pantalla.
 */
const props = defineProps<{ series: Array<{ day: string; profit: number; sold: number }> }>();

const W = 640;
const H = 200;
const PAD = { top: 12, bottom: 28, left: 8, right: 8 };
const bars = computed(() => {
  const max = Math.max(1, ...props.series.map((d) => Math.abs(d.profit)));
  const hasNeg = props.series.some((d) => d.profit < 0);
  const hasPos = props.series.some((d) => d.profit >= 0);
  const inner = H - PAD.top - PAD.bottom;
  const zero = PAD.top + (hasNeg && hasPos ? inner / 2 : hasNeg ? 0 : inner);
  const half = hasNeg && hasPos ? inner / 2 : inner;
  const slot = (W - PAD.left - PAD.right) / Math.max(1, props.series.length);
  const w = Math.min(36, slot * 0.7);
  return props.series.map((d, i) => {
    const h = Math.max(2, (Math.abs(d.profit) / max) * half);
    return { ...d, x: PAD.left + slot * i + (slot - w) / 2, y: d.profit >= 0 ? zero - h : zero, w, h, label: d.day.slice(5), neg: d.profit < 0 };
  });
});
const every = computed(() => Math.ceil(props.series.length / 10));
</script>

<template>
  <figure>
    <svg :viewBox="`0 0 ${W} ${H}`" class="h-auto w-full" role="img" aria-label="Utilidad por día de venta">
      <g v-for="(b, i) in bars" :key="b.day">
        <rect :x="b.x" :y="b.y" :width="b.w" :height="b.h" rx="3" :class="b.neg ? 'fill-destructive' : 'fill-profit-positive'"><title>{{ b.day }}: {{ formatMXN(b.profit) }}</title></rect>
        <text v-if="i % every === 0" :x="b.x + b.w / 2" :y="H - 8" text-anchor="middle" class="fill-muted-foreground text-xs">{{ b.label }}</text>
      </g>
    </svg>
    <table class="sr-only">
      <caption>Utilidad por día de venta</caption>
      <thead><tr><th scope="col">Día</th><th scope="col">Vendido</th><th scope="col">Utilidad</th></tr></thead>
      <tbody><tr v-for="d in series" :key="d.day"><td>{{ d.day }}</td><td>{{ formatMXN(d.sold) }}</td><td>{{ formatMXN(d.profit) }}</td></tr></tbody>
    </table>
  </figure>
</template>
