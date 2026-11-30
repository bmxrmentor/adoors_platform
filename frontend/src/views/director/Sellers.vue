<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { RouterLink } from 'vue-router';
import dashboardApi from '@/api/dashboard';
import { errorMessage } from '@/api/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import GoalProgress from '@/components/dashboard/GoalProgress.vue';
import { useAsync } from '@/composables/useAsync';
import { useNotify } from '@/composables/useNotify';
import { ROLE_LABEL } from '@/router/nav';
import { formatMXN } from '@/utils/format';

/** Panel de Vendedores (Dirección). Quien también vende (Administración, Dirección) aparece al tener órdenes propias. */
const notify = useNotify();
const { data, loading, error, isEmpty, reload } = useAsync(() => dashboardApi.sellers().then((r) => r.data), { isEmpty: (d) => d.items.length === 0 });

const goal = reactive({ value: '', saving: false, editing: false });
const editGoal = () => {
  goal.value = String(data.value?.goal ?? '');
  goal.editing = true;
};
const saveGoal = async () => {
  const n = Number(goal.value);
  if (!Number.isFinite(n) || n < 0) return notify.error('Escribe una meta válida');
  goal.saving = true;
  try {
    await dashboardApi.setGoal(n);
    goal.editing = false;
    notify.success('Meta actualizada');
    await reload();
  } catch (e) {
    notify.error(errorMessage(e));
  } finally {
    goal.saving = false;
  }
};
const monthName = computed(() => new Date().toLocaleDateString('es-MX', { month: 'long', year: 'numeric', timeZone: 'America/Mexico_City' }));
</script>

<template>
  <PageHeader title="Panel de vendedores" :description="`Métricas de ${monthName}. Abre un vendedor para ver su tablero en solo lectura.`" />

  <section v-if="data" class="mb-6 flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4" aria-label="Meta mensual">
    <div>
      <p class="t-label text-muted-foreground">Meta mensual de ventas</p>
      <p class="font-numero text-2xl font-semibold tabular-nums">{{ formatMXN(data.goal) }}</p>
    </div>
    <form v-if="goal.editing" class="ml-auto flex flex-wrap items-end gap-2" novalidate @submit.prevent="saveGoal">
      <Field v-slot="{ id }" label="Nueva meta (MXN)"><Input :id="id" v-model="goal.value" type="number" inputmode="decimal" step="0.01" min="0" class="w-44" /></Field>
      <Button type="button" variant="outline" @click="goal.editing = false">Cancelar</Button>
      <LoadingButton type="submit" :loading="goal.saving" loading-text="Guardando…">Guardar</LoadingButton>
    </form>
    <Button v-else class="ml-auto" variant="outline" @click="editGoal">Cambiar meta</Button>
  </section>

  <div v-if="loading" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true"><Skeleton v-for="n in 3" :key="n" class="h-48 rounded-xl" /></div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />
  <EmptyState v-else-if="isEmpty" title="No hay vendedores activos" description="Invita a un vendedor desde Personal." />

  <ul v-else-if="data" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
    <li v-for="s in data.items" :key="s.id">
      <Card class="gap-3 p-4">
        <div class="flex items-start justify-between gap-2">
          <h2 class="t-h3 truncate">{{ s.fullName }}</h2>
          <Badge variant="secondary" class="shrink-0">{{ s.active ? ROLE_LABEL[s.role] : 'Inactivo' }}</Badge>
        </div>
        <div>
          <p class="t-label text-muted-foreground">Venta del mes (pagadas)</p>
          <p class="font-numero text-2xl font-semibold tabular-nums">{{ formatMXN(s.sales) }}</p>
        </div>
        <GoalProgress :percent="s.percent" :missing="s.missing" :goal="s.goal" :reached="s.reached" />
        <dl class="grid grid-cols-3 gap-2 text-center">
          <div><dd class="font-numero text-xl font-semibold">{{ s.ownProspects }}</dd><dt class="t-body-sm text-muted-foreground">Propios</dt></div>
          <div><dd class="font-numero text-xl font-semibold">{{ s.companyProspects }}</dd><dt class="t-body-sm text-muted-foreground">Empresa</dt></div>
          <div><dd class="font-numero text-xl font-semibold">{{ s.activeOrders }}</dd><dt class="t-body-sm text-muted-foreground">Activas</dt></div>
        </dl>
        <Button as-child variant="outline"><RouterLink :to="`/director/sellers/${s.id}`">Ver tablero</RouterLink></Button>
      </Card>
    </li>
  </ul>
</template>
