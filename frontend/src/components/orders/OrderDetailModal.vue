<script setup lang="ts">
import { computed, toRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import type { Order } from '@/api/orders';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import { useBreakpoint } from '@/composables/useBreakpoint';
import { useOrderDetail } from '@/composables/useOrderDetail';
import OrderDetailActions from './OrderDetailActions.vue';
import OrderDetailBody from './OrderDetailBody.vue';

/**
 * Detalle de una orden en escritorio y tablet: modal. En celular NO abre modal: navega a la página
 * `/orders/:id` (`OrderDetailView`), que muestra lo mismo con la misma lógica (`useOrderDetail`).
 * Así las pantallas que lo usan solo piden "abrir" y cada tamaño de pantalla decide cómo mostrarlo.
 */
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ orderId: string | null; readonly?: boolean }>();
const emit = defineEmits<{ changed: [order: Order]; deleted: [id: string] }>();

const router = useRouter();
const { isTablet } = useBreakpoint();

// En celular, abrir = ir a la página; el estado `open` se queda cerrado
watch(open, (o) => {
  if (!o || isTablet.value || !props.orderId) return;
  open.value = false;
  router.push({ name: 'order-detail', params: { id: props.orderId }, query: props.readonly ? { readonly: '1' } : {} });
});

const detail = useOrderDetail({
  orderId: toRef(props, 'orderId'),
  readonly: computed(() => !!props.readonly),
  active: computed(() => open.value && isTablet.value),
  onChanged: (o) => emit('changed', o),
});
</script>

<template>
  <ResponsiveModal v-if="isTablet" v-model:open="open" :title="detail.order ? `${detail.order.folio} · ${detail.order.client.businessName}` : 'Orden'" description="Detalle de la orden" wide :guard="detail.editing">
    <OrderDetailBody :detail="detail" />
    <template #footer><OrderDetailActions :detail="detail" @close="open = false" @deleted="(id) => { open = false; emit('deleted', id); }" /></template>
  </ResponsiveModal>
</template>
