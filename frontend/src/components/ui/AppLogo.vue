<script setup lang="ts">
import logoWhite from '@/assets/adoors-logo-white-recortado.webp';
import logoBlue from '@/assets/adoors-logo-blue.webp';

/** Blanco sobre Noche (encabezados y sidebar), azul sobre fondo claro. Siempre ≥ 120 px de ancho. */
withDefaults(defineProps<{ tone?: 'light' | 'dark' }>(), { tone: 'light' });
</script>

<template>
  <img :src="tone === 'light' ? logoWhite : logoBlue" alt="Adoors" width="140" height="40" class="h-auto w-[140px]" />
</template>
