<script setup lang="ts">
import { computed, ref } from 'vue';
import { AlertTriangle } from '@lucide/vue';
import financeApi, { type ProfitSummary } from '@/api/finance';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import DateRangePicker from '@/components/ui/DateRangePicker.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import StatTile from '@/components/ui/StatTile.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import SoldCostChart from '@/components/finance/SoldCostChart.vue';
import OrderDetailModal from '@/components/orders/OrderDetailModal.vue';
import { useAsync } from '@/composables/useAsync';
import { formatMXN } from '@/utils/format';

/**
 * Dashboard Financiero Global (Dirección y Superadmin), igual al del sistema anterior (`specs/dashboard-financiero.md`):
 * 3 tarjetas, aviso de costos pendientes, "Vendido y costos por día" y selector de periodo con calendario. Todas las
 * cifras las calcula el servidor. "Utilidad de Trabajos Terminados" es del mes en curso y no depende del periodo.
 */
const range = ref({ from: '', to: '' });
const { data, loading, error, reload } = useAsync(() =>
  financeApi.director(range.value.from ? { from: range.value.from, to: range.value.to } : {}).then((r) => r.data),
);

// El selector arranca con el periodo que devolvió el servidor (por omisión, el mes en curso en México)
const shown = computed({
  get: () => (range.value.from ? range.value : data.value ? { from: data.value.period.from.slice(0, 10), to: dayOf(data.value.period.to) } : { from: '', to: '' }),
  set: (v) => {
    range.value = v;
    reload();
  },
});
/** Fin del periodo (23:59:59 en México, guardado en UTC) → su día en México */
function dayOf(iso: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(iso));
}
const resetMonth = () => {
  range.value = { from: '', to: '' };
  reload();
};

const tone = (n: number) => (n < 0 ? 'alert' : 'positive');
const services = computed(() => (data.value ? ([['Venta de equipos', data.value.byService.sales], ['Mantenimientos', data.value.byService.maintenance]] as Array<[string, ProfitSummary]>) : []));
const pending = computed(() => data.value?.withoutCosts ?? []);

const pendingOpen = ref(false);
// Desglose de "Total Vendido": las órdenes del periodo agrupadas por tipo; los subtotales los da el servidor (byService)
const soldOpen = ref(false);
const soldGroups = computed(() => {
  if (!data.value) return [];
  const all = data.value.soldOrders;
  return [
    { name: 'Venta de equipos', total: data.value.byService.sales.sold, rows: all.filter((r) => r.serviceType !== 'MAINTENANCE') },
    { name: 'Mantenimientos', total: data.value.byService.maintenance.sold, rows: all.filter((r) => r.serviceType === 'MAINTENANCE') },
  ].filter((g) => g.rows.length);
});
const fechaCorta = (iso: string) => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' }).format(new Date(iso));
const detailId = ref<string | null>(null);
const detailOpen = ref(false);
const openOrder = (id: string) => {
  pendingOpen.value = false;
  soldOpen.value = false;
  detailId.value = id;
  detailOpen.value = true;
};
</script>

<template>
  <PageHeader title="Dashboard Financiero Global" description="Indicadores operativos y actividad reciente." />

  <div class="mb-6 flex flex-wrap items-center gap-2">
    <DateRangePicker v-model="shown" label="Periodo" />
    <Button v-if="range.from" variant="ghost" @click="resetMonth">Mes actual</Button>
  </div>

  <div v-if="loading" class="space-y-6" aria-hidden="true">
    <div class="grid gap-3 md:grid-cols-3"><Skeleton v-for="n in 3" :key="n" class="h-32 rounded-xl" /></div>
    <Skeleton class="h-72 rounded-xl" />
  </div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />

  <div v-else-if="data" class="flex flex-col gap-6">
    <section aria-label="Resumen" class="grid gap-3 md:grid-cols-3">
      <StatTile
        label="Utilidad de Trabajos Terminados"
        :value="formatMXN(data.netProfitMonth.profit)"
        :tone="tone(data.netProfitMonth.profit)"
        hint="Terminados o cobrados este mes, aunque se hayan vendido antes"
        emphasis
      />
      <StatTile label="Total Vendido" :value="formatMXN(data.summary.sold)" hint="Órdenes aprobadas a cobradas · periodo" :action="`Ver desglose (${data.soldOrders.length})`" @click="soldOpen = true" />
      <StatTile label="Costos Directos" :value="formatMXN(data.summary.cost)" hint="Materiales + mano de obra + comisión" />
    </section>

    <p v-if="pending.length" role="status" class="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium text-service-maintenance">
      <AlertTriangle class="size-4 shrink-0" aria-hidden="true" />
      <span>
        Costos pendientes: {{ pending.length }} {{ pending.length === 1 ? 'venta' : 'ventas' }} sin costos capturados ({{ formatMXN(data.withoutCostsTotal) }}).
        No se suman hasta capturarlos.
      </span>
      <button type="button" class="font-bold underline underline-offset-2 [@media(hover:hover)]:hover:opacity-80" @click="pendingOpen = true">Ver órdenes</button>
    </p>

    <Card class="p-4 sm:p-5">
      <h2 class="t-h3 mb-3">Vendido y costos por día</h2>
      <p v-if="!data.series.length" class="py-12 text-center text-muted-foreground">Sin ventas en el periodo seleccionado.</p>
      <SoldCostChart v-else :series="data.series" />
    </Card>

    <section aria-labelledby="by-service">
      <h2 id="by-service" class="t-label mb-3 uppercase tracking-wide text-muted-foreground">Por tipo de servicio · periodo</h2>
      <div class="grid gap-3 md:grid-cols-2">
        <StatTile v-for="[name, s] in services" :key="name" :label="name" :value="formatMXN(s.profit)" :tone="tone(s.profit)" :hint="`Vendido ${formatMXN(s.sold)} · margen ${s.margin.toFixed(1)}%`" />
      </div>
    </section>
  </div>

  <ResponsiveModal v-model:open="pendingOpen" title="Ventas sin costos capturados" description="Abre cada orden y llena su estructura de costos para que cuente en la utilidad." wide>
    <ul class="flex flex-col divide-y">
      <li v-for="r in pending" :key="r.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
        <div class="min-w-0 flex-1">
          <p class="t-label text-muted-foreground">{{ r.folio }}</p>
          <p class="truncate font-medium">{{ r.clientName }}</p>
          <p class="t-body-sm text-muted-foreground">{{ r.sellerName ?? 'Sin vendedor' }}</p>
        </div>
        <StatusBadge :stage="r.status" />
        <p class="font-numero w-28 shrink-0 text-right text-lg font-semibold tabular-nums">{{ r.amount === null ? '—' : formatMXN(r.amount) }}</p>
        <Button size="sm" @click="openOrder(r.id)">Capturar costos</Button>
      </li>
    </ul>
  </ResponsiveModal>

  <ResponsiveModal
    v-model:open="soldOpen"
    title="Total Vendido"
    :description="data ? `${data.soldOrders.length} órdenes · ${formatMXN(data.summary.sold)} · toca una para abrirla` : ''"
    wide
  >
    <section v-for="g in soldGroups" :key="g.name" class="mb-5 last:mb-0">
      <div class="flex items-baseline justify-between border-b pb-2">
        <h3 class="t-label uppercase tracking-wide text-muted-foreground">{{ g.name }} · {{ g.rows.length }}</h3>
        <p class="font-numero font-semibold tabular-nums">{{ formatMXN(g.total) }}</p>
      </div>
      <ul class="flex flex-col divide-y">
        <li v-for="r in g.rows" :key="r.id">
          <button type="button" class="flex w-full flex-wrap items-center gap-x-4 gap-y-1 py-3 text-left [@media(hover:hover)]:hover:bg-muted/50" @click="openOrder(r.id)">
            <span class="t-body-sm w-14 shrink-0 text-muted-foreground">{{ fechaCorta(r.soldAt) }}</span>
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium">{{ r.clientName }}</span>
              <span class="t-body-sm block text-muted-foreground">{{ r.folio }} · {{ r.sellerName ?? 'Sin vendedor' }}</span>
            </span>
            <StatusBadge :stage="r.status" />
            <span class="w-32 shrink-0 text-right">
              <span class="font-numero block text-lg font-semibold tabular-nums">{{ r.amount === null ? '—' : formatMXN(r.amount) }}</span>
              <span :class="['t-body-sm block', r.profit === null ? 'text-service-maintenance' : r.profit < 0 ? 'text-destructive' : 'text-profit-positive']">
                {{ r.profit === null ? 'Sin costos' : `Utilidad ${formatMXN(r.profit)}` }}
              </span>
            </span>
          </button>
        </li>
      </ul>
    </section>
    <p v-if="!soldGroups.length" class="py-6 text-center text-muted-foreground">No hay ventas en este periodo.</p>
  </ResponsiveModal>

  <OrderDetailModal v-model:open="detailOpen" :order-id="detailId" @changed="reload" />
</template>
