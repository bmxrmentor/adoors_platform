<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useDebounceFn } from '@vueuse/core';
import { Search } from '@lucide/vue';
import collectionsApi, { type CollectionRow, type CollectionStatus } from '@/api/collections';
import ordersApi from '@/api/orders';
import { errorMessage } from '@/api/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import MetricCard from '@/components/dashboard/MetricCard.vue';
import OrderDetailModal from '@/components/orders/OrderDetailModal.vue';
import { useAsync } from '@/composables/useAsync';
import { useConfirm } from '@/composables/useConfirm';
import { useNotify } from '@/composables/useNotify';
import { formatMXN } from '@/utils/format';

/**
 * Cobranza (Administración): órdenes en ruta, instaladas, por cobrar y pagadas, con su saldo.
 * El saldo y los totales los calcula el servidor. Marcar "Pagada" respeta el candado (monto > $0 y costos
 * capturados; las garantías se finalizan sin ambos): el motivo exacto lo manda el backend.
 */
const notify = useNotify();
const { confirmar } = useConfirm();

const status = ref<CollectionStatus | ''>('');
const query = ref('');
const { data, loading, error, reload } = useAsync(() => collectionsApi.collections({ status: status.value || undefined, q: query.value.trim() || undefined }).then((r) => r.data));
const search = useDebounceFn(reload, 300);
watch(query, () => search());
watch(status, () => reload());

const items = computed(() => data.value?.items ?? []);
const STATUS_OPTIONS: Array<{ value: CollectionStatus; label: string }> = [
  { value: 'ON_ROUTE', label: 'En ruta' },
  { value: 'INSTALLED', label: 'Instalado' },
  { value: 'TO_COLLECT', label: 'Por cobrar' },
  { value: 'PAID', label: 'Pagado' },
];

const paying = ref<string | null>(null);
const markPaid = async (r: CollectionRow) => {
  const ok = await confirmar({
    title: `¿Marcar ${r.folio} como pagada?`,
    message: r.balance ? `Todavía hay un saldo pendiente de ${formatMXN(r.balance)}.` : 'La orden pasa a Pagada y se cierra.',
    confirmText: 'Marcar como pagada',
  });
  if (!ok) return;
  paying.value = r.orderId;
  try {
    await ordersApi.stage(r.orderId, { status: 'PAID' });
    notify.success(`${r.folio} marcada como pagada`);
    await reload();
  } catch (e) {
    // 409: sin costos capturados o con monto $0 (mensaje del servidor)
    notify.error(errorMessage(e));
  } finally {
    paying.value = null;
  }
};

const detailId = ref<string | null>(null);
const detailOpen = ref(false);
const open = (r: CollectionRow) => {
  detailId.value = r.orderId;
  detailOpen.value = true;
};
</script>

<template>
  <PageHeader title="Cobranza" description="Órdenes en ruta, instaladas, por cobrar y pagadas, con su saldo pendiente." />

  <div v-if="data" class="mb-6 grid gap-3 sm:grid-cols-3">
    <MetricCard label="Cotizado" :value="formatMXN(data.totals.quoted)" disabled />
    <MetricCard label="Anticipos recibidos" :value="formatMXN(data.totals.downPayment)" disabled />
    <MetricCard label="Saldo pendiente" :value="formatMXN(data.totals.balance)" tone="alert" disabled />
  </div>

  <div class="mb-4 flex flex-wrap items-center gap-3">
    <div class="relative min-w-0 flex-1 sm:max-w-sm">
      <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input v-model="query" type="search" class="pl-9" placeholder="Folio, cliente o teléfono" aria-label="Buscar en cobranza" />
    </div>
    <div class="w-48">
      <label class="sr-only" for="col-status">Etapa</label>
      <NativeSelect id="col-status" v-model="status as string" class="h-9 text-sm">
        <option value="">Todas las etapas</option>
        <option v-for="o in STATUS_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</option>
      </NativeSelect>
    </div>
  </div>

  <div v-if="loading" class="flex flex-col gap-3" aria-hidden="true"><Skeleton v-for="n in 6" :key="n" class="h-20 rounded-xl" /></div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />
  <EmptyState v-else-if="!items.length" :title="query || status ? 'Sin resultados' : 'No hay órdenes por cobrar'" :description="query || status ? 'Ninguna orden coincide con el filtro.' : 'Aquí aparecen las órdenes desde que salen a instalación.'" />

  <template v-else>
    <div class="t-label hidden grid-cols-[7rem_minmax(10rem,1.6fr)_9rem_7rem_7rem_7rem] gap-3 px-3 pb-2 uppercase tracking-wide text-muted-foreground lg:grid" aria-hidden="true">
      <span>Folio</span><span>Cliente</span><span>Etapa</span><span class="text-right">Cotizado</span><span class="text-right">Anticipo</span><span class="text-right">Saldo</span>
    </div>
    <ul class="flex flex-col gap-2">
      <li v-for="r in items" :key="r.orderId" class="grid gap-2 rounded-xl border bg-card p-3 lg:grid-cols-[7rem_minmax(10rem,1.6fr)_9rem_7rem_7rem_7rem] lg:items-center lg:gap-3">
        <span class="t-label text-muted-foreground">{{ r.folio }}</span>
        <div class="min-w-0">
          <button type="button" class="block max-w-full truncate text-left font-semibold hover:underline" @click="open(r)">{{ r.client.businessName }}</button>
          <p class="t-body-sm truncate text-muted-foreground">{{ [r.client.phone, r.seller?.fullName && `Vendedor: ${r.seller.fullName}`].filter(Boolean).join(' · ') }}</p>
          <div class="mt-1 flex flex-wrap gap-1.5">
            <Badge v-if="r.isWarranty" variant="secondary">Garantía</Badge>
            <Badge v-if="r.status !== 'PAID' && !r.isWarranty && r.quotedAmount === null" variant="destructive">Sin monto</Badge>
            <Badge v-if="r.status !== 'PAID' && !r.isWarranty && !r.costsRecorded" variant="outline" class="border-destructive text-destructive">Faltan costos</Badge>
          </div>
        </div>
        <StatusBadge :stage="r.status" class="w-fit whitespace-nowrap" />
        <p class="font-numero tabular-nums lg:text-right"><span class="t-body-sm mr-2 text-muted-foreground lg:hidden">Cotizado</span>{{ r.quotedAmount === null ? '—' : formatMXN(r.quotedAmount) }}</p>
        <p class="font-numero tabular-nums lg:text-right"><span class="t-body-sm mr-2 text-muted-foreground lg:hidden">Anticipo</span>{{ formatMXN(r.downPayment) }}</p>
        <p :class="['font-numero font-semibold tabular-nums lg:text-right', r.balance ? 'text-primary' : '']"><span class="t-body-sm mr-2 font-normal text-muted-foreground lg:hidden">Saldo</span>{{ r.balance === null ? 'Sin monto' : formatMXN(r.balance) }}</p>
        <div class="flex gap-2 lg:col-span-full lg:justify-end">
          <Button variant="outline" size="sm" @click="open(r)">Abrir</Button>
          <LoadingButton v-if="r.status !== 'PAID'" size="sm" writes :loading="paying === r.orderId" loading-text="…" @click="markPaid(r)">Marcar pagada</LoadingButton>
        </div>
      </li>
    </ul>
  </template>

  <OrderDetailModal v-model:open="detailOpen" :order-id="detailId" @changed="reload" />
</template>
