import { ORDER_STATUS } from '../../constants/orders';
import { sumMoney } from '../../utils/money';
import { inPeriod, Period } from './zone';

export interface OperationalOrder {
  id: string;
  status: ORDER_STATUS;
  createdAt: Date;
  stageChangedAt: Date | null;
  quoteSentAt: Date | null;
  quotedAmount: number | null;
  sellerId: string | null;
  installerId: string | null;
}

/**
 * Las cinco tarjetas operativas del Resumen gerencial. Cada una devuelve las filas que la componen:
 * la cifra de la tarjeta y su desglose salen SIEMPRE de las mismas filas.
 *  - Nuevos contactos: NEW_CONTACT sin vendedor, por fecha de creación.
 *  - Cotizaciones por hacer: WAITING_QUOTE, por la fecha en que entró a la etapa.
 *  - Sin técnico: APPROVED sin instalador, por la fecha en que entró a la etapa.
 *  - Cotizaciones enviadas: QUOTE_SENT, por la fecha REAL de envío (nunca la de creación: capturar trabajo
 *    atrasado no debe inflar el día de hoy), con su monto.
 *  - En curso: ON_ROUTE, por la fecha en que entró a la etapa.
 */
export const operationalMetrics = <T extends OperationalOrder>(orders: T[], period: Period) => {
  const entered = (o: T) => o.stageChangedAt ?? o.createdAt;
  const newContacts = orders.filter((o) => o.status === ORDER_STATUS.NEW_CONTACT && !o.sellerId && inPeriod(o.createdAt, period));
  const quotesToDo = orders.filter((o) => o.status === ORDER_STATUS.WAITING_QUOTE && inPeriod(entered(o), period));
  const withoutTechnician = orders.filter((o) => o.status === ORDER_STATUS.APPROVED && !o.installerId && inPeriod(entered(o), period));
  const quotesSent = orders.filter((o) => o.status === ORDER_STATUS.QUOTE_SENT && inPeriod(o.quoteSentAt ?? entered(o), period));
  const inProgress = orders.filter((o) => o.status === ORDER_STATUS.ON_ROUTE && inPeriod(entered(o), period));
  return { newContacts, quotesToDo, withoutTechnician, quotesSent, inProgress, sentAmount: sumMoney(quotesSent.map((o) => o.quotedAmount)) };
};
