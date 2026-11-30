<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router';
import dashboardApi from '@/api/dashboard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import GoalProgress from '@/components/dashboard/GoalProgress.vue';
import MetricCard from '@/components/dashboard/MetricCard.vue';
import { useAsync } from '@/composables/useAsync';
import { useSessionStore } from '@/stores/session';
import { formatMXN } from '@/utils/format';

/**
 * Panel de ventas personal: SOLO mis órdenes. Lo usa el vendedor y también quien opera y además vende
 * (Superadmin, Dirección y Administración). Meta, progreso y comisiones los calcula el servidor.
 */
const session = useSessionStore();
const route = useRoute();
const { data, loading, error, reload } = useAsync(() => dashboardApi.seller().then((r) => r.data));
const boardPath = route.meta.scope === 'mine' && session.role !== 'SELLER' ? '/me/board' : '/seller/board';
const monthName = new Date().toLocaleDateString('es-MX', { month: 'long', year: 'numeric', timeZone: 'America/Mexico_City' });
</script>

<template>
  <PageHeader :title="session.role === 'SELLER' ? 'Dashboard personal' : 'Mi dashboard personal'" :description="`Tus ventas de ${monthName}.`">
    <template #action><Button as-child variant="outline"><RouterLink :to="boardPath">Ir a mi tablero</RouterLink></Button></template>
  </PageHeader>

  <div v-if="loading" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true"><Skeleton v-for="n in 4" :key="n" class="h-28 rounded-xl" /></div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />

  <EmptyState v-else-if="data && !data.orderCount" title="Todavía no tienes órdenes este mes" description="Registra tu primer prospecto en tu tablero para ver tus cifras aquí.">
    <template #action><Button as-child><RouterLink :to="boardPath">Ir a mi tablero</RouterLink></Button></template>
  </EmptyState>

  <div v-else-if="data" class="flex flex-col gap-6">
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Venta acumulada" :value="formatMXN(data.month.sales)" hint="Aprobadas, en proceso, instaladas y pagadas" tone="positive" disabled />
      <MetricCard label="Meta mensual" :value="formatMXN(data.month.goal)" hint="Meta base del mes" disabled />
      <MetricCard label="Progreso de meta" :value="`${data.month.percent} %`" disabled />
      <MetricCard label="Comisiones pendientes" :value="formatMXN(data.month.pendingCommission)" :hint="`${data.month.pendingCommissionCount} por cobrar`" disabled />
    </div>
    <section class="rounded-xl border bg-card p-4" aria-label="Meta">
      <GoalProgress :percent="data.month.percent" :missing="data.month.missing" :goal="data.month.goal" :reached="data.month.reached" />
    </section>
    <div class="grid gap-3 sm:grid-cols-2">
      <MetricCard label="Monto cotizado propio · este mes" :value="formatMXN(data.month.quotedAmount)" disabled />
      <MetricCard label="Órdenes cerradas propias · este mes" :value="data.month.closedCount" disabled />
    </div>
  </div>
</template>
