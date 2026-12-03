<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ImageOff } from '@lucide/vue';
import filesApi from '@/api/files';
import { Skeleton } from '@/components/ui/skeleton';
import { openFile } from '@/composables/useFiles';

/**
 * Miniatura de un archivo privado: pide su URL firmada (5 min) cuando está por verse (un tablero con decenas de
 * portadas no pide todas de golpe). Al tocarla emite `open` y, por omisión, abre la
 * foto completa en otra pestaña; dentro de una galería (`opens-tab` en false) el padre abre el lightbox.
 */
const props = withDefaults(defineProps<{ fileKey: string; alt: string; preview?: string; opensTab?: boolean }>(), { opensTab: true });
const emit = defineEmits<{ open: [] }>();
const activate = () => {
  emit('open');
  if (props.opensTab) openFile(props.fileKey);
};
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
const root = ref<HTMLElement | null>(null);
let observer: IntersectionObserver | null = null;
onMounted(() => {
  if (props.preview || typeof IntersectionObserver === 'undefined' || !root.value) return void load();
  observer = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    observer?.disconnect();
    observer = null;
    load();
  }, { rootMargin: '200px' });
  observer.observe(root.value);
});
onBeforeUnmount(() => observer?.disconnect());
watch(() => props.fileKey, () => !observer && load());
</script>

<template>
  <button ref="root" type="button" class="relative block size-full overflow-hidden rounded-md border bg-muted" :aria-label="`Abrir foto: ${alt}`" @click="activate">
    <Skeleton v-if="!src && !failed" class="size-full" aria-hidden="true" />
    <span v-else-if="failed" class="flex size-full items-center justify-center text-muted-foreground"><ImageOff class="size-5" aria-hidden="true" /></span>
    <img v-else :src="src!" :alt="alt" class="size-full object-cover" loading="lazy" @error="failed = true" />
  </button>
</template>
