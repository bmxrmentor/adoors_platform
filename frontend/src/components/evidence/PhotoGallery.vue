<script setup lang="ts">
import { ref } from 'vue';
import SignedImage from './SignedImage.vue';
import PhotoLightbox from './PhotoLightbox.vue';

/** Cuadrícula de miniaturas de archivos privados; al tocar una se abre el lightbox en esa foto. */
defineProps<{ keys: string[]; alt: string }>();
const open = ref(false);
const index = ref(0);
const show = (i: number) => {
  index.value = i;
  open.value = true;
};
</script>

<template>
  <ul class="grid grid-cols-4 gap-2 sm:grid-cols-6">
    <li v-for="(k, i) in keys" :key="k" class="aspect-square">
      <SignedImage :file-key="k" :alt="alt" :opens-tab="false" @open="show(i)" />
    </li>
  </ul>
  <PhotoLightbox v-model:open="open" v-model:index="index" :keys="keys" :label="alt" />
</template>
