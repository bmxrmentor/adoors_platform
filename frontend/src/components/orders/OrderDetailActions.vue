<script setup lang="ts">
import { Button } from '@/components/ui/button';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import type { OrderDetail } from '@/composables/useOrderDetail';

/** Botones del detalle de la orden: editar / guardar / cancelar / cerrar. Los usan el modal y la página. */
defineProps<{ detail: OrderDetail }>();
const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <template v-if="detail.editing">
    <Button variant="outline" @click="detail.cancelEdit">Cancelar</Button>
    <LoadingButton type="submit" form="order-form" :loading="detail.saving" loading-text="Guardando…">Guardar cambios</LoadingButton>
  </template>
  <template v-else-if="detail.canEdit">
    <Button variant="outline" @click="emit('close')">Cerrar</Button>
    <Button @click="detail.startEdit">Editar</Button>
  </template>
</template>
