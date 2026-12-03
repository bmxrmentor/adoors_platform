<script setup lang="ts">
import { Button } from '@/components/ui/button';
import { CHANNELS, type ProspectChannel } from '@/utils/labels';

/** "¿Cómo llegó el cliente?": Anuncio · Rescate · Referido · Propio (Reporte Semanal). Grupo de opciones accesible. */
const model = defineModel<ProspectChannel | null>({ required: true });
defineProps<{ label?: string; disabled?: boolean; invalid?: boolean }>();
</script>

<template>
  <div role="radiogroup" :aria-label="label ?? '¿Cómo llegó el cliente?'" :aria-invalid="invalid || undefined" class="grid grid-cols-2 gap-2 sm:grid-cols-4">
    <Button
      v-for="c in CHANNELS"
      :key="c.value"
      type="button"
      role="radio"
      :aria-checked="model === c.value"
      :variant="model === c.value ? 'default' : 'outline'"
      :disabled="disabled"
      class="min-h-11"
      @click="model = c.value"
    >
      {{ c.label }}
    </Button>
  </div>
</template>
