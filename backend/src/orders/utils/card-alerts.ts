import { ORDER_STATUS } from '../../constants/orders';
import { toCents } from '../../utils/money';
import { stageStart } from './stalled-orders';

/** Días que una cotización enviada puede esperar antes de pedir seguimiento (igual que Lovable, `AlertaSeguimiento`). */
export const QUOTE_FOLLOW_UP_DAYS = 3;

interface FollowUpOrder {
  status: ORDER_STATUS;
  createdAt: Date;
  updatedAt?: Date | null;
  stageChangedAt?: Date | null;
  lastContactAt?: Date | null;
}

/**
 * "⚠️ Requiere seguimiento · hace N días": una orden en Cotización enviada con 3 días o más sin moverse ni contacto.
 * Cuenta desde lo último entre la entrada a la etapa y el último "Registré contacto" (Lovable usaba `actualizado_en`,
 * que cambia con cualquier edición).
 * `null` si no aplica. *Cotización enviada* no tiene límite de "detenida", así que no se duplica.
 */
export const followUpDays = (o: FollowUpOrder, now = new Date()): number | null => {
  if (o.status !== ORDER_STATUS.QUOTE_SENT) return null;
  const since = Math.max(stageStart(o).getTime(), o.lastContactAt?.getTime() ?? 0);
  const days = Math.floor((now.getTime() - since) / 86_400_000);
  return days >= QUOTE_FOLLOW_UP_DAYS ? days : null;
};

const PAYMENT_PENDING: ORDER_STATUS[] = [ORDER_STATUS.INSTALLED, ORDER_STATUS.TO_COLLECT];

/**
 * "⚠️ Confirmar Pago": el trabajo ya está instalado (o por cobrar), tiene monto y lo cobrado (anticipo) no lo cubre.
 * En centavos, igual que Lovable (`faltaCobroEnInstalado`).
 */
export const needsPaymentConfirmation = (o: { status: ORDER_STATUS; quotedAmount: number | null; downPayment: number | null }): boolean => {
  if (!PAYMENT_PENDING.includes(o.status)) return false;
  const total = toCents(o.quotedAmount ?? 0);
  return total > 0 && toCents(o.downPayment ?? 0) < total;
};
