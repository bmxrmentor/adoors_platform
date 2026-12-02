<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import OrderDetailActions from '@/components/orders/OrderDetailActions.vue';
import OrderDetailBody from '@/components/orders/OrderDetailBody.vue';
import { useOrderDetail } from '@/composables/useOrderDetail';
import { HOME } from '@/router/nav';
import { useSessionStore } from '@/stores/session';

/**
 * Detalle de una orden como página completa (ruta `/orders/:id`). Es lo que se abre en celular en lugar del
 * modal: misma lógica y mismo contenido (`useOrderDetail` + `OrderDetailBody`), con botón de volver y la barra
 * de acciones pegada al fondo. `?readonly=1` lo deja de solo lectura (vistas de Dirección).
 */
const route = useRoute();
const router = useRouter();
const session = useSessionStore();

const orderId = computed(() => String(route.params.id));
const detail = useOrderDetail({
  orderId,
  readonly: computed(() => route.query.readonly === '1'),
  active: computed(() => true),
});

/** Vuelve a donde estabas; si se entró directo por el enlace, al inicio del rol. */
const back = () => {
  if (window.history.state?.back) router.back();
  else router.replace(HOME[session.role!]);
};
const title = computed(() => (detail.order ? `${detail.order.folio} · ${detail.order.client.businessName}` : 'Orden'));
</script>

<template>
  <div class="flex flex-col gap-4">
    <header class="flex items-start gap-2">
      <Button variant="ghost" size="icon" class="-ml-2 shrink-0" aria-label="Volver" @click="back"><ArrowLeft aria-hidden="true" /></Button>
      <div class="min-w-0">
        <h1 class="t-h2 break-words">{{ title }}</h1>
        <p class="text-muted-foreground">Detalle de la orden</p>
      </div>
    </header>

    <OrderDetailBody :detail="detail" />

    <!-- Acciones: pegadas al fondo mientras se hace scroll (sticky, no fixed) -->
    <div v-if="detail.canEdit" class="sticky bottom-0 -mx-4 flex gap-2 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6 [&>*]:flex-1">
      <OrderDetailActions :detail="detail" @close="back" />
    </div>
  </div>
</template>
