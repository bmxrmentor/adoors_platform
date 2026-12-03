<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Paperclip } from '@lucide/vue';
import paymentsApi, { type PaymentReport } from '@/api/payments';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import { useAsync } from '@/composables/useAsync';
import { useConfirm } from '@/composables/useConfirm';
import { openFile } from '@/composables/useFiles';
import { useNotify } from '@/composables/useNotify';
import { formatDateTime, formatMXN } from '@/utils/format';
import { paymentMethodLabel } from '@/utils/labels';

/** Administración confirma (suma al anticipo) o rechaza (con motivo) los abonos que reportó el equipo. */
const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{ reviewed: [] }>();
const notify = useNotify();
const { confirmar } = useConfirm();

const { data, loading, error, reload } = useAsync(() => paymentsApi.list({ status: 'PENDING' }).then((r) => r.data), { immediate: false });
watch(open, (o) => o && reload());
const items = computed(() => data.value?.items ?? []);

const busyId = ref<string | null>(null);
const done = async (message: string) => {
  notify.success(message);
  await reload();
  emit('reviewed');
};

const confirm = async (p: PaymentReport) => {
  const ok = await confirmar({
    title: `¿Confirmar el abono de ${formatMXN(p.amount)}?`,
    message: `${p.folio} · ${p.clientName ?? ''}. Se suma al anticipo de la orden.`,
    confirmText: 'Confirmar abono',
  });
  if (!ok) return;
  busyId.value = p.id;
  try {
    await paymentsApi.review(p.id, { action: 'CONFIRM' });
    await done('Abono confirmado');
  } catch (e) {
    notify.error(errorMessage(e));
    await reload(); // otra persona pudo haberlo revisado ya
  } finally {
    busyId.value = null;
  }
};

const rejecting = ref<PaymentReport | null>(null);
const rejectOpen = computed({ get: () => !!rejecting.value, set: (v) => !v && (rejecting.value = null) });
const reason = ref('');
const reasonError = ref<string | null>(null);
const startReject = (p: PaymentReport) => {
  rejecting.value = p;
  reason.value = '';
  reasonError.value = null;
};
const reject = async () => {
  if (!rejecting.value) return;
  if (!reason.value.trim()) return (reasonError.value = 'Escribe el motivo del rechazo.');
  busyId.value = rejecting.value.id;
  try {
    await paymentsApi.review(rejecting.value.id, { action: 'REJECT', reason: reason.value.trim() });
    rejecting.value = null;
    await done('Abono rechazado');
  } catch (e) {
    reasonError.value = errorMessage(e);
  } finally {
    busyId.value = null;
  }
};

const view = async (key: string) => {
  try {
    await openFile(key);
  } catch (e) {
    notify.error(errorMessage(e, 'No se pudo abrir el comprobante'));
  }
};
</script>

<template>
  <ResponsiveModal v-model:open="open" title="Abonos por confirmar" description="Lo que reportó el equipo en campo. Al confirmar, el monto se suma al anticipo." wide>
    <div v-if="loading" class="flex flex-col gap-3" aria-hidden="true"><Skeleton v-for="n in 3" :key="n" class="h-32 rounded-xl" /></div>
    <ErrorState v-else-if="error" :message="error" @retry="reload" />
    <EmptyState v-else-if="!items.length" title="No hay abonos por confirmar" description="Cuando alguien reporte un abono aparecerá aquí." />
    <ul v-else class="flex flex-col gap-3">
      <li v-for="p in items" :key="p.id">
        <Card class="gap-2 p-4">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p class="t-label text-muted-foreground">{{ p.folio }}</p>
              <h3 class="t-h3">{{ p.clientName }}</h3>
            </div>
            <span class="font-numero text-xl font-semibold">{{ formatMXN(p.amount) }}</span>
          </div>
          <dl class="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            <dt class="text-muted-foreground">Método</dt><dd>{{ paymentMethodLabel(p.method) }}</dd>
            <dt class="text-muted-foreground">Reportó</dt><dd>{{ p.reportedByName ?? '—' }} · {{ formatDateTime(p.createdAt) }}</dd>
            <template v-if="p.quotedAmount !== null"><dt class="text-muted-foreground">Cotizado</dt><dd>{{ formatMXN(p.quotedAmount) }}</dd></template>
            <dt class="text-muted-foreground">Anticipo actual</dt><dd>{{ formatMXN(p.downPayment) }}</dd>
            <template v-if="p.quotedAmount !== null"><dt class="text-muted-foreground">Saldo pendiente</dt><dd>{{ formatMXN(p.pendingBalance) }}</dd></template>
            <template v-if="p.note"><dt class="text-muted-foreground">Nota</dt><dd>{{ p.note }}</dd></template>
          </dl>
          <div class="mt-1 flex flex-wrap gap-2">
            <Button v-if="p.receiptKey" size="sm" variant="outline" @click="view(p.receiptKey)"><Paperclip aria-hidden="true" /> Ver comprobante</Button>
            <Button size="sm" variant="outline" :disabled="busyId === p.id" @click="startReject(p)">Rechazar</Button>
            <Button size="sm" :disabled="busyId === p.id" @click="confirm(p)">Confirmar</Button>
          </div>
        </Card>
      </li>
    </ul>
  </ResponsiveModal>

  <ResponsiveModal v-model:open="rejectOpen" title="Rechazar abono" :description="rejecting ? `${rejecting.folio} · ${formatMXN(rejecting.amount)}` : ''" guard>
    <form id="reject-form" novalidate @submit.prevent="reject">
      <Field v-slot="{ id, describedBy, invalid }" label="Motivo" :error="reasonError" required hint="Lo ve quien reportó el abono.">
        <Textarea :id="id" v-model="reason" rows="3" :aria-describedby="describedBy" :aria-invalid="invalid" />
      </Field>
    </form>
    <template #footer="{ close }">
      <Button variant="outline" @click="close">Cancelar</Button>
      <LoadingButton type="submit" form="reject-form" variant="destructive" :loading="busyId === rejecting?.id" loading-text="Rechazando…">Rechazar abono</LoadingButton>
    </template>
  </ResponsiveModal>
</template>
