<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { Wallet } from '@lucide/vue';
import paymentsApi from '@/api/payments';
import { Button } from '@/components/ui/button';
import PaymentReviewModal from './PaymentReviewModal.vue';

/**
 * Aviso para Administración: "N abonos por confirmar". Se refresca cada 60 s. No estorba: mientras carga,
 * si falla o si no hay pendientes, no se muestra nada.
 */
const REFRESH_MS = 60_000;
const total = ref(0);
const review = ref(false);
let timer: ReturnType<typeof setInterval> | undefined;

const refresh = async () => {
  try {
    total.value = (await paymentsApi.list({ status: 'PENDING' })).data.total;
  } catch {
    /* sin aviso: el banner nunca debe estorbar */
  }
};
onMounted(() => {
  refresh();
  timer = setInterval(refresh, REFRESH_MS);
});
onBeforeUnmount(() => clearInterval(timer));
</script>

<template>
  <div v-if="total > 0" role="status" class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
    <p class="flex items-center gap-2 font-semibold"><Wallet class="size-5 text-primary" aria-hidden="true" /> {{ total === 1 ? '1 abono por confirmar' : `${total} abonos por confirmar` }}</p>
    <Button size="sm" @click="review = true">Revisar</Button>
  </div>
  <PaymentReviewModal v-model:open="review" @reviewed="refresh" />
</template>
