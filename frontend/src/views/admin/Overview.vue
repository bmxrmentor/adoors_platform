<script setup lang="ts">
import { computed, ref } from 'vue';
import dashboardApi, { type Card, type DashRow, type FinanceGroupKey, type OperationalBlock } from '@/api/dashboard';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import Field from '@/components/ui/Field.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import DrillDownModal from '@/components/dashboard/DrillDownModal.vue';
import MetricCard from '@/components/dashboard/MetricCard.vue';
import OrderDetailModal from '@/components/orders/OrderDetailModal.vue';
import { useAsync } from '@/composables/useAsync';
import { useNotify } from '@/composables/useNotify';
import { formatDate, formatMXN } from '@/utils/format';
import { serviceTypeLabel } from '@/utils/labels';

/**
 * Resumen gerencial. TODAS las cifras las calcula el servidor; aquí solo se muestran y, al abrirlas, se listan
 * las mismas filas que las suman. "Hoy" y "Acumulado del mes" no dependen del selector; solo la fila "Periodo".
 */
const notify = useNotify();
const from = ref('');
const to = ref('');
const applied = ref<{ from?: string; to?: string }>({});

const { data, loading, error, reload } = useAsync(() => dashboardApi.overview(applied.value).then((r) => r.data));

const apply = async () => {
  if (from.value && to.value && from.value > to.value) return notify.error('La fecha inicial no puede ser posterior a la final');
  applied.value = { from: from.value || undefined, to: to.value || undefined };
  await reload();
};
const clear = async () => {
  from.value = '';
  to.value = '';
  await apply();
};

const OP_CARDS: Array<{ key: keyof OperationalBlock; label: string }> = [
  { key: 'newContacts', label: 'Nuevos contactos' },
  { key: 'quotesToDo', label: 'Cotizaciones por hacer' },
  { key: 'withoutTechnician', label: 'Aprobadas sin técnico' },
  { key: 'quotesSent', label: 'Cotizaciones enviadas' },
  { key: 'inProgress', label: 'En curso (en ruta)' },
];
const ROWS = computed(() =>
  data.value
    ? [
        { id: 'today', title: 'Hoy', block: data.value.operational.today },
        { id: 'month', title: 'Acumulado del mes', block: data.value.operational.month },
        { id: 'period', title: `Periodo: ${formatDate(data.value.period.from)} – ${formatDate(data.value.period.to)}`, block: data.value.operational.period },
      ]
    : [],
);

const group = ref<FinanceGroupKey>('GLOBAL');
const GROUPS: Array<{ value: FinanceGroupKey; label: string }> = [
  { value: 'GLOBAL', label: 'Global' },
  { value: 'SALES', label: 'Ventas' },
  { value: 'MAINTENANCE', label: 'Mantenimiento' },
];
const finance = computed(() => data.value?.finance[group.value]);

// Desglose y detalle
const drill = ref<{ title: string; rows: DashRow[]; amount?: 'amount' | 'downPayment' } | null>(null);
const drillOpen = computed({ get: () => !!drill.value, set: (v) => !v && (drill.value = null) });
const openCard = (title: string, card: { rows: DashRow[] }, amount?: 'amount' | 'downPayment') => (drill.value = { title, rows: card.rows, amount });
const cardHint = (c: Card) => (c.amount !== undefined ? formatMXN(c.amount) : undefined);
const orderCount = (n: number) => `${n} ${n === 1 ? 'orden' : 'órdenes'}`;

const detailId = ref<string | null>(null);
const detailOpen = ref(false);
const openOrder = (r: DashRow) => {
  detailId.value = r.id;
  detailOpen.value = true;
};
</script>

<template>
  <PageHeader title="Resumen gerencial" description="Lo que pasó hoy, en el mes y en el periodo que elijas." />

  <form class="mb-6 flex flex-wrap items-end gap-3" novalidate @submit.prevent="apply">
    <Field v-slot="{ id }" label="Desde"><Input :id="id" v-model="from" type="date" class="w-44" /></Field>
    <Field v-slot="{ id }" label="Hasta"><Input :id="id" v-model="to" type="date" class="w-44" /></Field>
    <Button type="submit" variant="outline">Aplicar</Button>
    <Button v-if="from || to" type="button" variant="ghost" @click="clear">Mes actual</Button>
  </form>

  <div v-if="loading" class="space-y-6" aria-hidden="true">
    <div v-for="n in 3" :key="n" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><Skeleton v-for="m in 5" :key="m" class="h-24 rounded-xl" /></div>
  </div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />

  <div v-else-if="data" class="flex flex-col gap-8">
    <!-- Operación: cinco tarjetas en tres filas -->
    <section v-for="row in ROWS" :key="row.id" :aria-label="row.title">
      <h2 class="t-label mb-3 uppercase tracking-wide text-muted-foreground">{{ row.title }}</h2>
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard
          v-for="c in OP_CARDS"
          :key="c.key"
          :label="c.label"
          :value="row.block[c.key].count"
          :hint="cardHint(row.block[c.key])"
          :tone="c.key === 'withoutTechnician' && row.block[c.key].count > 0 ? 'alert' : 'default'"
          :disabled="!row.block[c.key].count"
          @open="openCard(`${c.label} · ${row.title}`, row.block[c.key], c.key === 'quotesSent' ? 'amount' : undefined)"
        />
      </div>
    </section>

    <!-- Cotizado / Vendido / Cobrado -->
    <section aria-labelledby="fin">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="fin" class="t-label uppercase tracking-wide text-muted-foreground">Cotizado, vendido y cobrado</h2>
        <div class="flex gap-1" role="group" aria-label="Tipo de servicio">
          <Button v-for="g in GROUPS" :key="g.value" size="sm" :variant="group === g.value ? 'default' : 'outline'" :aria-pressed="group === g.value" @click="group = g.value">{{ g.label }}</Button>
        </div>
      </div>
      <div v-if="finance" class="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Cotizado" :value="formatMXN(finance.quoted.total)" :hint="orderCount(finance.quoted.count)" :disabled="!finance.quoted.count" @open="openCard('Cotizado', finance.quoted, 'amount')" />
        <MetricCard label="Vendido" :value="formatMXN(finance.sold.total)" :hint="orderCount(finance.sold.count)" tone="positive" :disabled="!finance.sold.count" @open="openCard('Vendido', finance.sold, 'amount')" />
        <MetricCard label="Cobrado (anticipos)" :value="formatMXN(finance.collected.total)" :hint="orderCount(finance.collected.count)" :disabled="!finance.collected.count" @open="openCard('Cobrado', finance.collected, 'downPayment')" />
      </div>
    </section>

    <!-- Balance global -->
    <section aria-labelledby="bal">
      <h2 id="bal" class="t-label mb-3 uppercase tracking-wide text-muted-foreground">Balance global del periodo</h2>
      <div class="grid gap-3 md:grid-cols-3">
        <MetricCard label="Gran total" :value="formatMXN(data.balance.grand)" tone="positive" disabled />
        <MetricCard label="Venta de equipos" :value="formatMXN(data.balance.sales)" disabled />
        <MetricCard label="Mantenimientos" :value="formatMXN(data.balance.maintenance)" disabled />
      </div>
    </section>

    <!-- Instalaciones -->
    <div class="grid gap-6 lg:grid-cols-2">
      <section aria-labelledby="act">
        <h2 id="act" class="t-label mb-3 uppercase tracking-wide text-muted-foreground">Instalaciones activas</h2>
        <EmptyState v-if="!data.activeInstallations.length" title="Nada en ruta ahora" />
        <ul v-else class="flex flex-col gap-2">
          <li v-for="r in data.activeInstallations" :key="r.id">
            <button type="button" class="w-full rounded-xl border bg-card p-3 text-left hover:border-primary/40" @click="openOrder(r)">
              <span class="t-label text-muted-foreground">{{ r.folio }}</span>
              <span class="block font-semibold">{{ r.clientName }}</span>
              <span class="t-body-sm text-muted-foreground">{{ serviceTypeLabel(r.serviceType) }} · Técnico: {{ r.installerName ?? 'Sin asignar' }}</span>
            </button>
          </li>
        </ul>
      </section>
      <section aria-labelledby="rec">
        <h2 id="rec" class="t-label mb-3 uppercase tracking-wide text-muted-foreground">Instalaciones recientes</h2>
        <EmptyState v-if="!data.recentInstallations.length" title="Aún no hay instalaciones terminadas" />
        <ul v-else class="flex flex-col gap-2">
          <li v-for="r in data.recentInstallations" :key="r.id">
            <button type="button" class="w-full rounded-xl border bg-card p-3 text-left hover:border-primary/40" @click="openOrder(r)">
              <span class="t-label text-muted-foreground">{{ r.folio }}</span>
              <span class="block font-semibold">{{ r.clientName }}</span>
              <span class="t-body-sm text-muted-foreground">{{ serviceTypeLabel(r.serviceType) }} · Técnico: {{ r.installerName ?? 'Sin asignar' }}</span>
            </button>
          </li>
        </ul>
      </section>
    </div>
  </div>

  <DrillDownModal v-if="drill" v-model:open="drillOpen" :title="drill.title" :rows="drill.rows" :show-amount="drill.amount" />
  <OrderDetailModal v-model:open="detailOpen" :order-id="detailId" />
</template>
