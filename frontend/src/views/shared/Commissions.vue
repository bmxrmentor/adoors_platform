<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import collectionsApi, { type CommissionRow, type CommissionState } from '@/api/collections';
import ordersApi from '@/api/orders';
import { errorMessage } from '@/api/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import MetricCard from '@/components/dashboard/MetricCard.vue';
import { useAsync } from '@/composables/useAsync';
import { useConfirm } from '@/composables/useConfirm';
import { useNotify } from '@/composables/useNotify';
import { useSessionStore } from '@/stores/session';
import { formatMXN } from '@/utils/format';

/**
 * Comisiones y cobranza. El vendedor ve las suyas (comisión, saldo de cada orden y si está Pagada o Pendiente);
 * Administración ve las de todos y marca el pago. La comisión y el saldo los calcula el servidor:
 * el monto pactado manda; si no hay, 4 % propio / 3 % empresa sobre el monto cotizado.
 */
const session = useSessionStore();
const notify = useNotify();
const { confirmar } = useConfirm();
useRoute();
const ops = computed(() => session.isOperations);

const state = ref<CommissionState | ''>('');
const sellerId = ref('');
const { data, loading, error, reload } = useAsync(() => collectionsApi.commissions({ state: state.value || undefined, sellerId: sellerId.value || undefined }).then((r) => r.data));
watch([state, sellerId], () => reload());

const items = computed(() => data.value?.items ?? []);
// Lista de vendedores para filtrar (solo Administración): sale de lo que ya devolvió el servidor
const knownSellers = ref<Array<{ id: string; fullName: string }>>([]);
watch(data, (d) => {
  if (!ops.value || !d) return;
  const map = new Map(knownSellers.value.map((s) => [s.id, s]));
  d.items.forEach((r) => map.set(r.seller.id, r.seller));
  knownSellers.value = [...map.values()].sort((a, b) => a.fullName.localeCompare(b.fullName));
});

const STATES: Array<{ value: CommissionState | ''; label: string }> = [
  { value: '', label: 'Todas' },
  { value: 'PENDING', label: 'Pendientes' },
  { value: 'PAID', label: 'Pagadas' },
  { value: 'IN_PROGRESS', label: 'En proceso' },
];
const stateLabel = (s: CommissionState) => ({ PENDING: 'Pendiente', PAID: 'Pagada', IN_PROGRESS: 'En proceso', NONE: 'Sin comisión' })[s];
const stateClass = (s: CommissionState) => ({ PENDING: 'bg-arena text-foreground', PAID: 'bg-stage-complete text-foreground', IN_PROGRESS: 'bg-secondary text-secondary-foreground', NONE: 'bg-secondary text-muted-foreground' })[s];

const paying = ref<string | null>(null);
const markPaid = async (r: CommissionRow) => {
  const ok = await confirmar({
    title: `¿Marcar la comisión de ${r.seller.fullName} como pagada?`,
    message: `${r.folio} · ${formatMXN(r.commission)}`,
    confirmText: 'Marcar como pagada',
  });
  if (!ok) return;
  paying.value = r.orderId;
  try {
    await ordersApi.update(r.orderId, { commissionPaid: true });
    notify.success('Comisión marcada como pagada');
    await reload();
  } catch (e) {
    notify.error(errorMessage(e));
  } finally {
    paying.value = null;
  }
};
</script>

<template>
  <PageHeader :title="ops ? 'Comisiones' : 'Comisiones y cobranza'" :description="ops ? 'Comisiones de los vendedores y su estado de pago.' : 'Tus comisiones y el saldo de tus órdenes.'" />

  <div v-if="data" class="mb-6 grid gap-3 sm:grid-cols-3">
    <MetricCard label="Comisiones pendientes" :value="formatMXN(data.totals.pending)" tone="alert" hint="De órdenes ya pagadas" disabled />
    <MetricCard label="Comisiones pagadas" :value="formatMXN(data.totals.paid)" tone="positive" disabled />
    <MetricCard label="En proceso" :value="formatMXN(data.totals.inProgress)" hint="Se devengan al cobrar la orden" disabled />
  </div>

  <div class="mb-4 flex flex-wrap items-center gap-3">
    <div class="flex flex-wrap gap-1" role="group" aria-label="Estado">
      <Button v-for="s in STATES" :key="s.value" size="sm" :variant="state === s.value ? 'default' : 'outline'" :aria-pressed="state === s.value" @click="state = s.value">{{ s.label }}</Button>
    </div>
    <div v-if="ops && knownSellers.length" class="w-56">
      <label class="sr-only" for="com-seller">Vendedor</label>
      <NativeSelect id="com-seller" v-model="sellerId" class="h-9 text-sm">
        <option value="">Todos los vendedores</option>
        <option v-for="s in knownSellers" :key="s.id" :value="s.id">{{ s.fullName }}</option>
      </NativeSelect>
    </div>
  </div>

  <div v-if="loading" class="flex flex-col gap-3" aria-hidden="true"><Skeleton v-for="n in 5" :key="n" class="h-20 rounded-xl" /></div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />
  <EmptyState v-else-if="!items.length" :title="state ? 'Sin resultados' : ops ? 'Aún no hay comisiones' : 'Todavía no tienes comisiones'" :description="state ? 'Ninguna comisión coincide con el filtro.' : 'Aparecen cuando una venta se aprueba.'" />

  <ul v-else class="flex flex-col gap-2">
    <li v-for="r in items" :key="r.orderId" class="grid gap-2 rounded-xl border bg-card p-3 lg:grid-cols-[7rem_minmax(10rem,1.6fr)_9rem_7rem_7rem_8rem_9rem] lg:items-center lg:gap-3">
      <span class="t-label text-muted-foreground">{{ r.folio }}</span>
      <div class="min-w-0">
        <p class="truncate font-semibold">{{ r.client.businessName }}</p>
        <p v-if="ops" class="t-body-sm truncate text-muted-foreground">Vendedor: {{ r.seller.fullName }}</p>
        <Badge v-if="r.isWarranty" variant="secondary" class="mt-1">Garantía</Badge>
      </div>
      <StatusBadge :stage="r.status" class="w-fit whitespace-nowrap" />
      <p class="font-numero tabular-nums lg:text-right"><span class="t-body-sm mr-2 text-muted-foreground lg:hidden">Monto</span>{{ r.quotedAmount === null ? '—' : formatMXN(r.quotedAmount) }}</p>
      <p :class="['font-numero tabular-nums lg:text-right', r.balance ? 'text-primary' : '']"><span class="t-body-sm mr-2 text-muted-foreground lg:hidden">Saldo</span>{{ r.balance === null ? '—' : formatMXN(r.balance) }}</p>
      <div class="flex items-center gap-2 lg:flex-col lg:items-end lg:gap-1">
        <span class="font-numero text-lg font-semibold tabular-nums"><span class="t-body-sm mr-2 font-normal text-muted-foreground lg:hidden">Comisión</span>{{ formatMXN(r.commission) }}</span>
        <span :class="['t-label rounded-full px-2.5 py-1', stateClass(r.state)]">{{ stateLabel(r.state) }}</span>
      </div>
      <div class="flex lg:justify-end">
        <LoadingButton v-if="ops && r.state === 'PENDING'" size="sm" writes :loading="paying === r.orderId" loading-text="…" @click="markPaid(r)">Marcar pagada</LoadingButton>
      </div>
    </li>
  </ul>
</template>
