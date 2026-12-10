<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useDebounceFn, useScroll } from '@vueuse/core';
import { ChevronLeft, ChevronRight, LayoutList, Plus, Search } from '@lucide/vue';
import ordersApi, { type Order } from '@/api/orders';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState.vue';
import ErrorState from '@/components/ui/ErrorState.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import NewProspectModal from '@/components/orders/NewProspectModal.vue';
import OrderCard from '@/components/orders/OrderCard.vue';
import OrderDetailModal from '@/components/orders/OrderDetailModal.vue';
import RejectionDialog from '@/components/orders/RejectionDialog.vue';
import { useAsync } from '@/composables/useAsync';
import { useNotify } from '@/composables/useNotify';
import { useSessionStore } from '@/stores/session';
import { matchesSearch } from '@/utils/search';
import { PIPELINE_ORDER, STAGES, moveTargetsFor, type StageKey } from '@/utils/stages';
import type { RejectionReason } from '@/utils/labels';

/**
 * Pipeline general (Administración: todas las órdenes) y Mi tablero (`scope: 'mine'`: solo las propias,
 * para Vendedor y para quien además de operar vende). Kanban con arrastre Y menú "Mover a…" (teclado),
 * o lista con búsqueda. Todo lo que se ve y se permite lo decide el backend; aquí solo se muestra.
 */
const route = useRoute();
const session = useSessionStore();
const notify = useNotify();

const personal = computed(() => route.meta.scope === 'mine' || session.role === 'SELLER');
const title = computed(() => (personal.value ? (session.role === 'SELLER' ? 'Pipeline personal' : 'Mi tablero comercial') : 'Pipeline general'));

const { data, loading, error, isEmpty, reload } = useAsync(() =>
  ordersApi.board(personal.value && session.user ? { sellerId: session.user.id } : {}).then((r) => r.data.items),
);

// ───────────── vista, búsqueda y filtro ─────────────
const view = ref<'kanban' | 'list'>('kanban');
const query = ref('');
const applied = ref('');
const apply = useDebounceFn((v: string) => (applied.value = v), 250);
const onSearch = (v: string | number) => {
  query.value = String(v);
  apply(String(v));
};
const statusFilter = ref<StageKey | ''>('');

const filtered = computed(() =>
  (data.value ?? []).filter(
    (o) =>
      matchesSearch(applied.value, [o.folio, o.client.businessName, o.client.phone, o.client.address, o.requiredService]) &&
      (view.value === 'kanban' || !statusFilter.value || o.status === statusFilter.value),
  ),
);

const columns = computed(() =>
  PIPELINE_ORDER.map((status) => ({ status, label: STAGES[status].label, orders: filtered.value.filter((o) => o.status === status) })),
);
const listOrders = computed(() => [...filtered.value].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
const noResults = computed(() => !isEmpty.value && !!applied.value && filtered.value.length === 0);

// ───────────── mover de etapa ─────────────
const moveNonce = ref(0);
const rejecting = ref<Order | null>(null);
const rejectOpen = computed({ get: () => !!rejecting.value, set: (v) => !v && (rejecting.value = null) });
const busy = ref(false);

const drop = (id: string) => {
  data.value = (data.value ?? []).filter((o) => o.id !== id);
};
const replace = (order: Order) => {
  data.value = (data.value ?? []).map((o) => (o.id === order.id ? order : o));
};

const doMove = async (order: Order, to: StageKey, extra: { rejectionReason?: RejectionReason; rejectionNote?: string } = {}) => {
  busy.value = true;
  try {
    replace((await ordersApi.stage(order.id, { status: to, ...extra })).data);
    rejecting.value = null;
    notify.success(`${order.folio} → ${STAGES[to].label}`);
  } catch (e) {
    // 403 (matriz por rol) y 409 (candado de Pagada) traen el mensaje exacto del servidor
    notify.error(errorMessage(e));
  } finally {
    busy.value = false;
    moveNonce.value++;
  }
};

const requestMove = (order: Order, to: StageKey) => {
  if (to === order.status) return;
  if (to === 'REJECTED') rejecting.value = order;
  else doMove(order, to);
};

// Arrastre (escritorio): se suelta en una columna
const dragOver = ref<StageKey | null>(null);
const onDrop = (e: DragEvent, to: StageKey) => {
  dragOver.value = null;
  const id = e.dataTransfer?.getData('text/plain');
  const order = (data.value ?? []).find((o) => o.id === id);
  if (order && moveTargetsFor(session.role, order.status).includes(to)) requestMove(order, to);
  else if (order && order.status !== to) notify.error('No puedes mover la orden a esa etapa');
};

// ───────────── detalle y alta ─────────────
const detailId = ref<string | null>(null);
const detailOpen = ref(false);
const open = (o: Order) => {
  detailId.value = o.id;
  detailOpen.value = true;
};
const newOpen = ref(false);

// ───────────── flechas del tablero ─────────────
const scroller = ref<HTMLElement | null>(null);
const { arrivedState } = useScroll(scroller, { behavior: 'smooth' });
const scrollBy = (dir: 1 | -1) => scroller.value?.scrollBy({ left: dir * Math.max(280, scroller.value.clientWidth * 0.8), behavior: 'smooth' });
</script>

<template>
  <PageHeader :title="title" :description="personal ? 'Tus prospectos y ventas.' : 'Todas las órdenes, de nuevo contacto a pagada.'">
    <template #action>
      <Button @click="newOpen = true"><Plus aria-hidden="true" /> Nuevo prospecto</Button>
    </template>
  </PageHeader>

  <div class="mb-4 flex flex-wrap items-center gap-3">
    <div class="relative min-w-0 flex-1 sm:max-w-sm">
      <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input :model-value="query" type="search" class="pl-9" placeholder="Nombre, folio, teléfono o dirección" aria-label="Buscar órdenes" @update:model-value="onSearch" />
    </div>
    <div class="flex gap-1" role="group" aria-label="Vista">
      <Button :variant="view === 'kanban' ? 'default' : 'outline'" size="sm" :aria-pressed="view === 'kanban'" @click="view = 'kanban'">Tablero</Button>
      <Button :variant="view === 'list' ? 'default' : 'outline'" size="sm" :aria-pressed="view === 'list'" @click="view = 'list'"><LayoutList aria-hidden="true" /> Lista</Button>
    </div>
    <div v-if="view === 'list'" class="w-52">
      <label class="sr-only" for="status-filter">Etapa</label>
      <NativeSelect id="status-filter" v-model="statusFilter as string" class="h-9 text-sm">
        <option value="">Todas las etapas</option>
        <option v-for="s in [...PIPELINE_ORDER, 'CANCELLED']" :key="s" :value="s">{{ STAGES[s as StageKey].label }}</option>
      </NativeSelect>
    </div>
    <div v-if="view === 'kanban' && !loading && !error && !isEmpty" class="ml-auto hidden gap-1 sm:flex">
      <Button variant="outline" size="icon" aria-label="Columnas anteriores" :disabled="arrivedState.left" @click="scrollBy(-1)"><ChevronLeft aria-hidden="true" /></Button>
      <Button variant="outline" size="icon" aria-label="Columnas siguientes" :disabled="arrivedState.right" @click="scrollBy(1)"><ChevronRight aria-hidden="true" /></Button>
    </div>
  </div>

  <!-- loading: columnas de skeleton con la forma del tablero -->
  <div v-if="loading" class="flex gap-4 overflow-hidden" aria-hidden="true">
    <div v-for="n in 4" :key="n" class="w-72 shrink-0 space-y-3">
      <Skeleton class="h-8 w-full" /><Skeleton class="h-32 w-full rounded-xl" /><Skeleton class="h-32 w-full rounded-xl" />
    </div>
  </div>

  <ErrorState v-else-if="error" :message="error" @retry="reload" />

  <EmptyState v-else-if="isEmpty" :title="personal ? 'Tu tablero está vacío' : 'Aún no hay prospectos'" description="Registra el primer prospecto para empezar a moverlo por el pipeline.">
    <template #action><Button @click="newOpen = true">Nuevo prospecto</Button></template>
  </EmptyState>

  <EmptyState v-else-if="noResults" title="Sin resultados" description="Ninguna orden coincide con tu búsqueda." />

  <!-- Kanban: títulos fijos, arrastre y menú "Mover a…". `relative` contiene las etiquetas sr-only (absolutas):
       sin él se salían del tablero y ensanchaban toda la página (Jess, 10 dic: la página se recorría de lado). -->
  <div v-else-if="view === 'kanban'" ref="scroller" class="scrollbar-hide relative flex snap-x gap-4 overflow-x-auto pb-4">
    <section
      v-for="col in columns"
      :key="col.status"
      :aria-label="col.label"
      :class="['flex max-h-[calc(100dvh-16rem)] w-[85vw] shrink-0 snap-start flex-col rounded-xl bg-muted/60 sm:w-72', dragOver === col.status && 'ring-2 ring-ring']"
      @dragover.prevent="dragOver = col.status"
      @dragleave="dragOver = null"
      @drop.prevent="onDrop($event, col.status)"
    >
      <header :class="['sticky top-0 z-10 flex items-center justify-between gap-2 rounded-t-xl px-3 py-2', col.status === 'REJECTED' ? 'bg-rechazada-soft text-rechazada-ink' : 'bg-muted']">
        <h2 class="t-label">{{ col.label }}</h2>
        <span class="font-numero text-sm tabular-nums">{{ col.orders.length }}</span>
      </header>
      <div class="flex flex-col gap-3 overflow-y-auto p-3">
        <OrderCard
          v-for="o in col.orders"
          :key="`${o.id}-${moveNonce}`"
          :order="o"
          :draggable="moveTargetsFor(session.role, o.status).length > 0"
          :move-targets="moveTargetsFor(session.role, o.status)"
          :contactable="personal"
          :assignable="!personal"
          @open="open"
          @move="requestMove"
          @changed="replace"
        />
        <p v-if="!col.orders.length" class="t-body-sm px-1 py-4 text-center text-muted-foreground">Sin órdenes</p>
      </div>
    </section>
  </div>

  <!-- Lista -->
  <ul v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
    <li v-for="o in listOrders" :key="`${o.id}-${moveNonce}`">
      <OrderCard :order="o" show-stage :move-targets="moveTargetsFor(session.role, o.status)" :contactable="personal" @open="open" @move="requestMove" @changed="replace" />
    </li>
  </ul>

  <OrderDetailModal v-model:open="detailOpen" :order-id="detailId" @changed="replace" @deleted="drop" />
  <NewProspectModal v-model:open="newOpen" :personal="personal" @created="reload" />
  <RejectionDialog v-if="rejecting" v-model:open="rejectOpen" :folio="rejecting.folio" :busy="busy" @confirm="(r, n) => doMove(rejecting!, 'REJECTED', { rejectionReason: r, rejectionNote: n })" />
</template>
