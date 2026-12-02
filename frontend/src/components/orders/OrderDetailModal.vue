<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { FileText, MessageCircle, Phone } from '@lucide/vue';
import ordersApi, { type HistoryEntry, type Order } from '@/api/orders';
import usersApi, { type StaffUser } from '@/api/users';
import { errorMessage } from '@/api/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import ErrorState from '@/components/ui/ErrorState.vue';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import RejectionDialog from './RejectionDialog.vue';
import OrderPayments from '@/components/payments/OrderPayments.vue';
import CostStructure from '@/components/finance/CostStructure.vue';
import OrderSurvey from '@/components/survey/OrderSurvey.vue';
import OrderEvidence from '@/components/evidence/OrderEvidence.vue';
import { useAsync } from '@/composables/useAsync';
import { openFile } from '@/composables/useFiles';
import { useNotify } from '@/composables/useNotify';
import { useSessionStore } from '@/stores/session';
import { ROLE_LABEL } from '@/router/nav';
import { formatDateTime, formatMXN } from '@/utils/format';
import { ORIGINS, SERVICE_TYPES, originLabel, rejectionLabel, serviceTypeLabel, type RejectionReason } from '@/utils/labels';
import { buildPatch, formFromOrder, type OrderForm } from '@/utils/orderPatch';
import { callLink, phoneMx, whatsappLink } from '@/utils/phone';
import { STAGES, moveTargetsFor, type StageKey } from '@/utils/stages';

/** Detalle de una orden: lo que ve cada rol, edición por rol, cambio de etapa e historial (Administración). */
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ orderId: string | null; readonly?: boolean }>();
const emit = defineEmits<{ changed: [order: Order] }>();

const session = useSessionStore();
const notify = useNotify();
const isOps = computed(() => session.isOperations);

const { data, loading, error, reload } = useAsync(() => ordersApi.get(props.orderId!).then((r) => r.data), { immediate: false });
const order = computed(() => data.value);

watch([open, () => props.orderId], ([o, id]) => {
  if (!o || !id) return;
  editing.value = false;
  history.value = null;
  reload();
});

// ───────────── edición ─────────────
const editing = ref(false);
const saving = ref(false);
const formError = ref<string | null>(null);
const form = reactive<OrderForm>(formFromOrder({ requiredService: '', serviceType: 'EQUIPMENT_SALE', isWarranty: false } as Order));
const staff = ref<StaffUser[]>([]);

const startEdit = async () => {
  if (!order.value) return;
  Object.assign(form, formFromOrder(order.value));
  formError.value = null;
  editing.value = true;
  if (isOps.value && !staff.value.length) {
    try {
      staff.value = (await usersApi.list({ status: 'ACTIVE', limit: 100 })).data.items;
    } catch { /* sin la lista solo se pierde reasignar */ }
  }
};
const sellers = computed(() => staff.value.filter((u) => u.role !== 'INSTALLER'));
const installers = computed(() => staff.value.filter((u) => u.role === 'INSTALLER'));

const save = async () => {
  if (!order.value) return;
  const patch = buildPatch(order.value, form, isOps.value);
  if (!Object.keys(patch).length) return (editing.value = false);
  saving.value = true;
  formError.value = null;
  try {
    data.value = (await ordersApi.update(order.value.id, patch)).data;
    editing.value = false;
    history.value = null;
    notify.success('Cambios guardados');
    emit('changed', data.value);
  } catch (e) {
    formError.value = errorMessage(e);
  } finally {
    saving.value = false;
  }
};

// ───────────── etapa ─────────────
const targets = computed(() => (order.value && !props.readonly ? moveTargetsFor(session.role, order.value.status) : []));
/** Cotización PDF de la orden (migrada de la plataforma anterior): URL firmada de 5 minutos. */
const viewQuote = async () => {
  if (!order.value?.quotePdfKey) return;
  try {
    await openFile(order.value.quotePdfKey);
  } catch (e) {
    notify.error(errorMessage(e, 'No se pudo abrir la cotización'));
  }
};

const rejecting = ref(false);
const moving = ref(false);
const moveKey = ref(0);

const applyStage = async (to: StageKey, extra: { rejectionReason?: RejectionReason; rejectionNote?: string } = {}) => {
  if (!order.value) return;
  moving.value = true;
  try {
    data.value = (await ordersApi.stage(order.value.id, { status: to, ...extra })).data;
    rejecting.value = false;
    history.value = null;
    notify.success(`Movida a ${STAGES[to].label}`);
    emit('changed', data.value);
  } catch (e) {
    notify.error(errorMessage(e));
  } finally {
    moving.value = false;
    moveKey.value++;
  }
};
const onMove = (to?: string) => {
  if (!to) return;
  if (to === 'REJECTED') rejecting.value = true;
  else applyStage(to as StageKey);
};

// ───────────── historial (solo Administración) ─────────────
const history = ref<HistoryEntry[] | null>(null);
const loadingHistory = ref(false);
const showHistory = async () => {
  if (!order.value) return;
  loadingHistory.value = true;
  try {
    history.value = (await ordersApi.history(order.value.id)).data;
  } catch (e) {
    notify.error(errorMessage(e));
  } finally {
    loadingHistory.value = false;
  }
};
const describe = (h: HistoryEntry): string => {
  const d = (h.detail ?? {}) as { from?: StageKey; to?: StageKey; changes?: Record<string, unknown>; editedByAdmin?: boolean };
  if (h.action === 'ORDER_CREATED') return 'Creó la orden';
  if (h.action === 'ORDER_STAGE_CHANGED' && d.from && d.to) return `Movió de “${STAGES[d.from]?.label ?? d.from}” a “${STAGES[d.to]?.label ?? d.to}”`;
  if (h.action === 'ORDER_UPDATED') return `Editó: ${Object.keys(d.changes ?? {}).join(', ') || 'datos'}`;
  if (h.action === 'COSTS_RECORDED') return 'Capturó los costos';
  if (h.action === 'COSTS_UPDATED') return 'Editó los costos';
  if (h.action === 'SURVEY_CREATED') return 'Capturó el levantamiento';
  if (h.action === 'SURVEY_UPDATED') return d.editedByAdmin ? 'Administración editó el levantamiento' : 'Editó el levantamiento';
  if (h.action === 'EVIDENCE_UPLOADED') return 'Subió la evidencia de instalación';
  if (h.action === 'PAYMENT_REPORTED') return 'Reportó un abono';
  if (h.action === 'PAYMENT_CONFIRMED') return 'Confirmó un abono';
  if (h.action === 'PAYMENT_REJECTED') return 'Rechazó un abono';
  return h.action;
};

const phone = computed(() => phoneMx(order.value?.client.phone));
const mapsLink = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
</script>

<template>
  <ResponsiveModal v-model:open="open" :title="order ? `${order.folio} · ${order.client.businessName}` : 'Orden'" description="Detalle de la orden" wide>
    <!-- loading -->
    <div v-if="loading || (!order && !error)" class="flex flex-col gap-3" aria-hidden="true">
      <Skeleton class="h-8 w-2/3" /><Skeleton class="h-24 w-full" /><Skeleton class="h-24 w-full" />
    </div>
    <!-- error: 404 si la orden no existe o no es suya -->
    <ErrorState v-else-if="error" :message="error" @retry="reload" />

    <div v-else-if="order" class="flex flex-col gap-5">
      <div class="flex flex-wrap items-center gap-2">
        <StatusBadge :stage="order.status" />
        <Badge variant="outline">{{ serviceTypeLabel(order.serviceType) }}</Badge>
        <Badge v-if="order.isMerik" class="bg-merik text-primary-foreground">MERIK</Badge>
        <Badge v-if="order.isWarranty" variant="secondary">Garantía</Badge>
        <Badge v-if="order.stalledDays" variant="destructive">Detenida {{ order.stalledDays }} d</Badge>
      </div>

      <!-- ─────────── formulario de edición ─────────── -->
      <form v-if="editing" id="order-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
        <p v-if="formError" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ formError }}</p>
        <Field v-slot="{ id }" label="Servicio requerido" required><Textarea :id="id" v-model="form.requiredService" rows="2" /></Field>
        <Field v-slot="{ id }" label="Tipo de servicio">
          <NativeSelect :id="id" v-model="form.serviceType"><option v-for="t in SERVICE_TYPES" :key="t.value" :value="t.value">{{ t.label }}</option></NativeSelect>
        </Field>
        <Field v-slot="{ id }" label="Notas"><Textarea :id="id" v-model="form.notes" rows="2" /></Field>
        <label class="flex items-center gap-2 text-sm"><Switch v-model="form.isMerik" aria-label="Trabajo MERIK CUU" /> Trabajo MERIK CUU</label>

        <template v-if="isOps">
          <div class="grid gap-4 sm:grid-cols-2">
            <Field v-slot="{ id }" label="Vendedor">
              <NativeSelect :id="id" v-model="form.sellerId">
                <option value="">Sin asignar</option>
                <option v-for="s in sellers" :key="s.id" :value="s.id">{{ s.fullName }} · {{ ROLE_LABEL[s.role] }}</option>
              </NativeSelect>
            </Field>
            <Field v-slot="{ id }" label="Instalador">
              <NativeSelect :id="id" v-model="form.installerId">
                <option value="">Sin asignar</option>
                <option v-for="s in installers" :key="s.id" :value="s.id">{{ s.fullName }}</option>
              </NativeSelect>
            </Field>
            <Field v-slot="{ id }" label="Monto cotizado (MXN)"><Input :id="id" v-model="form.quotedAmount" type="number" inputmode="decimal" step="0.01" min="0" /></Field>
            <Field v-slot="{ id }" label="Anticipo (MXN)"><Input :id="id" v-model="form.downPayment" type="number" inputmode="decimal" step="0.01" min="0" /></Field>
            <Field v-slot="{ id }" label="Comisión pactada (MXN)"><Input :id="id" v-model="form.sellerCommission" type="number" inputmode="decimal" step="0.01" min="0" /></Field>
            <Field v-slot="{ id }" label="Origen del prospecto">
              <NativeSelect :id="id" v-model="form.prospectOrigin"><option v-for="o in ORIGINS" :key="o.value" :value="o.value">{{ o.label }}</option></NativeSelect>
            </Field>
            <Field v-slot="{ id }" label="Cotización enviada el"><Input :id="id" v-model="form.quoteSentAt" type="datetime-local" /></Field>
            <Field v-slot="{ id }" label="Instalación programada"><Input :id="id" v-model="form.scheduledAt" type="datetime-local" /></Field>
          </div>
          <Field v-slot="{ id }" label="Notas de asignación"><Textarea :id="id" v-model="form.assignmentNotes" rows="2" /></Field>
          <Field v-slot="{ id }" label="Indicaciones para el instalador"><Textarea :id="id" v-model="form.installerNotes" rows="2" /></Field>
          <div class="flex flex-wrap gap-6">
            <label class="flex items-center gap-2 text-sm"><Switch v-model="form.isWarranty" aria-label="Garantía" /> Garantía (sin cobro)</label>
            <label class="flex items-center gap-2 text-sm"><Switch v-model="form.commissionPaid" aria-label="Comisión pagada" /> Comisión pagada</label>
          </div>
        </template>
      </form>

      <!-- ─────────── detalle (solo lectura) ─────────── -->
      <template v-else>
        <section aria-labelledby="sec-client">
          <h3 id="sec-client" class="t-label mb-2 uppercase tracking-wide text-muted-foreground">Cliente</h3>
          <dl class="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
            <dt class="text-muted-foreground">Nombre</dt><dd class="font-medium">{{ order.client.businessName }}</dd>
            <dt class="text-muted-foreground">Teléfono</dt>
            <dd class="flex flex-wrap items-center gap-2">
              {{ order.client.phone || '—' }}
              <template v-if="phone">
                <Button as-child size="sm" variant="outline"><a :href="callLink(phone)"><Phone aria-hidden="true" /> Llamar</a></Button>
                <Button as-child size="sm" class="bg-whatsapp text-foreground hover:bg-whatsapp/90"><a :href="whatsappLink(phone)" target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" /> WhatsApp</a></Button>
              </template>
            </dd>
            <template v-if="order.client.email"><dt class="text-muted-foreground">Correo</dt><dd class="break-all">{{ order.client.email }}</dd></template>
            <dt class="text-muted-foreground">Ubicación</dt>
            <dd>
              <a v-if="order.client.address" :href="mapsLink(order.client.address)" target="_blank" rel="noopener noreferrer" class="text-primary underline underline-offset-4">{{ order.client.address }}</a>
              <template v-else>—</template>
            </dd>
          </dl>
        </section>

        <section aria-labelledby="sec-service">
          <h3 id="sec-service" class="t-label mb-2 uppercase tracking-wide text-muted-foreground">Servicio</h3>
          <dl class="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
            <dt class="text-muted-foreground">Requerido</dt><dd class="whitespace-pre-line">{{ order.requiredService }}</dd>
            <template v-if="order.notes"><dt class="text-muted-foreground">Notas</dt><dd class="whitespace-pre-line">{{ order.notes }}</dd></template>
            <template v-if="order.installerNotes"><dt class="text-muted-foreground">Indicaciones</dt><dd class="whitespace-pre-line">{{ order.installerNotes }}</dd></template>
            <template v-if="order.assignmentNotes"><dt class="text-muted-foreground">Asignación</dt><dd class="whitespace-pre-line">{{ order.assignmentNotes }}</dd></template>
            <template v-if="order.seller"><dt class="text-muted-foreground">Vendedor</dt><dd>{{ order.seller.fullName }}</dd></template>
            <template v-if="order.installer"><dt class="text-muted-foreground">Instalador</dt><dd>{{ order.installer.fullName }}</dd></template>
            <template v-if="order.prospectOrigin"><dt class="text-muted-foreground">Origen</dt><dd>{{ originLabel(order.prospectOrigin) }}</dd></template>
            <template v-if="order.scheduledAt"><dt class="text-muted-foreground">Programada</dt><dd>{{ formatDateTime(order.scheduledAt) }}</dd></template>
            <template v-if="order.arrivedAt"><dt class="text-muted-foreground">Llegada</dt><dd>{{ formatDateTime(order.arrivedAt) }}</dd></template>
          </dl>
        </section>

        <OrderSurvey :order-id="order.id" :folio="order.folio" :can-edit="!readonly && session.role !== 'INSTALLER'" :can-change-type="!readonly && session.role !== 'INSTALLER'" @changed="reload().then(() => emit('changed', order!))" />
        <OrderEvidence :order-id="order.id" />

        <section v-if="order.status === 'REJECTED'" class="rounded-lg bg-rechazada-soft p-3 text-rechazada-ink" aria-label="Rechazo">
          <p class="font-semibold">Rechazada: {{ rejectionLabel(order.rejectionReason) ?? '—' }}</p>
          <p v-if="order.rejectionNote" class="t-body-sm mt-1">{{ order.rejectionNote }}</p>
        </section>

        <!-- Montos: el instalador no los recibe del servidor, así que ni se pinta el bloque -->
        <section v-if="order.quotedAmount !== undefined" aria-labelledby="sec-money">
          <h3 id="sec-money" class="t-label mb-2 uppercase tracking-wide text-muted-foreground">Montos</h3>
          <dl class="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
            <dt class="text-muted-foreground">Cotizado</dt><dd class="font-numero text-lg font-semibold">{{ order.quotedAmount === null ? 'Sin monto' : formatMXN(order.quotedAmount) }}</dd>
            <dt class="text-muted-foreground">Anticipo</dt><dd class="font-numero text-lg">{{ formatMXN(order.downPayment) }}</dd>
            <template v-if="order.balance !== null && order.balance !== undefined"><dt class="text-muted-foreground">Saldo</dt><dd class="font-numero text-lg text-primary">{{ formatMXN(order.balance) }}</dd></template>
            <template v-if="order.sellerCommission !== null && order.sellerCommission !== undefined">
              <dt class="text-muted-foreground">Comisión</dt><dd>{{ formatMXN(order.sellerCommission) }} · {{ order.commissionPaid ? 'Pagada' : 'Pendiente' }}</dd>
            </template>
            <template v-if="isOps"><dt class="text-muted-foreground">Costos</dt><dd>{{ order.costsRecorded ? 'Capturados' : 'Faltan por capturar' }}</dd></template>
            <template v-if="order.quotePdfKey">
              <dt class="text-muted-foreground">Cotización</dt>
              <dd><Button size="sm" variant="outline" @click="viewQuote"><FileText aria-hidden="true" /> Ver cotización (PDF)</Button></dd>
            </template>
          </dl>
        </section>

        <CostStructure v-if="isOps" :order-id="order.id" @changed="reload().then(() => emit('changed', order!))" />

        <OrderPayments
          v-if="order.quotedAmount !== undefined"
          :order-id="order.id"
          :folio="order.folio"
          :balance="order.balance"
          :can-report="!readonly && !['REJECTED', 'PAID'].includes(order.status)"
          @changed="reload().then(() => emit('changed', order!))"
        />

        <section aria-labelledby="sec-dates">
          <h3 id="sec-dates" class="t-label mb-2 uppercase tracking-wide text-muted-foreground">Fechas</h3>
          <dl class="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
            <dt class="text-muted-foreground">Creada</dt><dd>{{ formatDateTime(order.createdAt) }}</dd>
            <template v-if="order.quoteSentAt"><dt class="text-muted-foreground">Cotización</dt><dd>{{ formatDateTime(order.quoteSentAt) }}</dd></template>
            <template v-if="order.approvedAt"><dt class="text-muted-foreground">Aprobada</dt><dd>{{ formatDateTime(order.approvedAt) }}</dd></template>
            <template v-if="order.completedAt"><dt class="text-muted-foreground">Terminada</dt><dd>{{ formatDateTime(order.completedAt) }}</dd></template>
            <template v-if="order.paidAt"><dt class="text-muted-foreground">Pagada</dt><dd>{{ formatDateTime(order.paidAt) }}</dd></template>
          </dl>
        </section>

        <section v-if="targets.length" aria-labelledby="sec-stage">
          <h3 id="sec-stage" class="t-label mb-2 uppercase tracking-wide text-muted-foreground">Etapa</h3>
          <label class="sr-only" for="order-stage">Mover a</label>
          <NativeSelect :id="`order-stage`" :key="moveKey" :disabled="moving" :model-value="''" @update:model-value="onMove">
            <option value="">Mover a…</option>
            <option v-for="s in targets" :key="s" :value="s">{{ STAGES[s].label }}</option>
          </NativeSelect>
        </section>

        <section v-if="isOps" aria-labelledby="sec-history">
          <h3 id="sec-history" class="t-label mb-2 uppercase tracking-wide text-muted-foreground">Historial</h3>
          <Button v-if="!history" variant="outline" size="sm" @click="showHistory">{{ loadingHistory ? 'Cargando…' : 'Ver historial' }}</Button>
          <ol v-else-if="history.length" class="flex flex-col gap-2">
            <li v-for="h in history" :key="h.id" class="t-body-sm">
              <span class="text-muted-foreground">{{ formatDateTime(h.createdAt) }} · {{ h.userName ?? 'Sistema' }}</span><br />{{ describe(h) }}
            </li>
          </ol>
          <p v-else class="t-body-sm text-muted-foreground">Sin movimientos todavía.</p>
        </section>
      </template>
    </div>

    <template #footer>
      <template v-if="editing">
        <Button variant="outline" @click="editing = false">Cancelar</Button>
        <LoadingButton type="submit" form="order-form" :loading="saving" loading-text="Guardando…">Guardar cambios</LoadingButton>
      </template>
      <template v-else-if="order && session.role !== 'INSTALLER' && !readonly">
        <Button variant="outline" @click="open = false">Cerrar</Button>
        <Button @click="startEdit">Editar</Button>
      </template>
    </template>

    <RejectionDialog v-if="order" v-model:open="rejecting" :folio="order.folio" :busy="moving" @confirm="(r, n) => applyStage('REJECTED', { rejectionReason: r, rejectionNote: n })" />
  </ResponsiveModal>
</template>
