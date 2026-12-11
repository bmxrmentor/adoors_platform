<script setup lang="ts">
import { ref, watch } from 'vue';
import { FileText } from '@lucide/vue';
import ordersApi, { type Order } from '@/api/orders';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import { uploadFile } from '@/composables/useFiles';
import { useNotify } from '@/composables/useNotify';
import { fromLocalInput, toLocalInput } from '@/utils/format';

/**
 * "Cotizar" (como en Lovable): PDF + monto total + fecha de envío. Al guardar la orden pasa a Cotización enviada
 * y el PDF queda en la orden ("Ver cotización (PDF)"). Solo Administración/Dirección.
 */
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ order: Order }>();
const emit = defineEmits<{ saved: [order: Order] }>();
const notify = useNotify();

const file = ref<File | null>(null);
const amount = ref('');
const sentToday = ref(true);
const sentAt = ref('');
const saving = ref(false);
const error = ref<string | null>(null);

watch(open, (o) => {
  if (!o) return;
  file.value = null;
  amount.value = props.order.quotedAmount ? String(props.order.quotedAmount) : '';
  sentToday.value = true;
  sentAt.value = toLocalInput(new Date().toISOString());
  error.value = null;
});

const onFile = (e: Event) => {
  const f = (e.target as HTMLInputElement).files?.[0] ?? null;
  if (f && f.type !== 'application/pdf') {
    (e.target as HTMLInputElement).value = '';
    file.value = null;
    error.value = 'Solo se aceptan archivos PDF.';
    return;
  }
  error.value = null;
  file.value = f;
};

const submit = async () => {
  error.value = null;
  const monto = Number(amount.value);
  if (!file.value) return (error.value = 'Selecciona el PDF de la cotización.');
  if (!monto || monto <= 0) return (error.value = 'Ingresa el monto total cotizado.');
  if (!sentToday.value && !sentAt.value) return (error.value = 'Elige la fecha en que se envió la cotización.');
  saving.value = true;
  try {
    const { key } = await uploadFile({ file: file.value, purpose: 'ORDER_QUOTE', ownerId: props.order.id });
    const { data } = await ordersApi.sendQuote(props.order.id, {
      quotePdfKey: key,
      quotedAmount: Math.round(monto * 100) / 100,
      quoteSentAt: sentToday.value ? undefined : (fromLocalInput(sentAt.value) ?? undefined),
    });
    notify.success('Cotización subida y orden en Cotización enviada');
    open.value = false;
    emit('saved', data);
  } catch (e) {
    error.value = e instanceof Error && !('response' in e) ? e.message : errorMessage(e);
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <ResponsiveModal v-model:open="open" title="Cotizar" :description="`${order.folio} · ${order.client.businessName}`" guard>
    <form :id="`quote-form-${order.id}`" class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <p v-if="error" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ error }}</p>
      <Field v-slot="{ id }" label="PDF de la cotización" :hint="file ? file.name : 'Hasta 20 MB.'">
        <Input :id="id" type="file" accept="application/pdf" @change="onFile" />
      </Field>
      <Field v-slot="{ id }" label="Monto total cotizado (MXN)">
        <Input :id="id" v-model="amount" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" />
      </Field>
      <label class="flex items-center gap-2">
        <input v-model="sentToday" type="checkbox" class="size-4" />
        <span>Se envió hoy</span>
      </label>
      <Field v-if="!sentToday" v-slot="{ id }" label="Fecha en que se envió">
        <Input :id="id" v-model="sentAt" type="datetime-local" />
      </Field>
      <p v-if="order.quotePdfKey" class="t-body-sm flex items-center gap-1 text-muted-foreground"><FileText class="size-4" aria-hidden="true" /> Ya tiene una cotización; esta la reemplaza.</p>
    </form>
    <template #footer="{ close }">
      <Button variant="outline" @click="close">Cancelar</Button>
      <LoadingButton type="submit" :form="`quote-form-${order.id}`" :loading="saving" loading-text="Subiendo…">Subir y marcar enviada</LoadingButton>
    </template>
  </ResponsiveModal>
</template>
