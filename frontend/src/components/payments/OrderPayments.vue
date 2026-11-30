<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Paperclip } from '@lucide/vue';
import paymentsApi, { type PaymentReport } from '@/api/payments';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/api/api';
import { openFile } from '@/composables/useFiles';
import { useNotify } from '@/composables/useNotify';
import { formatDateTime, formatMXN } from '@/utils/format';
import { paymentMethodLabel } from '@/utils/labels';
import ReportPaymentForm from './ReportPaymentForm.vue';

/** Abonos reportados de una orden (con su estado) y el botón para reportar uno nuevo. */
const props = defineProps<{ orderId: string; folio: string; balance?: number | null; canReport: boolean }>();
const emit = defineEmits<{ changed: [] }>();
const notify = useNotify();

const items = ref<PaymentReport[]>([]);
const loaded = ref(false);
const failed = ref(false);
const form = ref(false);

const load = async () => {
  try {
    items.value = (await paymentsApi.forOrder(props.orderId)).data.items;
    failed.value = false;
  } catch {
    failed.value = true;
  } finally {
    loaded.value = true;
  }
};
watch(() => props.orderId, load, { immediate: true });

const STATUS: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'Por confirmar', cls: 'bg-secondary text-secondary-foreground' },
  CONFIRMED: { label: 'Confirmado', cls: 'bg-stage-complete text-foreground' },
  REJECTED: { label: 'Rechazado', cls: 'bg-rechazada-soft text-rechazada-ink' },
};
const view = async (key: string) => {
  try {
    await openFile(key);
  } catch (e) {
    notify.error(errorMessage(e, 'No se pudo abrir el comprobante'));
  }
};
const empty = computed(() => loaded.value && !failed.value && !items.value.length);
const onReported = async () => {
  await load();
  emit('changed');
};
</script>

<template>
  <section aria-labelledby="sec-payments">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h3 id="sec-payments" class="t-label uppercase tracking-wide text-muted-foreground">Abonos</h3>
      <Button v-if="canReport" size="sm" variant="outline" @click="form = true">Reportar abono</Button>
    </div>
    <p v-if="failed" class="t-body-sm text-muted-foreground">No se pudieron cargar los abonos. <button type="button" class="underline" @click="load">Reintentar</button></p>
    <p v-else-if="empty" class="t-body-sm text-muted-foreground">Aún no hay abonos reportados.</p>
    <ul v-else class="flex flex-col gap-2">
      <li v-for="p in items" :key="p.id" class="rounded-lg border p-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-numero text-lg font-semibold">{{ formatMXN(p.amount) }}</span>
          <Badge :class="STATUS[p.status].cls">{{ STATUS[p.status].label }}</Badge>
        </div>
        <p class="t-body-sm text-muted-foreground">{{ paymentMethodLabel(p.method) }} · {{ p.reportedByName ?? '—' }} · {{ formatDateTime(p.createdAt) }}</p>
        <p v-if="p.note" class="t-body-sm mt-1">{{ p.note }}</p>
        <p v-if="p.status === 'REJECTED' && p.rejectionReason" class="t-body-sm mt-1 text-rechazada-ink">Motivo: {{ p.rejectionReason }}</p>
        <Button v-if="p.receiptKey" variant="ghost" size="sm" class="mt-1 -ml-2" @click="view(p.receiptKey)"><Paperclip aria-hidden="true" /> Ver comprobante</Button>
      </li>
    </ul>
    <ReportPaymentForm v-model:open="form" :order-id="orderId" :folio="folio" :balance="balance" @reported="onReported" />
  </section>
</template>
