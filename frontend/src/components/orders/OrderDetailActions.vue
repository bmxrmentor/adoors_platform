<script setup lang="ts">
import { ref } from 'vue';
import { Trash2 } from '@lucide/vue';
import ordersApi from '@/api/orders';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import type { OrderDetail } from '@/composables/useOrderDetail';
import { useConfirm } from '@/composables/useConfirm';
import { useNotify } from '@/composables/useNotify';

/** Botones del detalle de la orden: eliminar / editar / guardar / cancelar / cerrar. Los usan el modal y la página. */
const props = defineProps<{ detail: OrderDetail }>();
const emit = defineEmits<{ close: []; deleted: [id: string] }>();
const { confirmar } = useConfirm();
const notify = useNotify();

// Eliminar orden (como en Lovable): solo Administración/Dirección, con confirmación
const deleting = ref(false);
const remove = async () => {
  const o = props.detail.order;
  if (!o) return;
  const ok = await confirmar({
    title: `¿Estás seguro de eliminar ${o.folio} · ${o.client.businessName}?`,
    message: 'Se borra la orden con sus contactos, levantamiento, fotos, abonos y costos. No se puede deshacer.',
    confirmText: 'Sí, eliminar',
    danger: true,
  });
  if (!ok) return;
  deleting.value = true;
  try {
    await ordersApi.remove(o.id);
    notify.success(`${o.folio} eliminada`);
    emit('deleted', o.id);
  } catch (e) {
    notify.error(errorMessage(e));
  } finally {
    deleting.value = false;
  }
};
</script>

<template>
  <template v-if="detail.editing">
    <Button variant="outline" @click="detail.cancelEdit">Cancelar</Button>
    <LoadingButton type="submit" form="order-form" :loading="detail.saving" loading-text="Guardando…">Guardar cambios</LoadingButton>
  </template>
  <template v-else-if="detail.canEdit">
    <LoadingButton v-if="detail.canAssign" variant="ghost" class="text-destructive sm:mr-auto" writes :loading="deleting" loading-text="Eliminando…" @click="remove">
      <Trash2 aria-hidden="true" /> Eliminar
    </LoadingButton>
    <Button variant="outline" @click="emit('close')">Cerrar</Button>
    <Button @click="detail.startEdit">Editar</Button>
  </template>
</template>
