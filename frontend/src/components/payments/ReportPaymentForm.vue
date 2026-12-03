<script setup lang="ts">
import { ref, watch } from 'vue';
import paymentsApi, { type PaymentMethod } from '@/api/payments';
import { errorMessage } from '@/api/api';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import { uploadFile } from '@/composables/useFiles';
import { useNotify } from '@/composables/useNotify';
import { formatMXN } from '@/utils/format';
import { PAYMENT_METHODS } from '@/utils/labels';

/**
 * El vendedor reporta un abono recibido en campo (con foto del comprobante). No suma al anticipo hasta que
 * Administración lo confirme: aquí el saldo es solo una referencia que calcula el servidor.
 */
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ orderId: string; folio: string; balance?: number | null }>();
const emit = defineEmits<{ reported: [] }>();
const notify = useNotify();

const amount = ref('');
const method = ref<PaymentMethod>('CASH');
const note = ref('');
const file = ref<File | null>(null);
const sending = ref(false);
const error = ref<string | null>(null);
const amountError = ref<string | null>(null);

watch(open, (o) => {
  if (!o) return;
  amount.value = '';
  method.value = 'CASH';
  note.value = '';
  file.value = null;
  error.value = null;
  amountError.value = null;
});

const onFile = (e: Event) => {
  file.value = (e.target as HTMLInputElement).files?.[0] ?? null;
};

const send = async () => {
  error.value = null;
  const value = Number(amount.value);
  amountError.value = !(value > 0) ? 'Escribe un monto mayor a 0.' : /\.\d{3,}/.test(amount.value) ? 'Máximo 2 decimales.' : null;
  if (amountError.value) return;
  sending.value = true;
  try {
    const receiptKey = file.value ? (await uploadFile({ file: file.value, purpose: 'PAYMENT_RECEIPT', ownerId: props.orderId })).key : undefined;
    await paymentsApi.report(props.orderId, { amount: value, method: method.value, note: note.value.trim() || undefined, receiptKey });
    notify.success('Abono reportado. Administración lo confirmará.');
    open.value = false;
    emit('reported');
  } catch (e) {
    error.value = e instanceof Error && !('response' in e) ? e.message : errorMessage(e);
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <ResponsiveModal v-model:open="open" title="Reportar abono" :description="`${folio}${balance != null ? ` · Saldo pendiente ${formatMXN(balance)}` : ''}`" guard>
    <form id="payment-form" class="flex flex-col gap-4" novalidate @submit.prevent="send">
      <p v-if="error" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ error }}</p>
      <Field v-slot="{ id, describedBy, invalid }" label="Monto recibido (MXN)" :error="amountError" required>
        <Input :id="id" v-model="amount" type="number" inputmode="decimal" step="0.01" min="0.01" :aria-describedby="describedBy" :aria-invalid="invalid" autocomplete="off" />
      </Field>
      <Field v-slot="{ id }" label="Método de pago">
        <NativeSelect :id="id" v-model="method"><option v-for="m in PAYMENT_METHODS" :key="m.value" :value="m.value">{{ m.label }}</option></NativeSelect>
      </Field>
      <Field v-slot="{ id }" label="Nota (opcional)"><Textarea :id="id" v-model="note" rows="2" /></Field>
      <Field v-slot="{ id }" label="Foto del comprobante (opcional)" hint="Foto o PDF. Las fotos se comprimen antes de subirse.">
        <input :id="id" type="file" accept="image/*,application/pdf" class="block w-full text-base file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:font-medium" @change="onFile" />
      </Field>
    </form>
    <template #footer="{ close }">
      <Button variant="outline" @click="close">Cancelar</Button>
      <LoadingButton type="submit" form="payment-form" :loading="sending" loading-text="Enviando…">Reportar abono</LoadingButton>
    </template>
  </ResponsiveModal>
</template>
