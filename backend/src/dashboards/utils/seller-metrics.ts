import { ORDER_STATUS, SOLD_STATUSES } from '../../constants/orders';
import { fromCents, sumMoney, toCents } from '../../utils/money';
import { commissionDue } from '../../orders/utils/commission';
import { isInMonthOf } from './zone';

export interface SellerOrder {
  id: string;
  status: ORDER_STATUS;
  createdAt: Date;
  approvedAt: Date | null;
  quoteSentAt: Date | null;
  completedAt: Date | null;
  paidAt: Date | null;
  quotedAmount: number | null;
  sellerCommission: number | null;
  commissionPaid: boolean;
  prospectOrigin: 'OWN' | 'COMPANY';
  isWarranty: boolean;
}

/** Etapas en las que una orden sigue "viva" (todavía no se cobra ni se cierra). */
export const ACTIVE_STATUSES: ORDER_STATUS[] = [
  ORDER_STATUS.NEW_CONTACT,
  ORDER_STATUS.WAITING_QUOTE,
  ORDER_STATUS.QUOTE_SENT,
  ORDER_STATUS.APPROVED,
  ORDER_STATUS.ON_ROUTE,
];

/** Progreso hacia la meta: 0–100 entero y lo que falta. Sin meta (0) no divide entre cero. */
export const goalProgress = (sales: number, goal: number) => {
  const salesCents = toCents(sales);
  const goalCents = toCents(goal);
  return {
    goal,
    percent: goalCents > 0 ? Math.min(100, Math.round((salesCents / goalCents) * 100)) : 0,
    missing: fromCents(Math.max(0, goalCents - salesCents)),
    reached: goalCents > 0 && salesCents >= goalCents,
  };
};

/** Métricas del mes de UN vendedor (o de quien vende). Todo sobre SUS órdenes, calculado en el servidor. */
export const sellerMonthMetrics = (orders: SellerOrder[], goal: number, now = new Date()) => {
  const month = (d: Date | null) => isInMonthOf(d, now);
  // Venta acumulada: órdenes vendidas (aprobada → pagada) que se aprobaron este mes
  const sold = orders.filter((o) => SOLD_STATUSES.includes(o.status) && month(o.approvedAt));
  const sales = sumMoney(sold.map((o) => o.quotedAmount));
  const pendingCommissions = orders.filter((o) => o.status === ORDER_STATUS.PAID && !o.commissionPaid);
  const closed = orders.filter((o) =>
    (o.status === ORDER_STATUS.PAID && month(o.paidAt)) ||
    ([ORDER_STATUS.INSTALLED, ORDER_STATUS.TO_COLLECT].includes(o.status) && month(o.completedAt)),
  );
  // Cotizado del mes: por la fecha en que SE MANDÓ la cotización (si la orden se saltó ese paso, la de aprobación),
  // nunca por la de alta. Igual que el sistema anterior desde el 2026-11-27 (`dashboard-personal.ts`, `fechaDeCotizacion`).
  const quotedThisMonth = orders.filter((o) => month(o.quoteSentAt ?? o.approvedAt));
  return {
    sales,
    ...goalProgress(sales, goal),
    pendingCommission: sumMoney(pendingCommissions.map(commissionDue)),
    pendingCommissionCount: pendingCommissions.length,
    quotedAmount: sumMoney(quotedThisMonth.map((o) => o.quotedAmount)),
    closedCount: closed.length,
    soldCount: sold.length,
  };
};

/** Tarjeta del Panel de Vendedores (Dirección): venta del mes = órdenes PAGADAS este mes. */
export const sellerPanelMetrics = (orders: SellerOrder[], goal: number, now = new Date()) => {
  const month = (d: Date | null) => isInMonthOf(d, now);
  const paid = orders.filter((o) => o.status === ORDER_STATUS.PAID && month(o.paidAt));
  const sales = sumMoney(paid.map((o) => o.quotedAmount));
  const created = orders.filter((o) => month(o.createdAt) && o.status !== ORDER_STATUS.CANCELLED);
  const own = created.filter((o) => o.prospectOrigin === 'OWN').length;
  return {
    sales,
    ...goalProgress(sales, goal),
    ownProspects: own,
    companyProspects: created.length - own,
    activeOrders: orders.filter((o) => ACTIVE_STATUSES.includes(o.status)).length,
  };
};
