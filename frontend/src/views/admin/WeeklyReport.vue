<script setup lang="ts">
import { computed, ref } from 'vue';
import { AlertTriangle, ChevronLeft, ChevronRight, Copy } from '@lucide/vue';
import dashboardApi, { type WeeklyIds, type WeeklyMetrics, type WeeklyRow } from '@/api/dashboard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import MetricCard from '@/components/dashboard/MetricCard.vue';
import OrderDetailModal from '@/components/orders/OrderDetailModal.vue';
import { useAsync } from '@/composables/useAsync';
import { useNotify } from '@/composables/useNotify';
import { formatMXN } from '@/utils/format';
import { channelLabel, DAYS_WITHOUT_CONTACT, rejectionLabel } from '@/utils/labels';

/**
 * Reporte Semanal de ventas (Administración y Dirección), igual al del sistema anterior (`specs/reporte-semanal.md`).
 * Semana de lunes a domingo en hora de México. Todas las cifras y listas las arma el servidor; aquí solo se pintan,
 * se abren sus órdenes y se copia el resumen para WhatsApp.
 */
const notify = useNotify();
const week = ref<string | undefined>(undefined);
const sellerId = ref('');

const { data, loading, error, isEmpty, reload } = useAsync(
  () => dashboardApi.weekly({ week: week.value, sellerId: sellerId.value || undefined }).then((r) => r.data),
  { isEmpty: (d) => d.orders.length === 0 && d.sellers.length === 0 },
);

const go = (day: string | undefined) => {
  week.value = day;
  reload();
};
const onSeller = (v?: string) => {
  sellerId.value = v ?? '';
  reload();
};

const DAY = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const short = (iso: string) => DAY.format(new Date(`${iso}T12:00:00Z`)).replace(/\./g, '');
const weekLabel = computed(() => (data.value ? `${short(data.value.week.monday)} – ${short(data.value.week.sunday)} ${data.value.week.sunday.slice(0, 4)}` : ''));

const rows = computed(() => new Map((data.value?.orders ?? []).map((o) => [o.id, o])));
const pick = (ids: string[]) => ids.map((id) => rows.value.get(id)).filter((r): r is WeeklyRow => !!r);
const alertIds = (m: WeeklyMetrics) => [...new Set([...m.withoutContact.ids, ...m.withoutChannel.ids])];

// ───────────── desglose ─────────────
const list = ref<{ title: string; rows: WeeklyRow[] } | null>(null);
const listOpen = ref(false);
const openList = (title: string, ids: string[]) => {
  if (!ids.length) return;
  // Como en el sistema anterior: primero las que llevan más tiempo sin contacto
  list.value = { title, rows: pick(ids).sort((a, b) => b.daysWithoutContact - a.daysWithoutContact) };
  listOpen.value = true;
};
const detailId = ref<string | null>(null);
const detailOpen = ref(false);
const openOrder = (id: string) => {
  listOpen.value = false;
  detailId.value = id;
  detailOpen.value = true;
};

const kpis = computed(() => {
  const t = data.value?.total;
  if (!t) return [];
  return [
    { key: 'newProspects', label: 'Prospectos nuevos', m: t.newProspects, title: 'Prospectos nuevos de la semana' },
    { key: 'following', label: 'En seguimiento', m: t.following, hint: 'al día de hoy', title: 'En seguimiento (hoy)' },
    { key: 'quotesSent', label: 'Cotizaciones enviadas', m: t.quotesSent, title: 'Cotizaciones enviadas en la semana' },
    { key: 'toClose', label: 'Por cerrar', m: t.toClose, hint: 'al día de hoy', title: 'Por cerrar (cotización enviada)' },
    { key: 'closed', label: 'Cerrados', m: t.closed, tone: 'positive' as const, title: 'Cerrados en la semana' },
    { key: 'lost', label: 'Perdidos', m: t.lost, tone: t.lost.ids.length ? ('alert' as const) : undefined, title: 'Perdidos en la semana' },
  ];
});
const kpiHint = (k: { m: WeeklyIds; hint?: string }) => [k.m.amount !== undefined ? formatMXN(k.m.amount) : null, k.hint].filter(Boolean).join(' · ') || undefined;

const COLUMNS: Array<{ key: keyof WeeklyMetrics; label: string }> = [
  { key: 'newProspects', label: 'Nuevos' },
  { key: 'following', label: 'Seguimiento' },
  { key: 'quotesSent', label: 'Cotizaciones' },
  { key: 'toClose', label: 'Por cerrar' },
  { key: 'closed', label: 'Cerrados' },
  { key: 'lost', label: 'Perdidos' },
];

const maxLoss = computed(() => Math.max(1, ...(data.value?.lossReasons ?? []).map((r) => r.ids.length)));

// ───────────── copiar resumen (texto para WhatsApp) ─────────────
const block = (m: WeeklyMetrics) =>
  [
    `• Prospectos nuevos: ${m.newProspects.ids.length}`,
    `• En seguimiento: ${m.following.ids.length}`,
    `• Cotizaciones enviadas: ${m.quotesSent.ids.length} (${formatMXN(m.quotesSent.amount ?? 0)})`,
    `• Por cerrar: ${m.toClose.ids.length} (${formatMXN(m.toClose.amount ?? 0)})`,
    `• Cerrados: ${m.closed.ids.length} (${formatMXN(m.closed.amount ?? 0)})`,
    `• Perdidos: ${m.lost.ids.length}`,
  ].join('\n');
const summary = computed(() => {
  const d = data.value;
  if (!d) return '';
  const parts = [`📊 *Reporte semanal ADoors*\n${weekLabel.value}`];
  if (!sellerId.value) parts.push(`*Total*\n${block(d.total)}`);
  for (const s of d.sellers) parts.push(`*${s.name}*\n${block(s)}`);
  if (d.lossReasons.length) parts.push(`*Motivos de pérdida*\n${d.lossReasons.map((r) => `• ${rejectionLabel(r.reason) ?? 'Sin motivo'}: ${r.ids.length}`).join('\n')}`);
  if (d.total.withoutContact.ids.length) parts.push(`⚠️ ${d.total.withoutContact.ids.length} prospectos con más de ${DAYS_WITHOUT_CONTACT} días sin contacto`);
  return parts.join('\n\n');
});
const copy = async () => {
  try {
    await navigator.clipboard.writeText(summary.value);
    notify.success('Resumen copiado. Pégalo en WhatsApp.');
  } catch {
    notify.error('No se pudo copiar el resumen');
  }
};

const contactText = (r: WeeklyRow) => (r.daysWithoutContact <= 0 ? 'hoy' : r.daysWithoutContact === 1 ? 'ayer' : `hace ${r.daysWithoutContact} días`);
</script>

<template>
  <PageHeader title="Reporte Semanal" description="Prospectos, cotizaciones y cierres por vendedor, de lunes a domingo." />

  <!-- Semana, vendedor y copiar -->
  <div class="mb-6 flex flex-wrap items-center gap-2">
    <div class="flex items-center rounded-lg border bg-card">
      <Button variant="ghost" size="icon" aria-label="Semana anterior" :disabled="!data" @click="go(data?.week.previous)"><ChevronLeft aria-hidden="true" /></Button>
      <span class="min-w-40 px-1 text-center font-semibold" aria-live="polite">{{ weekLabel || 'Semana' }}</span>
      <Button variant="ghost" size="icon" aria-label="Semana siguiente" :disabled="!data?.week.next" @click="go(data?.week.next ?? undefined)"><ChevronRight aria-hidden="true" /></Button>
    </div>
    <Button v-if="data && !data.week.current" variant="outline" @click="go(undefined)">Esta semana</Button>
    <label class="sr-only" for="weekly-seller">Vendedor</label>
    <NativeSelect id="weekly-seller" class="w-auto min-w-48" :model-value="sellerId" @update:model-value="onSeller">
      <option value="">Todos los vendedores</option>
      <option v-for="s in data?.sellerOptions ?? []" :key="s.id" :value="s.id">{{ s.name }}</option>
      <option value="none">Sin vendedor</option>
    </NativeSelect>
    <Button class="sm:ml-auto" :disabled="!data" @click="copy"><Copy aria-hidden="true" /> Copiar resumen</Button>
  </div>

  <div v-if="loading" class="space-y-6" aria-hidden="true">
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"><Skeleton v-for="n in 6" :key="n" class="h-28 rounded-xl" /></div>
    <Skeleton class="h-64 rounded-xl" />
  </div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />
  <EmptyState v-else-if="isEmpty" title="Sin movimiento esta semana" description="No hay prospectos, cotizaciones ni cierres de venta que reportar." />

  <div v-else-if="data" class="flex flex-col gap-6">
    <!-- Totales -->
    <section aria-label="Totales de la semana" class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <MetricCard
        v-for="k in kpis"
        :key="k.key"
        :label="k.label"
        :value="k.m.ids.length"
        :hint="kpiHint(k)"
        :tone="k.tone"
        :disabled="!k.m.ids.length"
        @open="openList(k.title, k.m.ids)"
      />
    </section>

    <!-- Por vendedor: tabla en escritorio -->
    <section aria-labelledby="by-seller" class="flex flex-col gap-3">
      <h2 id="by-seller" class="t-h3">Por vendedor</h2>
      <div class="hidden overflow-x-auto rounded-xl border bg-card md:block">
        <table class="w-full text-left">
          <caption class="sr-only">Métricas de la semana por vendedor</caption>
          <thead class="bg-muted text-sm text-muted-foreground">
            <tr>
              <th scope="col" class="px-3 py-3 font-semibold">Vendedor</th>
              <th v-for="c in COLUMNS" :key="c.key" scope="col" class="px-3 py-3 text-right font-semibold">{{ c.label }}</th>
              <th scope="col" class="px-3 py-3 text-right font-semibold">Alertas</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-for="s in data.sellers" :key="s.id ?? 'none'" :class="s.id === null && 'bg-destructive/5'">
              <th scope="row" :class="['px-3 py-3 text-left font-semibold', s.id === null && 'text-destructive']">{{ s.name }}</th>
              <td v-for="c in COLUMNS" :key="c.key" class="px-3 py-3 text-right">
                <span v-if="!s[c.key].ids.length" class="text-muted-foreground">0</span>
                <button v-else type="button" class="font-numero font-semibold tabular-nums text-primary underline-offset-4 hover:underline" @click="openList(`${s.name} · ${c.label}`, s[c.key].ids)">
                  {{ s[c.key].ids.length }}
                  <span v-if="s[c.key].amount" class="t-body-sm block text-muted-foreground">{{ formatMXN(s[c.key].amount!) }}</span>
                </button>
              </td>
              <td class="px-3 py-3 text-right">
                <span v-if="!alertIds(s).length" class="text-muted-foreground">0</span>
                <button v-else type="button" class="font-numero font-semibold tabular-nums text-arena-ink underline-offset-4 hover:underline" @click="openList(`${s.name} · Alertas`, alertIds(s))">{{ alertIds(s).length }}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Celular: una tarjeta por vendedor -->
      <ul class="flex flex-col gap-3 md:hidden">
        <li v-for="s in data.sellers" :key="s.id ?? 'none'" class="rounded-xl border bg-card p-4">
          <h3 :class="['t-h3', s.id === null && 'text-destructive']">{{ s.name }}</h3>
          <dl class="mt-3 grid grid-cols-3 gap-2">
            <div v-for="c in COLUMNS" :key="c.key">
              <dt class="t-body-sm text-muted-foreground">{{ c.label }}</dt>
              <dd>
                <button type="button" class="font-numero min-h-11 text-left text-lg font-semibold tabular-nums disabled:text-muted-foreground" :disabled="!s[c.key].ids.length" @click="openList(`${s.name} · ${c.label}`, s[c.key].ids)">
                  {{ s[c.key].ids.length }}
                </button>
              </dd>
            </div>
          </dl>
          <p v-if="s.closed.amount" class="t-body-sm mt-1 text-muted-foreground">Cerrado: <span class="font-semibold text-foreground">{{ formatMXN(s.closed.amount) }}</span></p>
          <Button v-if="alertIds(s).length" variant="outline" size="sm" class="mt-3 border-arena text-arena-ink" @click="openList(`${s.name} · Alertas`, alertIds(s))">
            <AlertTriangle aria-hidden="true" /> {{ alertIds(s).length }} {{ alertIds(s).length === 1 ? 'alerta' : 'alertas' }}
          </Button>
        </li>
      </ul>
    </section>

    <div class="grid gap-4 md:grid-cols-2">
      <!-- Alertas -->
      <section aria-labelledby="alerts" class="rounded-xl border border-arena bg-arena/10 p-4">
        <h2 id="alerts" class="t-h3 flex items-center gap-2"><AlertTriangle class="text-arena-ink" aria-hidden="true" /> Alertas para hoy</h2>
        <ul class="mt-2 flex flex-col">
          <li v-for="a in [
            { label: `Más de ${DAYS_WITHOUT_CONTACT} días sin contacto`, ids: data.total.withoutContact.ids },
            { label: 'Prospectos activos sin canal', ids: data.total.withoutChannel.ids },
            { label: 'Prospectos sin vendedor', ids: data.withoutSeller.ids },
          ]" :key="a.label">
            <button type="button" class="flex min-h-11 w-full items-center justify-between gap-2 text-left underline-offset-4 enabled:hover:underline disabled:opacity-60" :disabled="!a.ids.length" @click="openList(a.label, a.ids)">
              <span>{{ a.label }}</span>
              <span :class="['font-numero font-semibold tabular-nums', a.ids.length ? 'text-destructive' : 'text-muted-foreground']">{{ a.ids.length }}</span>
            </button>
          </li>
        </ul>
      </section>

      <!-- Motivos de pérdida -->
      <section aria-labelledby="loss" class="rounded-xl border bg-card p-4">
        <h2 id="loss" class="t-h3">¿Por qué se perdieron esta semana?</h2>
        <p v-if="!data.lossReasons.length" class="mt-2 text-muted-foreground">Ninguna venta perdida esta semana.</p>
        <ul v-else class="mt-2 flex flex-col">
          <li v-for="r in data.lossReasons" :key="r.reason ?? 'none'">
            <button type="button" class="flex min-h-11 w-full flex-col gap-1 py-1.5 text-left underline-offset-4 hover:underline" @click="openList(`Perdidos · ${rejectionLabel(r.reason) ?? 'Sin motivo'}`, r.ids)">
              <span class="flex w-full items-baseline justify-between gap-3">
                <span>{{ rejectionLabel(r.reason) ?? 'Sin motivo' }}</span>
                <span class="font-numero font-semibold tabular-nums">{{ r.ids.length }}</span>
              </span>
              <span class="h-2 rounded-full bg-destructive/70" :style="{ width: `${(r.ids.length / maxLoss) * 100}%` }" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </section>
    </div>
  </div>

  <!-- Lista de una cifra: cada orden abre su detalle -->
  <ResponsiveModal v-model:open="listOpen" :title="list?.title ?? ''" :description="list ? `${list.rows.length} ${list.rows.length === 1 ? 'orden' : 'órdenes'} · toca una para abrirla` : ''" wide>
    <ul v-if="list" class="divide-y">
      <li v-for="r in list.rows" :key="r.id">
        <button type="button" class="flex w-full items-start justify-between gap-3 py-3 text-left [@media(hover:hover)]:hover:bg-muted/50" @click="openOrder(r.id)">
          <span class="min-w-0">
            <span class="t-body-sm block text-muted-foreground">{{ r.folio }} · {{ r.sellerName ?? 'Sin vendedor' }}</span>
            <span class="block truncate font-semibold">{{ r.clientName }}</span>
            <span class="mt-1 flex flex-wrap items-center gap-1.5">
              <StatusBadge :stage="r.status" />
              <Badge v-if="r.prospectChannel" variant="outline" class="border-arena bg-arena/20 text-arena-ink">{{ channelLabel(r.prospectChannel) }}</Badge>
              <Badge v-else variant="outline" class="border-arena text-arena-ink">Sin canal</Badge>
              <span :class="['t-body-sm', r.daysWithoutContact > DAYS_WITHOUT_CONTACT ? 'font-semibold text-destructive' : 'text-muted-foreground']">Último contacto: {{ contactText(r) }}</span>
              <span v-if="r.status === 'REJECTED'" class="t-body-sm font-semibold text-destructive">{{ rejectionLabel(r.rejectionReason) ?? 'Sin motivo' }}</span>
            </span>
          </span>
          <span v-if="r.amount" class="font-numero shrink-0 font-semibold tabular-nums">{{ formatMXN(r.amount) }}</span>
        </button>
      </li>
    </ul>
  </ResponsiveModal>

  <OrderDetailModal v-model:open="detailOpen" :order-id="detailId" @changed="reload" />
</template>
