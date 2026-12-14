<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { MessageSquarePlus } from '@lucide/vue';
import ordersApi, { type Order } from '@/api/orders';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import ErrorState from '@/components/ui/ErrorState.vue';
import { useAsync } from '@/composables/useAsync';
import { useNotify } from '@/composables/useNotify';
import { formatDateTime, formatRelative } from '@/utils/format';
import { mediumLabel, type ProspectChannel } from '@/utils/labels';
import ChannelPicker from './ChannelPicker.vue';
import ContactDialog from './ContactDialog.vue';

/**
 * "Seguimiento comercial" en el detalle de la orden (Reporte Semanal): canal editable, último contacto y los
 * contactos registrados. El vendedor lo ve en sus órdenes y Administración en todas (el servidor lo acota).
 */
const props = defineProps<{ order: Order; canEdit: boolean }>();
// En etapas de venta es "Registré contacto"; después (o en mantenimiento) es una nota de seguimiento
const isSalesStage = computed(() => props.order.serviceType !== 'MAINTENANCE' && ['NEW_CONTACT', 'WAITING_QUOTE', 'QUOTE_SENT'].includes(props.order.status));
const emit = defineEmits<{ changed: [order: Order] }>();
const notify = useNotify();

const { data, loading, error, reload } = useAsync(() => ordersApi.contacts(props.order.id).then((r) => r.data.items));
watch(() => props.order.id, () => reload());

const savingChannel = ref(false);
const setChannel = async (channel: ProspectChannel | null) => {
  if (!channel || channel === props.order.prospectChannel) return;
  savingChannel.value = true;
  try {
    const { data: order } = await ordersApi.update(props.order.id, { prospectChannel: channel });
    notify.success('Canal actualizado');
    emit('changed', order);
  } catch (e) {
    notify.error(errorMessage(e));
  } finally {
    savingChannel.value = false;
  }
};

const contactOpen = ref(false);
const onSaved = (order: Order) => {
  emit('changed', order);
  reload();
};
</script>

<template>
  <section aria-labelledby="sec-followup" class="flex flex-col gap-3">
    <h3 id="sec-followup" class="t-label uppercase tracking-wide text-muted-foreground">Seguimiento comercial</h3>

    <div>
      <p class="t-label mb-2">¿Cómo llegó el cliente?</p>
      <ChannelPicker :model-value="order.prospectChannel ?? null" :disabled="!canEdit || savingChannel" @update:model-value="setChannel" />
      <p v-if="!order.prospectChannel" class="t-body-sm mt-1 text-arena-ink">Sin canal: elige uno para el Reporte Semanal.</p>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="t-body-sm text-muted-foreground">
        Último contacto:
        <time v-if="order.lastContactAt" :datetime="order.lastContactAt" :title="formatDateTime(order.lastContactAt)" class="font-medium text-foreground">{{ formatRelative(order.lastContactAt) }}</time>
        <template v-else>—</template>
      </p>
      <Button v-if="canEdit" variant="outline" size="sm" @click="contactOpen = true"><MessageSquarePlus aria-hidden="true" /> {{ isSalesStage ? 'Registré contacto' : 'Agregar nota' }}</Button>
    </div>

    <div v-if="loading" class="flex flex-col gap-2" aria-hidden="true"><Skeleton class="h-10 w-full" /><Skeleton class="h-10 w-full" /></div>
    <ErrorState v-else-if="error" :message="error" @retry="reload" />
    <p v-else-if="!data?.length" class="t-body-sm text-muted-foreground">Aún no hay contactos registrados.</p>
    <ol v-else class="flex flex-col gap-2">
      <li v-for="c in data" :key="c.id" class="rounded-lg border bg-card px-3 py-2">
        <p class="t-body-sm text-muted-foreground">{{ formatDateTime(c.createdAt) }} · {{ mediumLabel(c.medium) }} · {{ c.userName ?? '—' }}</p>
        <p v-if="c.note" class="mt-1 whitespace-pre-line">{{ c.note }}</p>
      </li>
    </ol>

    <ContactDialog v-model:open="contactOpen" :order-id="order.id" :folio="order.folio" :as-note="!isSalesStage" @saved="onSaved" />
  </section>
</template>
