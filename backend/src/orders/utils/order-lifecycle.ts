import { ORDER_STATUS, SOLD_STATUSES } from '../../constants/orders';

/** Etapas viejas de la plataforma anterior → etapa actual. Se usa en la migración de datos y al importar. */
export const LEGACY_STATUS: Record<string, ORDER_STATUS> = {
  nuevo_contacto: ORDER_STATUS.NEW_CONTACT,
  por_levantamiento: ORDER_STATUS.NEW_CONTACT,
  esperando_cotizacion: ORDER_STATUS.WAITING_QUOTE,
  cotizacion_enviada: ORDER_STATUS.QUOTE_SENT,
  aprobada: ORDER_STATUS.APPROVED,
  por_asignar: ORDER_STATUS.APPROVED,
  en_ruta: ORDER_STATUS.ON_ROUTE,
  instalado: ORDER_STATUS.INSTALLED,
  por_cobrar: ORDER_STATUS.TO_COLLECT,
  pagado: ORDER_STATUS.PAID,
  cancelada: ORDER_STATUS.CANCELLED,
  rechazada: ORDER_STATUS.REJECTED,
};

export const fromLegacyStatus = (value: string): ORDER_STATUS => {
  const status = LEGACY_STATUS[value];
  if (!status) throw new Error(`Etapa desconocida: ${value}`);
  return status;
};

const COMPLETED: ORDER_STATUS[] = [ORDER_STATUS.INSTALLED, ORDER_STATUS.TO_COLLECT];

export interface StageDates {
  stageChangedAt: Date | null;
  approvedAt: Date | null;
  completedAt: Date | null;
  paidAt: Date | null;
}

/**
 * Fechas automáticas al crear (`previous = null`) o mover de etapa. Las fija SOLO el servidor:
 * nadie puede editarlas (en la plataforma anterior eran triggers).
 *  - `stageChangedAt`: cada cambio de etapa (alimenta las alertas de órdenes detenidas).
 *  - `approvedAt`: la primera vez que la orden llega a una etapa vendida.
 *  - `completedAt`: la primera vez que llega a Instalada / Por cobrar.
 *  - `paidAt`: la primera vez que llega a Pagada.
 */
export const applyStageDates = (
  previous: ORDER_STATUS | null,
  next: ORDER_STATUS,
  current: StageDates,
  now = new Date(),
): StageDates => {
  const dates = { ...current };
  if (previous === null || previous !== next) dates.stageChangedAt = now;
  if (SOLD_STATUSES.includes(next) && !dates.approvedAt) dates.approvedAt = now;
  const wasCompleted = previous !== null && (COMPLETED.includes(previous) || previous === ORDER_STATUS.PAID);
  if (COMPLETED.includes(next) && !wasCompleted) dates.completedAt = now;
  if (next === ORDER_STATUS.PAID && previous !== ORDER_STATUS.PAID) dates.paidAt = now;
  return dates;
};

export const EMPTY_STAGE_DATES: StageDates = { stageChangedAt: null, approvedAt: null, completedAt: null, paidAt: null };

export const MSG_COSTS_MISSING = 'No puedes finalizar la orden sin antes capturar los costos operativos.';
export const MSG_ZERO_AMOUNT =
  'No puedes marcar como pagada una orden con monto $0. Edita la orden e ingresa el monto total cobrado (o márcala como garantía si no se cobra).';

/**
 * Candado de "Pagada": monto mayor a $0 y costos capturados. Las garantías no se cobran,
 * así que se pueden finalizar sin costos y con monto $0. Devuelve el mensaje o `null` si puede.
 */
export const finalizeBlock = (order: {
  isWarranty: boolean;
  costsRecorded: boolean;
  quotedAmount: number | null;
}): string | null => {
  if (order.isWarranty) return null;
  if (!(Number(order.quotedAmount) > 0)) return MSG_ZERO_AMOUNT;
  if (!order.costsRecorded) return MSG_COSTS_MISSING;
  return null;
};
