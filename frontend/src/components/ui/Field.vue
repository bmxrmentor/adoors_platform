<script setup lang="ts">
import { computed, useId } from 'vue';
import { Label } from '@/components/ui/label';

/** Etiqueta siempre visible + ayuda + error debajo, enlazados con aria-describedby. */
const props = defineProps<{ label: string; hint?: string; error?: string | null; required?: boolean }>();
const id = useId();
const describedBy = computed(() => [props.hint ? `${id}-hint` : '', props.error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined);
</script>

<template>
  <div class="space-y-2">
    <Label :for="id">{{ label }}<span v-if="required" class="text-destructive" aria-hidden="true"> *</span></Label>
    <slot :id="id" :described-by="describedBy" :invalid="!!error" />
    <p v-if="hint" :id="`${id}-hint`" class="text-sm text-muted-foreground">{{ hint }}</p>
    <p v-if="error" :id="`${id}-error`" role="alert" class="text-sm font-medium text-destructive">{{ error }}</p>
  </div>
</template>
