<script setup lang="ts">
import { onMounted, reactive, watch } from 'vue';
import { Camera, ImagePlus, RotateCw, X } from '@lucide/vue';
import type { FilePurpose } from '@/api/files';
import { Button } from '@/components/ui/button';
import { uploadFile } from '@/composables/useFiles';
import SignedImage from './SignedImage.vue';

/**
 * Cámara y galería con los mismos controles en todos los formularios. Cada foto se sube en cuanto se elige
 * (directo al almacenamiento, ya comprimida a WebP); el formulario solo guarda las CLAVES ya subidas.
 * Las claves subidas se recuerdan en el dispositivo (`draftKey`) para no perderlas si el navegador se recarga.
 */
const keys = defineModel<string[]>({ required: true });
const props = defineProps<{
  purpose: FilePurpose;
  ownerId: string;
  label: string;
  /** Texto cuando no hay fotos */
  emptyText?: string;
  draftKey?: string;
  max?: number;
  disabled?: boolean;
}>();

interface Pending { id: number; name: string; preview: string; progress: number; error: string | null; file: File }
const pending = reactive<Pending[]>([]);
let seq = 0;
const limit = () => props.max ?? 20;

// Borrador local: si el navegador se recarga a medias, las fotos ya subidas siguen ahí
const storeKey = () => (props.draftKey ? `adoors:draft:${props.draftKey}` : null);
const saveDraft = () => {
  try { const k = storeKey(); if (k) localStorage.setItem(k, JSON.stringify(keys.value)); } catch { /* sin almacenamiento: se omite */ }
};
onMounted(() => {
  try {
    const k = storeKey();
    const saved = k ? (JSON.parse(localStorage.getItem(k) ?? '[]') as string[]) : [];
    const extra = saved.filter((s) => typeof s === 'string' && !keys.value.includes(s));
    if (extra.length) keys.value = [...keys.value, ...extra];
  } catch { /* borrador dañado: se ignora */ }
});
watch(keys, saveDraft, { deep: true });
/** El formulario llama esto al guardar bien: el borrador ya no hace falta. */
const clearDraft = () => {
  try { const k = storeKey(); if (k) localStorage.removeItem(k); } catch { /* nada */ }
};
defineExpose({ clearDraft, busy: () => pending.some((p) => !p.error) });

const start = async (p: Pending) => {
  p.error = null;
  p.progress = 0;
  try {
    const { key } = await uploadFile({ file: p.file, purpose: props.purpose, ownerId: props.ownerId, onProgress: (n) => (p.progress = n) });
    keys.value = [...keys.value, key];
    URL.revokeObjectURL(p.preview);
    pending.splice(pending.indexOf(p), 1);
  } catch (e) {
    p.error = e instanceof Error ? e.message : 'No se pudo subir';
  }
};

const onPick = (e: Event) => {
  const input = e.target as HTMLInputElement;
  const room = Math.max(0, limit() - keys.value.length - pending.length);
  for (const file of [...(input.files ?? [])].slice(0, room)) {
    const p = reactive<Pending>({ id: ++seq, name: file.name, preview: URL.createObjectURL(file), progress: 0, error: null, file });
    pending.push(p);
    start(p);
  }
  input.value = '';
};
const drop = (p: Pending) => {
  URL.revokeObjectURL(p.preview);
  pending.splice(pending.indexOf(p), 1);
};
const remove = (key: string) => (keys.value = keys.value.filter((k) => k !== key));
</script>

<template>
  <div>
    <p class="mb-2 text-sm font-medium">{{ label }}</p>
    <ul v-if="keys.length || pending.length" class="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
      <li v-for="k in keys" :key="k" class="relative aspect-square">
        <SignedImage :file-key="k" :alt="label" />
        <button v-if="!disabled" type="button" class="absolute -right-1.5 -top-1.5 flex size-7 items-center justify-center rounded-full bg-foreground text-background shadow" :aria-label="`Quitar foto de ${label}`" @click="remove(k)"><X class="size-4" aria-hidden="true" /></button>
      </li>
      <li v-for="p in pending" :key="p.id" class="relative aspect-square overflow-hidden rounded-md border" :class="p.error ? 'border-destructive bg-destructive/10' : 'bg-muted'">
        <img :src="p.preview" :alt="p.name" class="size-full object-cover" :class="p.error ? 'opacity-40' : 'opacity-70'" />
        <div v-if="!p.error" class="absolute inset-x-0 bottom-0 h-1.5 bg-muted" role="progressbar" :aria-valuenow="p.progress" aria-valuemin="0" aria-valuemax="100" :aria-label="`Subiendo ${p.name}`"><div class="h-full bg-primary transition-[width]" :style="{ width: `${p.progress}%` }" /></div>
        <div v-else class="absolute inset-0 flex flex-col items-center justify-center gap-1 p-1 text-center" role="alert">
          <span class="text-xs font-medium text-destructive">No se subió</span>
          <Button type="button" size="sm" variant="outline" class="h-7 px-2" @click="start(p)"><RotateCw aria-hidden="true" /> Reintentar</Button>
        </div>
        <button v-if="p.error" type="button" class="absolute -right-0 top-0 flex size-7 items-center justify-center rounded-bl-md bg-foreground text-background" :aria-label="`Quitar ${p.name}`" @click="drop(p)"><X class="size-4" aria-hidden="true" /></button>
      </li>
    </ul>
    <p v-else class="mb-3 text-sm text-muted-foreground">{{ emptyText ?? 'Aún no hay fotos.' }}</p>

    <div v-if="!disabled && keys.length + pending.length < limit()" class="flex flex-wrap gap-2">
      <label class="inline-flex">
        <input type="file" accept="image/*" capture="environment" class="sr-only" @change="onPick" />
        <Button as-child variant="outline" size="sm"><span class="cursor-pointer"><Camera aria-hidden="true" /> Tomar foto</span></Button>
      </label>
      <label class="inline-flex">
        <input type="file" accept="image/*" multiple class="sr-only" @change="onPick" />
        <Button as-child variant="outline" size="sm"><span class="cursor-pointer"><ImagePlus aria-hidden="true" /> Galería</span></Button>
      </label>
    </div>
  </div>
</template>
