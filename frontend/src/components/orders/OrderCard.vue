<script setup lang="ts">
import { computed, ref } from 'vue';
import { AlertTriangle, ClipboardList, FileText, MapPin, MessageSquarePlus } from '@lucide/vue';
import ordersApi, { type Order } from '@/api/orders';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import CardAssignment from './CardAssignment.vue';
import ContactDialog from '@/components/followup/ContactDialog.vue';
import SurveyForm from '@/components/survey/SurveyForm.vue';
import QuoteDialog from './QuoteDialog.vue';
import PhotoLightbox from '@/components/evidence/PhotoLightbox.vue';
import SignedImage from '@/components/evidence/SignedImage.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import { useSessionStore } from '@/stores/session';
import { formatDateTime, formatMXN } from '@/utils/format';
import { channelLabel, serviceTypeLabel } from '@/utils/labels';
import { STAGES, type StageKey } from '@/utils/stages';

/**
 * Tarjeta del Kanban y de la lista. Muestra solo lo que el backend mandó para este rol.
 * `contactable` (Pipeline Personal): "Registré contacto" en los prospectos activos de venta.
 */
const props = defineProps<{ order: Order; showStage?: boolean; draggable?: boolean; moveTargets?: StageKey[]; contactable?: boolean; assignable?: boolean }>();
const emit = defineEmits<{ open: [order: Order]; move: [order: Order, to: StageKey]; changed: [order: Order] }>();
const session = useSessionStore();

const hasAmount = computed(() => props.order.quotedAmount !== undefined && props.order.quotedAmount !== null);
const showBalance = computed(() => (props.order.downPayment ?? 0) > 0 && props.order.balance !== null && props.order.balance !== undefined);

const CLOSED: StageKey[] = ['PAID', 'CANCELLED', 'REJECTED'];
const ACTIVE: StageKey[] = ['NEW_CONTACT', 'WAITING_QUOTE', 'QUOTE_SENT'];
// Notas de seguimiento en CUALQUIER etapa (Sebas, 14 dic): en ventas es "Registré contacto"; después, "Agregar nota"
const canContact = computed(() => props.contactable);
const isSalesStage = computed(() => props.order.serviceType !== 'MAINTENANCE' && ACTIVE.includes(props.order.status));
const channel = computed(() => channelLabel(props.order.prospectChannel));
const contactOpen = ref(false);
// Botón "Levantamiento" en la tarjeta (como en Lovable): prospectos nuevos de venta, tablero personal y Pipeline General
const canSurvey = computed(() => (props.contactable || props.assignable) && session.role !== 'INSTALLER' && props.order.serviceType !== 'MAINTENANCE' && props.order.status === 'NEW_CONTACT');
const surveyOpen = ref(false);
// "Cotizar" en la tarjeta (Pipeline General, Esperando cotización), como en Lovable
const canQuote = computed(() => props.assignable && session.isOperations && props.order.status === 'WAITING_QUOTE');
const quoteOpen = ref(false);
const onSurveySaved = async () => {
  try {
    emit('changed', (await ordersApi.get(props.order.id)).data); // al guardarlo la orden pasa a "Esperando cotización"
  } catch { /* el tablero se actualiza al recargar */ }
};
// Portada estilo Trello (Pipeline General): tocarla abre la foto grande sin abrir el detalle
const coverOpen = ref(false);
const coverKeys = computed(() => (props.order.coverKey ? [props.order.coverKey] : []));

const onDragStart = (e: DragEvent) => {
  e.dataTransfer?.setData('text/plain', props.order.id);
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
};
</script>

<template>
  <article
    :draggable="draggable"
    class="rounded-xl border bg-card p-3 text-card-foreground shadow-sm"
    :class="draggable && 'cursor-grab active:cursor-grabbing'"
    @dragstart="onDragStart"
  >
    <div v-if="order.coverKey" class="-mx-1 -mt-1 mb-3 aspect-video">
      <SignedImage :file-key="order.coverKey" :alt="`Foto de ${order.folio}`" :opens-tab="false" @open="coverOpen = true" />
    </div>
    <PhotoLightbox v-if="order.coverKey" v-model:open="coverOpen" :keys="coverKeys" :label="`Foto de ${order.folio}`" />
    <button type="button" class="block w-full text-left" :aria-label="`Abrir ${order.folio}: ${order.client.businessName}`" @click="emit('open', order)">
      <div class="flex items-start justify-between gap-2">
        <p class="t-label text-muted-foreground">{{ order.folio }}</p>
        <StatusBadge v-if="showStage" :stage="order.status" />
      </div>
      <h3 class="t-h3 mt-1 truncate">{{ order.client.businessName }}</h3>
      <p v-if="order.client.address" class="t-body-sm mt-1 flex items-center gap-1 text-muted-foreground" :title="order.client.address">
        <MapPin class="size-4 shrink-0" aria-hidden="true" /><span class="truncate">{{ order.client.address }}</span>
      </p>
      <p class="t-body-sm mt-2 line-clamp-2">{{ order.requiredService }}</p>

      <div class="mt-2 flex flex-wrap gap-1.5">
        <Badge variant="outline" :class="order.serviceType === 'MAINTENANCE' ? 'border-service-maintenance text-service-maintenance' : 'border-primary text-primary'">{{ serviceTypeLabel(order.serviceType) }}</Badge>
        <Badge v-if="order.isMerik" class="bg-merik text-primary-foreground">MERIK</Badge>
        <Badge v-if="order.isWarranty" variant="secondary">Garantía</Badge>
        <Badge v-if="channel" variant="outline" class="border-arena bg-arena/20 text-arena-ink">{{ channel }}</Badge>
        <Badge v-if="order.stalledDays" variant="destructive">Detenida {{ order.stalledDays }} d</Badge>
        <Badge v-if="order.followUpDays" variant="destructive"><AlertTriangle aria-hidden="true" /> Requiere seguimiento · hace {{ order.followUpDays }} días</Badge>
        <Badge v-if="order.needsPaymentConfirmation" variant="outline" class="border-arena bg-arena/20 text-arena-ink"><AlertTriangle aria-hidden="true" /> Confirmar pago</Badge>
      </div>

      <p v-if="hasAmount" class="font-numero mt-2 text-xl font-semibold tabular-nums">{{ formatMXN(order.quotedAmount) }}</p>
      <p v-if="showBalance" class="t-label mt-1 text-primary">Saldo pendiente: {{ formatMXN(order.balance) }}</p>
      <p v-if="order.seller && session.isOperations" class="t-body-sm mt-1 text-muted-foreground">Vendedor: {{ order.seller.fullName }}</p>
      <p v-if="order.installer && session.isOperations" class="t-body-sm text-muted-foreground">Técnico: {{ order.installer.fullName }}</p>
      <p v-if="order.scheduledAt && session.isOperations" class="t-body-sm text-muted-foreground">Programada: {{ formatDateTime(order.scheduledAt) }}</p>
    </button>

    <Button v-if="canSurvey" size="sm" class="mt-3 w-full" :aria-label="`Capturar levantamiento de ${order.client.businessName}`" @click="surveyOpen = true">
      <ClipboardList aria-hidden="true" /> Levantamiento
    </Button>
    <SurveyForm v-if="canSurvey && surveyOpen" v-model:open="surveyOpen" :order-id="order.id" :folio="order.folio" can-change-type @saved="onSurveySaved" />

    <Button v-if="canQuote" size="sm" class="mt-3 w-full" :aria-label="`Cotizar ${order.folio}`" @click="quoteOpen = true">
      <FileText aria-hidden="true" /> Cotizar
    </Button>
    <QuoteDialog v-if="canQuote && quoteOpen" v-model:open="quoteOpen" :order="order" @saved="emit('changed', $event)" />

    <Button v-if="canContact" variant="outline" size="sm" class="mt-3 w-full" :aria-label="`${isSalesStage ? 'Registré contacto con' : 'Agregar nota a'} ${order.client.businessName}`" @click="contactOpen = true">
      <MessageSquarePlus aria-hidden="true" /> {{ isSalesStage ? 'Registré contacto' : 'Agregar nota' }}
    </Button>
    <ContactDialog v-if="canContact" v-model:open="contactOpen" :order-id="order.id" :folio="order.folio" :as-note="!isSalesStage" @saved="emit('changed', $event)" />

    <!-- Pipeline General: instalador, fecha e indicaciones editables en la tarjeta (como en Lovable) -->
    <CardAssignment v-if="assignable && session.isOperations && !CLOSED.includes(order.status)" :order="order" @changed="emit('changed', $event)" />

    <!-- Alternativa al arrastre: sirve con teclado y con un pulgar -->
    <div v-if="moveTargets?.length" class="mt-3">
      <label class="sr-only" :for="`move-${order.id}`">Mover {{ order.folio }} a</label>
      <NativeSelect :id="`move-${order.id}`" class="h-9 text-sm" :model-value="''" @update:model-value="(v?: string) => v && emit('move', order, v as StageKey)">
        <option value="">Mover a…</option>
        <option v-for="s in moveTargets" :key="s" :value="s">{{ STAGES[s].label }}</option>
      </NativeSelect>
    </div>
  </article>
</template>
