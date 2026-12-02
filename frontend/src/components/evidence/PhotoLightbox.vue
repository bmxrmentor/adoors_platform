<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useEventListener } from '@vueuse/core';
import { ChevronLeft, ChevronRight, ExternalLink, ImageOff } from '@lucide/vue';
import filesApi from '@/api/files';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { openFile } from '@/composables/useFiles';

/**
 * Foto a pantalla grande encima del modal de la orden, sin salir de ella. Flechas del teclado o de pantalla y
 * deslizar con el dedo para pasar de foto; Esc, la X o un clic afuera la cierran (el modal de atrás sigue abierto).
 * La URL firmada de cada foto vence a los 5 minutos: se pide al verla y se renueva si ya envejeció.
 */
const props = defineProps<{ keys: string[]; label: string }>();
const open = defineModel<boolean>('open', { required: true });
const index = defineModel<number>('index', { default: 0 });

const FRESH_MS = 4 * 60_000;
const urls = reactive<Record<string, { url?: string; failed?: boolean; at: number }>>({});
const total = computed(() => props.keys.length);
const current = computed(() => props.keys[index.value]);
const entry = computed(() => (current.value ? urls[current.value] : undefined));

const ensure = async (i: number) => {
  const key = props.keys[i];
  if (!key) return;
  const cached = urls[key];
  if (cached?.url && Date.now() - cached.at < FRESH_MS) return;
  try {
    urls[key] = { url: (await filesApi.url(key)).data.url, at: Date.now() };
  } catch {
    urls[key] = { failed: true, at: Date.now() };
  }
};

// Al abrir o cambiar de foto: pide la actual y precarga las vecinas
watch([open, index], () => {
  if (!open.value) return;
  void ensure(index.value);
  void ensure(index.value + 1);
  void ensure(index.value - 1);
}, { immediate: true });

const go = (step: number) => {
  if (total.value < 2) return;
  index.value = (index.value + step + total.value) % total.value;
};
const prev = () => go(-1);
const next = () => go(1);

useEventListener(document, 'keydown', (e: KeyboardEvent) => {
  if (!open.value) return;
  if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
  if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
});

// Deslizar: un gesto horizontal claro (más de 50 px y más ancho que alto) pasa de foto
const touch = ref<{ x: number; y: number } | null>(null);
const onTouchStart = (e: TouchEvent) => { touch.value = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; };
const onTouchEnd = (e: TouchEvent) => {
  const t = touch.value;
  touch.value = null;
  if (!t) return;
  const dx = e.changedTouches[0].clientX - t.x;
  const dy = e.changedTouches[0].clientY - t.y;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) (dx < 0 ? next : prev)();
};

const openInTab = () => current.value && openFile(current.value);
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="gap-0 overflow-hidden border-0 bg-foreground p-0 text-background sm:max-w-5xl"
      :show-close-button="true"
    >
      <DialogTitle class="sr-only">{{ label }}: foto {{ index + 1 }} de {{ total }}</DialogTitle>
      <DialogDescription class="sr-only">Usa las flechas del teclado o desliza para cambiar de foto. Esc para cerrar.</DialogDescription>

      <div class="relative flex h-[78dvh] items-center justify-center" @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd">
        <Skeleton v-if="!entry || (!entry.url && !entry.failed)" class="size-full rounded-none opacity-20" aria-hidden="true" />
        <p v-else-if="entry.failed" role="alert" class="flex flex-col items-center gap-2 px-6 text-center">
          <ImageOff class="size-8" aria-hidden="true" />
          No se pudo cargar esta foto.
        </p>
        <img v-else :key="current" :src="entry.url" :alt="`${label} ${index + 1} de ${total}`" class="max-h-full max-w-full object-contain" @error="urls[current!] = { failed: true, at: Date.now() }" />

        <template v-if="total > 1">
          <Button type="button" variant="ghost" size="icon-lg" class="absolute left-2 top-1/2 -translate-y-1/2 text-background hover:bg-background/15 hover:text-background" aria-label="Foto anterior" @click="prev">
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button type="button" variant="ghost" size="icon-lg" class="absolute right-2 top-1/2 -translate-y-1/2 text-background hover:bg-background/15 hover:text-background" aria-label="Foto siguiente" @click="next">
            <ChevronRight aria-hidden="true" />
          </Button>
        </template>
      </div>

      <div class="flex items-center justify-between gap-3 px-4 py-3">
        <p class="font-numero text-lg" aria-live="polite">{{ index + 1 }} / {{ total }}</p>
        <Button type="button" variant="ghost" size="sm" class="text-background hover:bg-background/15 hover:text-background" @click="openInTab">
          <ExternalLink aria-hidden="true" /> Abrir en otra pestaña
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
