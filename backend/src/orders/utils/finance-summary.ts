import { ORDER_STATUS, QUOTED_STATUSES, SERVICE_TYPE, SOLD_STATUSES } from '../../constants/orders';
import { fromCents, toCents } from '../../utils/money';

export type FinanceMetric = 'QUOTED' | 'SOLD' | 'COLLECTED';
export type FinanceGroup = 'GLOBAL' | 'SALES' | 'MAINTENANCE';

export interface FinanceOrder {
  status: ORDER_STATUS;
  serviceType: SERVICE_TYPE;
  quotedAmount: number | null;
  downPayment: number | null;
}

const amountOf = (o: FinanceOrder, metric: FinanceMetric) => (metric === 'COLLECTED' ? o.downPayment : o.quotedAmount);

/**
 * Cotizado / Vendido / Cobrado. El total y el desglose usan EXACTAMENTE las mismas filas:
 * la cifra de la tarjeta y la tabla al abrirla nunca pueden diferir.
 * Ventas = equipos y accesorios; Mantenimiento = reparaciones.
 */
export const financeBreakdown = <T extends FinanceOrder>(orders: T[], group: FinanceGroup, metric: FinanceMetric) => {
  const rows = orders.filter((o) => {
    const maintenance = o.serviceType === SERVICE_TYPE.MAINTENANCE;
    if (group === 'SALES' && maintenance) return false;
    if (group === 'MAINTENANCE' && !maintenance) return false;
    if (metric === 'QUOTED' && !QUOTED_STATUSES.includes(o.status)) return false;
    if (metric === 'SOLD' && !SOLD_STATUSES.includes(o.status)) return false;
    return toCents(amountOf(o, metric)) !== 0;
  });
  const cents = rows.reduce((total, o) => total + toCents(amountOf(o, metric)), 0);
  return { rows, total: fromCents(cents) };
};
