<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { ImageOff } from '@lucide/vue';
import filesApi from '@/api/files';
import { Skeleton } from '@/components/ui/skeleton';
import { openFile } from '@/composables/useFiles';

/** Miniatura de un archivo privado: pide su URL firmada (5 min) y, al tocarla, abre la foto completa. */
const props = defineProps<{ fileKey: string; alt: string; preview?: string }>();
const src = ref<string | null>(props.preview ?? null);
const failed = ref(false);

const load = async () => {
  if (props.preview) return (src.value = props.preview);
  failed.value = false;
  try {
    src.value = (await filesApi.url(props.fileKey)).data.url;
  } catch {
    failed.value = true;
  }
};
onMounted(load);
watch(() => props.fileKey, load);
</script>

<template>
  <button type="button" class="relative block size-full overflow-hidden rounded-md border bg-muted" :aria-label="`Abrir foto: ${alt}`" @click="openFile(fileKey)">
    <Skeleton v-if="!src && !failed" class="size-full" aria-hidden="true" />
    <span v-else-if="failed" class="flex size-full items-center justify-center text-muted-foreground"><ImageOff class="size-5" aria-hidden="true" /></span>
    <img v-else :src="src!" :alt="alt" class="size-full object-cover" loading="lazy" @error="failed = true" />
  </button>
</template>
