<script setup lang="ts">
import { ref } from 'vue';
import { Clock, HardHat } from '@lucide/vue';
import dashboardApi, { type DashRow } from '@/api/dashboard';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import OrderDetailModal from '@/components/orders/OrderDetailModal.vue';
import { useAsync } from '@/composables/useAsync';
import { formatDateTime, formatDuration } from '@/utils/format';
import { serviceTypeLabel } from '@/utils/labels';

/** Rendimiento técnico (Dirección): terminadas del mes, duración promedio (llegada → evidencia), orden activa e historial. */
const { data, loading, error, isEmpty, reload } = useAsync(() => dashboardApi.installers().then((r) => r.data), { isEmpty: (d) => d.items.length === 0 });

const detailId = ref<string | null>(null);
const detailOpen = ref(false);
const openOrder = (r: DashRow) => {
  detailId.value = r.id;
  detailOpen.value = true;
};
</script>

<template>
  <PageHeader title="Rendimiento técnico" description="Instalaciones terminadas este mes y cuánto tarda cada una." />

  <div v-if="loading" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true"><Skeleton v-for="n in 3" :key="n" class="h-44 rounded-xl" /></div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />
  <EmptyState v-else-if="isEmpty" title="No hay instaladores activos" description="Invita a un instalador desde Personal." />

  <ul v-else-if="data" class="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
    <li v-for="i in data.items" :key="i.id">
      <Card class="gap-3 p-4">
        <div class="flex items-start justify-between gap-2">
          <h2 class="t-h3 flex items-center gap-2 truncate"><HardHat class="size-5 shrink-0" aria-hidden="true" />{{ i.fullName }}</h2>
          <Badge v-if="!i.active" variant="secondary">Inactivo</Badge>
        </div>
        <dl class="grid grid-cols-2 gap-3">
          <div><dd class="font-numero text-3xl font-semibold tabular-nums">{{ i.finishedThisMonth }}</dd><dt class="t-body-sm text-muted-foreground">Terminadas este mes</dt></div>
          <div><dd class="font-numero text-3xl font-semibold tabular-nums">{{ formatDuration(i.averageDurationMs) }}</dd><dt class="t-body-sm text-muted-foreground">Duración promedio</dt></div>
        </dl>
        <button v-if="i.activeOrder" type="button" class="rounded-lg bg-muted p-3 text-left" @click="openOrder(i.activeOrder)">
          <span class="t-label flex items-center gap-1 text-muted-foreground"><Clock class="size-4" aria-hidden="true" /> Orden activa</span>
          <span class="block font-semibold">{{ i.activeOrder.clientName }}</span>
          <span class="t-body-sm text-muted-foreground">{{ i.activeOrder.folio }} · {{ serviceTypeLabel(i.activeOrder.serviceType) }}</span>
        </button>
        <p v-else class="t-body-sm text-muted-foreground">Sin orden activa.</p>

        <details v-if="i.history.length" class="group">
          <summary class="t-label cursor-pointer select-none text-primary">Historial ({{ i.history.length }})</summary>
          <ul class="mt-2 divide-y">
            <li v-for="h in i.history" :key="h.id">
              <button type="button" class="flex w-full flex-col gap-0.5 py-2 text-left" @click="openOrder(h)">
                <span class="font-semibold">{{ h.clientName }}</span>
                <span class="t-body-sm text-muted-foreground">{{ h.folio }} · {{ formatDateTime(h.finishedAt) }} · {{ formatDuration(h.durationMs) }}</span>
              </button>
            </li>
          </ul>
        </details>
      </Card>
    </li>
  </ul>

  <OrderDetailModal v-model:open="detailOpen" :order-id="detailId" readonly />
</template>
