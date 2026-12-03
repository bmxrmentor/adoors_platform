<script setup lang="ts">
import { ref, watch } from 'vue';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import { NOTE_MIN_LENGTH, REJECTION_REASONS, type RejectionReason } from '@/utils/labels';

/** Pasar a "Cotización rechazada" desde cualquier camino exige motivo y una nota (el backend lo valida igual). */
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ folio: string; busy?: boolean }>();
const emit = defineEmits<{ confirm: [reason: RejectionReason, note: string] }>();

const reason = ref<RejectionReason | ''>('');
const note = ref('');
const error = ref<string | null>(null);

watch(open, (o) => {
  if (!o) return;
  reason.value = '';
  note.value = '';
  error.value = null;
});

const submit = () => {
  if (!reason.value) return (error.value = 'Elige el motivo del rechazo.');
  if (note.value.trim().length < NOTE_MIN_LENGTH) return (error.value = `Cuenta qué pasó (mínimo ${NOTE_MIN_LENGTH} caracteres).`);
  error.value = null;
  emit('confirm', reason.value, note.value.trim());
};
</script>

<template>
  <ResponsiveModal v-model:open="open" :title="`Rechazar ${props.folio}`" description="Queda en el historial y sirve para recuperar la venta después." guard>
    <form id="reject-form" class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <p v-if="error" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ error }}</p>
      <Field v-slot="{ id }" label="Motivo" required>
        <NativeSelect :id="id" :model-value="reason" @update:model-value="(v?: string) => (reason = (v ?? '') as RejectionReason | '')">
          <option value="" disabled>Elige un motivo</option>
          <option v-for="r in REJECTION_REASONS" :key="r.value" :value="r.value">{{ r.label }}</option>
        </NativeSelect>
      </Field>
      <Field v-slot="{ id }" label="¿Qué pasó?" required>
        <Textarea :id="id" v-model="note" rows="3" />
      </Field>
    </form>
    <template #footer="{ close }">
      <Button variant="outline" @click="close">Cancelar</Button>
      <LoadingButton type="submit" form="reject-form" variant="destructive" :loading="busy" loading-text="Guardando…">Marcar como rechazada</LoadingButton>
    </template>
  </ResponsiveModal>
</template>
