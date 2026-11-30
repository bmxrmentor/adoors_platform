<script setup lang="ts">
import { computed, ref } from 'vue';
import financeApi, { type ProfitSummary } from '@/api/finance';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import Field from '@/components/ui/Field.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import StatTile from '@/components/ui/StatTile.vue';
import ProfitChart from '@/components/finance/ProfitChart.vue';
import OrderDetailModal from '@/components/orders/OrderDetailModal.vue';
import { useAsync } from '@/composables/useAsync';
import { useNotify } from '@/composables/useNotify';
import { formatDate, formatMXN } from '@/utils/format';

/**
 * Dashboard financiero global (Dirección y Superadmin). Utilidad, margen y gráfica los calcula el servidor;
 * la utilidad solo cuenta ventas con costos y las demás se listan aparte para capturarlas.
 * "Utilidad neta del mes" no depende del selector de periodo.
 */
const notify = useNotify();
const from = ref('');
const to = ref('');
const applied = ref<{ from?: string; to?: string }>({});
const { data, loading, error, reload } = useAsync(() => financeApi.director(applied.value).then((r) => r.data));

const apply = async () => {
  if (from.value && to.value && from.value > to.value) return notify.error('La fecha inicial no puede ser posterior a la final');
  applied.value = { from: from.value || undefined, to: to.value || undefined };
  await reload();
};
const clear = async () => {
  from.value = to.value = '';
  await apply();
};

const hasSales = computed(() => !!data.value && (data.value.summary.sold > 0 || data.value.series.length > 0));
const tone = (n: number) => (n < 0 ? 'alert' : 'positive');
const pct = (n: number) => `${n.toFixed(1)}%`;
const services = computed(() => (data.value ? ([['Venta de equipos', data.value.byService.sales], ['Mantenimientos', data.value.byService.maintenance]] as Array<[string, ProfitSummary]>) : []));

const detailId = ref<string | null>(null);
const detailOpen = ref(false);
const openOrder = (id: string) => {
  detailId.value = id;
  detailOpen.value = true;
};
</script>

<template>
  <PageHeader title="Dashboard financiero" description="Utilidad global: lo vendido menos sus costos directos." />

  <form class="mb-6 flex flex-wrap items-end gap-3" novalidate @submit.prevent="apply">
    <Field v-slot="{ id }" label="Desde"><Input :id="id" v-model="from" type="date" class="w-44" /></Field>
    <Field v-slot="{ id }" label="Hasta"><Input :id="id" v-model="to" type="date" class="w-44" /></Field>
    <Button type="submit" variant="outline">Aplicar</Button>
    <Button v-if="from || to" type="button" variant="ghost" @click="clear">Mes actual</Button>
  </form>

  <div v-if="loading" class="space-y-6" aria-hidden="true">
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Skeleton v-for="n in 4" :key="n" class="h-24 rounded-xl" /></div>
    <Skeleton class="h-52 rounded-xl" />
  </div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />

  <div v-else-if="data" class="flex flex-col gap-8">
    <section aria-labelledby="net">
      <h2 id="net" class="t-label mb-3 uppercase tracking-wide text-muted-foreground">Utilidad neta del mes (órdenes cerradas)</h2>
      <div class="grid gap-3 sm:grid-cols-3">
        <StatTile label="Utilidad neta" :value="formatMXN(data.netProfitMonth.profit)" :tone="tone(data.netProfitMonth.profit)" :hint="`Margen ${pct(data.netProfitMonth.margin)}`" />
        <StatTile label="Vendido (cerradas)" :value="formatMXN(data.netProfitMonth.sold)" />
        <StatTile label="Costos" :value="formatMXN(data.netProfitMonth.cost)" />
      </div>
    </section>

    <section :aria-label="`Periodo ${formatDate(data.period.from)} a ${formatDate(data.period.to)}`">
      <h2 class="t-label mb-3 uppercase tracking-wide text-muted-foreground">Periodo: {{ formatDate(data.period.from) }} – {{ formatDate(data.period.to) }}</h2>
      <EmptyState v-if="!hasSales" title="Sin ventas en este periodo" description="Prueba con otro rango de fechas." />
      <template v-else>
        <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile label="Vendido" :value="formatMXN(data.summary.sold)" />
          <StatTile label="Costos (ventas con costos)" :value="formatMXN(data.summary.cost)" />
          <StatTile label="Utilidad" :value="formatMXN(data.summary.profit)" :tone="tone(data.summary.profit)" />
          <StatTile label="Margen" :value="pct(data.summary.margin)" :tone="tone(data.summary.profit)" :hint="`Sobre ${formatMXN(data.summary.price)} con costos`" />
        </div>

        <div class="mt-3 grid gap-3 md:grid-cols-2">
          <StatTile v-for="[name, s] in services" :key="name" :label="name" :value="formatMXN(s.profit)" :tone="tone(s.profit)" :hint="`Vendido ${formatMXN(s.sold)} · margen ${pct(s.margin)}`" />
        </div>

        <Card v-if="data.series.length" class="mt-4 p-4">
          <h3 class="t-h3 mb-2">Utilidad por día de venta</h3>
          <ProfitChart :series="data.series" />
        </Card>
      </template>
    </section>

    <section v-if="data.withoutCosts.length" aria-labelledby="nocost">
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <h2 id="nocost" class="t-label uppercase tracking-wide text-muted-foreground">Ventas sin costos</h2>
        <Badge variant="destructive">{{ data.summary.withoutCosts }} · {{ formatMXN(data.summary.soldWithoutCosts) }}</Badge>
      </div>
      <p class="t-body-sm mb-3 text-muted-foreground">No suman a la utilidad hasta que se capturen sus costos. Ábrelas para capturarlos.</p>
      <ul class="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        <li v-for="r in data.withoutCosts" :key="r.id">
          <button type="button" class="flex w-full items-center justify-between gap-3 rounded-lg border bg-card p-3 text-left [@media(hover:hover)]:hover:border-primary/40" @click="openOrder(r.id)">
            <span class="min-w-0"><span class="t-label block text-muted-foreground">{{ r.folio }}</span><span class="block truncate font-medium">{{ r.clientName }}</span><span class="t-body-sm text-muted-foreground">{{ r.sellerName ?? 'Sin vendedor' }}</span></span>
            <span class="font-numero shrink-0 font-semibold">{{ formatMXN(r.amount) }}</span>
          </button>
        </li>
      </ul>
    </section>
  </div>

  <OrderDetailModal v-model:open="detailOpen" :order-id="detailId" @changed="reload" />
</template>
