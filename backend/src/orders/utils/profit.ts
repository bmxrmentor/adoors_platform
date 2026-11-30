import { ORDER_STATUS, SOLD_STATUSES } from '../../constants/orders';
import { fromCents, sumMoney, toCents } from '../../utils/money';
import { isInMonthOf } from '../../dashboards/utils/zone';

export interface ProfitOrder {
  id: string;
  status: ORDER_STATUS;
  quotedAmount: number | null;
  costsRecorded: boolean;
  materials: number;
  labor: number;
  commission: number;
  createdAt: Date;
  quoteSentAt?: Date | null;
  approvedAt?: Date | null;
  completedAt?: Date | null;
  paidAt?: Date | null;
}

/** Precio, costo, utilidad y margen de UNA orden. Todo en centavos enteros. */
export const orderProfit = (quoted: unknown, materials: unknown, labor: unknown, commission: unknown) => {
  const price = fromCents(toCents(quoted));
  const cost = sumMoney([materials, labor, commission]);
  const profit = fromCents(toCents(price) - toCents(cost));
  return { price, cost, profit, margin: price > 0 ? (profit / price) * 100 : 0 };
};

/** Fecha que ubica una venta en el periodo: aprobación → envío de cotización → creación. */
export const saleDate = (o: Pick<ProfitOrder, 'approvedAt' | 'quoteSentAt' | 'createdAt'>): Date =>
  o.approvedAt ?? o.quoteSentAt ?? o.createdAt;

const isSold = (o: Pick<ProfitOrder, 'status'>) => SOLD_STATUSES.includes(o.status);

/**
 * Utilidad = lo vendido menos sus costos directos.
 *  - Solo cuentan las órdenes vendidas (aprobada → pagada).
 *  - La utilidad solo se calcula sobre ventas CON costos capturados, para no inflarla con ceros.
 *  - Las ventas sin costos se cuentan aparte (`withoutCosts`, `soldWithoutCosts`).
 */
export const calculateProfit = (orders: ProfitOrder[]) => {
  const sold = orders.filter(isSold);
  const withCosts = sold.filter((o) => o.costsRecorded);
  const without = sold.filter((o) => !o.costsRecorded);
  const soldTotal = sumMoney(sold.map((o) => o.quotedAmount));
  const price = sumMoney(withCosts.map((o) => o.quotedAmount));
  const cost = sumMoney(withCosts.map((o) => orderProfit(o.quotedAmount, o.materials, o.labor, o.commission).cost));
  const profit = fromCents(toCents(price) - toCents(cost));
  return {
    sold: soldTotal,
    price,
    cost,
    profit,
    margin: price > 0 ? (profit / price) * 100 : 0,
    withoutCosts: without.length,
    soldWithoutCosts: sumMoney(without.map((o) => o.quotedAmount)),
  };
};

/** Ventas sin costos, sin repetir órdenes. */
export const salesWithoutCosts = <T extends ProfitOrder>(orders: T[]): T[] => {
  const seen = new Set<string>();
  return orders.filter((o) => {
    if (seen.has(o.id) || o.costsRecorded || !isSold(o)) return false;
    seen.add(o.id);
    return true;
  });
};

/** Órdenes cerradas del mes (instaladas, por cobrar o pagadas) usando su fecha real de cierre. */
export const closedInMonth = <T extends ProfitOrder>(orders: T[], now = new Date()): T[] =>
  orders.filter((o) => {
    if (![ORDER_STATUS.PAID, ORDER_STATUS.INSTALLED, ORDER_STATUS.TO_COLLECT].includes(o.status)) return false;
    const date = o.status === ORDER_STATUS.PAID ? o.paidAt : o.completedAt;
    if (!date) return false;
    // "Este mes" se mide en la zona del negocio, no en la del servidor
    return isInMonthOf(date, now) && date <= now;
  });

/** Utilidad por día de venta (para la gráfica del director). `YYYY-MM-DD` en la zona indicada. */
export const profitSeries = (orders: ProfitOrder[], timeZone = 'America/Mexico_City') => {
  const days = new Map<string, ProfitOrder[]>();
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  for (const order of orders) {
    if (!isSold(order)) continue;
    const day = fmt.format(saleDate(order));
    days.set(day, [...(days.get(day) ?? []), order]);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, rows]) => ({ day, ...calculateProfit(rows) }));
};

/**
 * Comisión del vendedor sobre el monto cotizado: 4 % si el prospecto es propio, 3 % si lo aportó la
 * empresa. En la plataforma anterior esto lo calculaba el navegador; ahora lo calcula el servidor.
 */
export const sellerCommissionRate = (origin: 'OWN' | 'COMPANY'): number => (origin === 'COMPANY' ? 0.03 : 0.04);

export const calculateSellerCommission = (quoted: number | null | undefined, origin: 'OWN' | 'COMPANY'): number =>
  fromCents(Math.round(toCents(quoted) * sellerCommissionRate(origin)));
