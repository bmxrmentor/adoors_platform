import { computed, reactive, ref, watch, type Ref } from 'vue';
import ordersApi, { type HistoryEntry, type Order } from '@/api/orders';
import usersApi, { type StaffUser } from '@/api/users';
import { errorMessage } from '@/api/api';
import { useAsync } from '@/composables/useAsync';
import { openFile } from '@/composables/useFiles';
import { useNotify } from '@/composables/useNotify';
import { useSessionStore } from '@/stores/session';
import { buildPatch, formFromOrder, type OrderForm } from '@/utils/orderPatch';
import { phoneMx } from '@/utils/phone';
import { STAGES, moveTargetsFor, type StageKey } from '@/utils/stages';
import type { RejectionReason } from '@/utils/labels';

export interface OrderDetailOptions {
  /** Orden a mostrar (null mientras no hay una elegida) */
  orderId: Ref<string | null>;
  /** Solo lectura: sin editar, mover de etapa ni reportar abonos */
  readonly: Ref<boolean>;
  /** Se (re)carga cuando pasa a true: el modal lo liga a `open`; la página, a true siempre */
  active: Ref<boolean>;
  /** Algo cambió (guardado, etapa, levantamiento, costos, abonos): quien lo abrió se refresca */
  onChanged?: (order: Order) => void;
}

/** Descripción legible de una entrada del historial. */
export const describeHistory = (h: HistoryEntry): string => {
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
  if (h.action === 'PROSPECT_CONTACTED') return 'Registró un contacto con el cliente';
  return h.action;
};

const createOrderDetail = ({ orderId, readonly, active, onChanged }: OrderDetailOptions) => {
  const session = useSessionStore();
  const notify = useNotify();
  const isOps = computed(() => session.isOperations);

  const { data, loading, error, reload } = useAsync(() => ordersApi.get(orderId.value!).then((r) => r.data), { immediate: false });
  const order = computed(() => data.value);

  // ───────────── edición ─────────────
  const editing = ref(false);
  const saving = ref(false);
  const formError = ref<string | null>(null);
  const form = reactive<OrderForm>(formFromOrder({ requiredService: '', serviceType: 'EQUIPMENT_SALE', isWarranty: false } as Order));
  const staff = ref<StaffUser[]>([]);
  const history = ref<HistoryEntry[] | null>(null);

  watch([active, orderId], ([on, id]) => {
    if (!on || !id) return;
    editing.value = false;
    history.value = null;
    reload();
  }, { immediate: true });

  const startEdit = async () => {
    if (!order.value) return;
    Object.assign(form, formFromOrder(order.value));
    formError.value = null;
    editing.value = true;
    if (isOps.value) await loadStaff();
  };
  const cancelEdit = () => (editing.value = false);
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
      onChanged?.(data.value);
    } catch (e) {
      formError.value = errorMessage(e);
    } finally {
      saving.value = false;
    }
  };

  // ───────────── asignación rápida (Administración, sin entrar a "Editar") ─────────────
  // Como en Lovable: vendedor, instalador, fecha de instalación y notas se ven y cambian directo en el detalle.
  const canAssign = computed(() => isOps.value && !readonly.value && !!order.value);
  const quick = reactive({ sellerId: '', installerId: '', scheduledAt: '', notes: '', installerNotes: '' });
  const quickSaving = ref(false);
  const resetQuick = () => {
    if (!order.value) return;
    const f = formFromOrder(order.value);
    Object.assign(quick, { sellerId: f.sellerId, installerId: f.installerId, scheduledAt: f.scheduledAt, notes: f.notes, installerNotes: f.installerNotes });
  };
  watch(order, resetQuick, { immediate: true });
  const quickPatch = computed(() => (order.value ? buildPatch(order.value, { ...formFromOrder(order.value), ...quick }, true) : {}));
  const quickDirty = computed(() => Object.keys(quickPatch.value).length > 0);
  const loadStaff = async () => {
    if (staff.value.length) return;
    try {
      staff.value = (await usersApi.list({ status: 'ACTIVE', limit: 100 })).data.items;
    } catch { /* sin la lista solo se pierde reasignar */ }
  };
  watch(canAssign, (on) => { if (on) loadStaff(); }, { immediate: true });
  const saveQuick = async () => {
    if (!order.value || !quickDirty.value) return;
    quickSaving.value = true;
    try {
      data.value = (await ordersApi.update(order.value.id, quickPatch.value)).data;
      history.value = null;
      notify.success('Asignación guardada');
      onChanged?.(data.value);
    } catch (e) {
      notify.error(errorMessage(e));
    } finally {
      quickSaving.value = false;
    }
  };

  /** Algo de adentro (levantamiento, costos, abonos) cambió: recarga la orden y avisa. */
  const refresh = async () => {
    await reload();
    if (order.value) onChanged?.(order.value);
  };

  // ───────────── etapa ─────────────
  const targets = computed(() => (order.value && !readonly.value ? moveTargetsFor(session.role, order.value.status) : []));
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
      onChanged?.(data.value);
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

  /** Cotización PDF de la orden (migrada de la plataforma anterior): URL firmada de 5 minutos. */
  const viewQuote = async () => {
    if (!order.value?.quotePdfKey) return;
    try {
      await openFile(order.value.quotePdfKey);
    } catch (e) {
      notify.error(errorMessage(e, 'No se pudo abrir la cotización'));
    }
  };

  // ───────────── historial (solo Administración) ─────────────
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

  const phone = computed(() => phoneMx(order.value?.client.phone));
  /** Puede editar: no es instalador y la vista no es de solo lectura */
  const canEdit = computed(() => !!order.value && session.role !== 'INSTALLER' && !readonly.value);
  const canEditSurvey = computed(() => !readonly.value && session.role !== 'INSTALLER');

  return {
    session, isOps, readonly, order, loading, error, reload, refresh,
    editing, saving, formError, form, sellers, installers, startEdit, cancelEdit, save, canEdit, canEditSurvey,
    canAssign, quick, quickDirty, quickSaving, saveQuick, resetQuick,
    targets, rejecting, moving, moveKey, applyStage, onMove, viewQuote,
    history, loadingHistory, showHistory, phone,
  };
};

/**
 * Estado y acciones del detalle de una orden (carga, edición por rol, cambio de etapa, historial).
 * Lo comparten el modal de escritorio y la página de celular, así la lógica vive en un solo lugar.
 * Devuelve un objeto reactivo (sin `.value`) para pasarlo tal cual a los componentes de presentación.
 */
export const useOrderDetail = (options: OrderDetailOptions) => reactive(createOrderDetail(options));
export type OrderDetail = ReturnType<typeof useOrderDetail>;
