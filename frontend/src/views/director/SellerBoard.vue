<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ArrowLeft, Eye } from '@lucide/vue';
import ordersApi, { type Order } from '@/api/orders';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import OrderCard from '@/components/orders/OrderCard.vue';
import OrderDetailModal from '@/components/orders/OrderDetailModal.vue';
import { useAsync } from '@/composables/useAsync';
import { PIPELINE_ORDER, STAGES } from '@/utils/stages';

/** Tablero de un vendedor en SOLO LECTURA (Dirección): mismas columnas que su "Mi tablero", sin mover ni editar. */
const route = useRoute();
const sellerId = computed(() => String(route.params.id));
const { data, loading, error, isEmpty, reload } = useAsync(() => ordersApi.board({ sellerId: sellerId.value }).then((r) => r.data.items));

const columns = computed(() => PIPELINE_ORDER.map((status) => ({ status, label: STAGES[status].label, orders: (data.value ?? []).filter((o) => o.status === status) })));
const sellerName = computed(() => data.value?.find((o) => o.seller)?.seller?.fullName ?? 'Vendedor');

const detailId = ref<string | null>(null);
const detailOpen = ref(false);
const open = (o: Order) => {
  detailId.value = o.id;
  detailOpen.value = true;
};
</script>

<template>
  <Button as-child variant="ghost" class="mb-2 -ml-3"><RouterLink to="/director/sellers"><ArrowLeft aria-hidden="true" /> Todos los vendedores</RouterLink></Button>
  <PageHeader :title="`Tablero de ${sellerName}`">
    <template #action><span class="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-muted-foreground"><Eye class="size-4" aria-hidden="true" /> Solo lectura</span></template>
  </PageHeader>

  <div v-if="loading" class="flex gap-4 overflow-hidden" aria-hidden="true"><Skeleton v-for="n in 4" :key="n" class="h-64 w-72 shrink-0 rounded-xl" /></div>
  <ErrorState v-else-if="error" :message="error" @retry="reload" />
  <EmptyState v-else-if="isEmpty" title="Este tablero está vacío" description="Todavía no tiene órdenes." />

  <div v-else class="scrollbar-hide flex snap-x gap-4 overflow-x-auto pb-4">
    <section v-for="col in columns" :key="col.status" :aria-label="col.label" class="flex max-h-[calc(100dvh-16rem)] w-[85vw] shrink-0 snap-start flex-col rounded-xl bg-muted/60 sm:w-72">
      <header :class="['sticky top-0 z-10 flex items-center justify-between gap-2 rounded-t-xl px-3 py-2', col.status === 'REJECTED' ? 'bg-rechazada-soft text-rechazada-ink' : 'bg-muted']">
        <h2 class="t-label">{{ col.label }}</h2>
        <span class="font-numero text-sm tabular-nums">{{ col.orders.length }}</span>
      </header>
      <div class="flex flex-col gap-3 overflow-y-auto p-3">
        <OrderCard v-for="o in col.orders" :key="o.id" :order="o" @open="open" />
        <p v-if="!col.orders.length" class="t-body-sm px-1 py-4 text-center text-muted-foreground">Sin órdenes</p>
      </div>
    </section>
  </div>

  <OrderDetailModal v-model:open="detailOpen" :order-id="detailId" readonly />
</template>
