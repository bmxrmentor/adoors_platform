import { ORDER_STATUS, PROSPECT_CHANNEL, REJECTION_REASON, SERVICE_TYPE } from '../../constants/orders';
import { fromCents, toCents } from '../../utils/money';

/**
 * Reporte Semanal de ventas: las mismas reglas de `src/lib/reporte-semanal.ts` de Lovable (`specs/reporte-semanal.md`).
 * La semana va del lunes 00:00 al lunes siguiente (excluido), en hora de México. "En seguimiento" y "Por cerrar" son
 * una foto de HOY (no se puede reconstruir el pasado). Sin mantenimientos. Montos en centavos.
 */

export const DAYS_WITHOUT_CONTACT = 7;

export interface ReportOrder {
  id: string;
  sellerId: string | null;
  status: ORDER_STATUS;
  serviceType: SERVICE_TYPE;
  quotedAmount: number | null;
  rejectionReason: REJECTION_REASON | null;
  prospectChannel: PROSPECT_CHANNEL | null;
  createdAt: Date;
  updatedAt?: Date | null;
  quoteSentAt?: Date | null;
  approvedAt?: Date | null;
  stageChangedAt?: Date | null;
  lastContactAt?: Date | null;
}

export interface WeekRange { from: Date; to: Date }

const FOLLOWING: ORDER_STATUS[] = [ORDER_STATUS.NEW_CONTACT, ORDER_STATUS.WAITING_QUOTE];
/** De Cotización enviada en adelante: ya pasaron por cotización aunque no se capturara la fecha. */
const QUOTED_OR_LATER: ORDER_STATUS[] = [
  ORDER_STATUS.QUOTE_SENT, ORDER_STATUS.APPROVED, ORDER_STATUS.ON_ROUTE, ORDER_STATUS.INSTALLED,
  ORDER_STATUS.TO_COLLECT, ORDER_STATUS.PAID, ORDER_STATUS.REJECTED,
];

const inWeek = (date: Date | null | undefined, w: WeekRange) =>
  !!date && date.getTime() >= w.from.getTime() && date.getTime() < w.to.getTime();

/** Fecha de cotización; si se saltó ese paso y la orden ya pasó por cotización, la de aprobación. */
export const quoteDate = (o: ReportOrder): Date | null => {
  if (o.quoteSentAt) return o.quoteSentAt;
  return QUOTED_OR_LATER.includes(o.status) ? o.approvedAt ?? null : null;
};

/** Último contacto: el registrado; si no, el último cambio de etapa; si no, la última edición o el alta. */
export const lastContact = (o: ReportOrder): Date => o.lastContactAt ?? o.stageChangedAt ?? o.updatedAt ?? o.createdAt;

export const daysWithoutContact = (o: ReportOrder, now = new Date()): number =>
  Math.floor((now.getTime() - lastContact(o).getTime()) / 86_400_000);

const isSale = (o: ReportOrder) => o.serviceType !== SERVICE_TYPE.MAINTENANCE;
const isActive = (o: ReportOrder) => FOLLOWING.includes(o.status) || o.status === ORDER_STATUS.QUOTE_SENT;
const total = (list: ReportOrder[]) => fromCents(list.reduce((t, o) => t + toCents(o.quotedAmount ?? 0), 0));

export interface WeeklyMetrics<T extends ReportOrder = ReportOrder> {
  newProspects: T[];
  following: T[];
  quotesSent: T[];
  toClose: T[];
  closed: T[];
  lost: T[];
  withoutContact: T[];
  withoutChannel: T[];
  quotedAmount: number;
  toCloseAmount: number;
  closedAmount: number;
}

export const weeklyMetrics = <T extends ReportOrder>(orders: T[], w: WeekRange, now = new Date()): WeeklyMetrics<T> => {
  const sales = orders.filter(isSale);
  const following = sales.filter((o) => FOLLOWING.includes(o.status));
  const toClose = sales.filter((o) => o.status === ORDER_STATUS.QUOTE_SENT);
  const quotesSent = sales.filter((o) => inWeek(quoteDate(o), w));
  const closed = sales.filter((o) => inWeek(o.approvedAt, w) && o.status !== ORDER_STATUS.REJECTED && o.status !== ORDER_STATUS.CANCELLED);
  return {
    newProspects: sales.filter((o) => inWeek(o.createdAt, w) && o.status !== ORDER_STATUS.CANCELLED),
    following,
    quotesSent,
    toClose,
    closed,
    lost: sales.filter((o) => o.status === ORDER_STATUS.REJECTED && inWeek(o.stageChangedAt ?? o.updatedAt, w)),
    withoutContact: sales.filter((o) => isActive(o) && daysWithoutContact(o, now) > DAYS_WITHOUT_CONTACT),
    withoutChannel: sales.filter((o) => isActive(o) && !o.prospectChannel),
    quotedAmount: total(quotesSent),
    toCloseAmount: total(toClose),
    closedAmount: total(closed),
  };
};

/** ¿Tiene algo que reportar esta semana? ("Sin vendedor" solo aparece si sí.) */
export const hasActivity = (m: WeeklyMetrics<ReportOrder>): boolean =>
  m.newProspects.length + m.following.length + m.quotesSent.length + m.toClose.length + m.closed.length + m.lost.length > 0;

/** Ventas agrupadas por vendedor (`null` = sin vendedor), con sus métricas. */
export const bySeller = <T extends ReportOrder>(orders: T[], w: WeekRange, now = new Date()): Map<string | null, WeeklyMetrics<T>> => {
  const groups = new Map<string | null, T[]>();
  for (const o of orders.filter(isSale)) groups.set(o.sellerId, [...(groups.get(o.sellerId) ?? []), o]);
  return new Map([...groups].map(([k, list]) => [k, weeklyMetrics(list, w, now)]));
};

/** "¿Por qué se perdieron esta semana?": motivos de mayor a menor (`null` = sin motivo). */
export const lossReasons = <T extends ReportOrder>(lost: T[]): Array<{ reason: REJECTION_REASON | null; orders: T[] }> => {
  const m = new Map<REJECTION_REASON | null, T[]>();
  for (const o of lost) m.set(o.rejectionReason ?? null, [...(m.get(o.rejectionReason ?? null) ?? []), o]);
  return [...m].map(([reason, orders]) => ({ reason, orders })).sort((a, b) => b.orders.length - a.orders.length);
};
