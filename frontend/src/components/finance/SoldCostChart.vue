<script setup lang="ts">
import { computed } from 'vue';
import { formatMXN } from '@/utils/format';

/**
 * "Vendido y costos por día": dos barras por día de venta (vendido y costos directos), como en el sistema anterior.
 * Los valores ya vienen calculados del servidor; aquí solo se dibujan. Con muchos días la gráfica se desplaza a lo
 * ancho en lugar de encogerse a ilegible. Debajo va una tabla para lectores de pantalla.
 */
const props = defineProps<{ series: Array<{ day: string; sold: number; cost: number }> }>();

const H = 240;
const PAD = { top: 12, bottom: 28, left: 64, right: 8 };
const SLOT_MIN = 34; // ancho mínimo por día (dos barras + aire)
const width = computed(() => Math.max(640, PAD.left + PAD.right + props.series.length * SLOT_MIN));

/** Tope "redondo" del eje para que las marcas se lean fácil */
const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((n) => n >= v) ?? v;
};
const max = computed(() => niceMax(Math.max(0, ...props.series.flatMap((d) => [d.sold, d.cost]))));
const inner = H - PAD.top - PAD.bottom;
const y = (v: number) => PAD.top + inner - (Math.max(0, v) / max.value) * inner;
const ticks = computed(() => [0, 0.25, 0.5, 0.75, 1].map((f) => ({ v: max.value * f, y: y(max.value * f) })));
const compact = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', notation: 'compact', maximumFractionDigits: 1 });

const bars = computed(() => {
  const slot = (width.value - PAD.left - PAD.right) / Math.max(1, props.series.length);
  const w = Math.min(18, (slot * 0.8) / 2);
  return props.series.map((d, i) => {
    const x0 = PAD.left + slot * i + (slot - 2 * w) / 2;
    return { ...d, sx: x0, cx: x0 + w, w, sy: y(d.sold), cy: y(d.cost), sh: Math.max(d.sold > 0 ? 2 : 0, PAD.top + inner - y(d.sold)), ch: Math.max(d.cost > 0 ? 2 : 0, PAD.top + inner - y(d.cost)), mid: PAD.left + slot * i + slot / 2, label: d.day.slice(5) };
  });
});
const every = computed(() => Math.max(1, Math.ceil(props.series.length / 12)));
</script>

<template>
  <figure>
    <div class="mb-3 flex flex-wrap gap-4 text-sm" aria-hidden="true">
      <span class="flex items-center gap-2"><span class="size-3 rounded-sm bg-primary" />Vendido</span>
      <span class="flex items-center gap-2"><span class="size-3 rounded-sm bg-service-maintenance" />Costos directos</span>
    </div>
    <div class="overflow-x-auto">
      <svg :viewBox="`0 0 ${width} ${H}`" :style="{ minWidth: `${width}px` }" class="h-auto w-full" role="img" aria-label="Gráfica de lo vendido y los costos directos por día">
        <g v-for="t in ticks" :key="t.v">
          <line :x1="PAD.left" :x2="width - PAD.right" :y1="t.y" :y2="t.y" class="stroke-border" stroke-width="1" />
          <text :x="PAD.left - 6" :y="t.y + 4" text-anchor="end" class="fill-muted-foreground text-xs">{{ compact.format(t.v) }}</text>
        </g>
        <g v-for="(b, i) in bars" :key="b.day">
          <rect :x="b.sx" :y="b.sy" :width="b.w" :height="b.sh" rx="2" class="fill-primary"><title>{{ b.day }} · Vendido: {{ formatMXN(b.sold) }}</title></rect>
          <rect :x="b.cx" :y="b.cy" :width="b.w" :height="b.ch" rx="2" class="fill-service-maintenance"><title>{{ b.day }} · Costos directos: {{ formatMXN(b.cost) }}</title></rect>
          <text v-if="i % every === 0" :x="b.mid" :y="H - 8" text-anchor="middle" class="fill-muted-foreground text-xs">{{ b.label }}</text>
        </g>
      </svg>
    </div>
    <table class="sr-only">
      <caption>Vendido y costos directos por día de venta</caption>
      <thead><tr><th scope="col">Día</th><th scope="col">Vendido</th><th scope="col">Costos directos</th></tr></thead>
      <tbody><tr v-for="d in series" :key="d.day"><td>{{ d.day }}</td><td>{{ formatMXN(d.sold) }}</td><td>{{ formatMXN(d.cost) }}</td></tr></tbody>
    </table>
  </figure>
</template>
