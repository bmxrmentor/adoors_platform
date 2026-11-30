<script setup lang="ts">
import { ref, watch } from 'vue';
import evidenceApi, { type Evidence } from '@/api/evidence';
import { formatDateTime } from '@/utils/format';
import SignedImage from './SignedImage.vue';

/** Evidencia de la instalación (fotos de antes y de después) en el detalle de la orden. Solo lectura. */
const props = defineProps<{ orderId: string }>();
const items = ref<Evidence[]>([]);
const loaded = ref(false);

watch(() => props.orderId, async () => {
  loaded.value = false;
  try {
    items.value = (await evidenceApi.list(props.orderId)).data.items;
  } catch {
    items.value = [];
  } finally {
    loaded.value = true;
  }
}, { immediate: true });
</script>

<template>
  <section v-if="loaded && items.length" aria-labelledby="sec-evidence">
    <h3 id="sec-evidence" class="t-label mb-2 uppercase tracking-wide text-muted-foreground">Evidencia de instalación</h3>
    <div v-for="e in items" :key="e.id" class="mb-3 flex flex-col gap-2 rounded-lg border p-3">
      <p class="t-body-sm text-muted-foreground">{{ e.installerName ?? 'Instalador' }} · {{ formatDateTime(e.completedAt) }}</p>
      <p v-if="e.closingComments" class="t-body-sm">{{ e.closingComments }}</p>
      <template v-for="[title, list] in [['Antes', e.beforePhotoKeys], ['Después', e.photoKeys]] as const" :key="title">
        <div v-if="list.length">
          <p class="mb-1 text-sm font-medium">{{ title }}</p>
          <ul class="grid grid-cols-4 gap-2 sm:grid-cols-6"><li v-for="k in list" :key="k" class="aspect-square"><SignedImage :file-key="k" :alt="`Foto ${title.toLowerCase()}`" /></li></ul>
        </div>
      </template>
    </div>
  </section>
</template>
