<script setup lang="ts">
import { formatMXN } from '@/utils/format';

/** Barra de meta. Los porcentajes y lo que falta los calcula el servidor; aquí solo se pintan. */
defineProps<{ percent: number; missing: number; goal: number; reached: boolean }>();
</script>

<template>
  <div>
    <div class="h-2 overflow-hidden rounded-full bg-secondary" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100" :aria-label="`Progreso de la meta: ${percent} %`">
      <div class="h-full rounded-full bg-primary transition-[width] duration-[var(--t-slow)]" :style="{ width: `${percent}%` }" />
    </div>
    <p class="t-body-sm mt-2 text-muted-foreground">
      {{ reached ? '¡Meta alcanzada!' : `Faltan ${formatMXN(missing)} de ${formatMXN(goal)}` }}
    </p>
  </div>
</template>
