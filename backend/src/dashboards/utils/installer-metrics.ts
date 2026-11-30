import { ORDER_STATUS } from '../../constants/orders';
import { isInMonthOf } from './zone';

export interface InstallerOrder {
  id: string;
  status: ORDER_STATUS;
  arrivedAt: Date | null;
  completedAt: Date | null;
}

export const TERMINATED: ORDER_STATUS[] = [ORDER_STATUS.INSTALLED, ORDER_STATUS.TO_COLLECT, ORDER_STATUS.PAID];

/**
 * Rendimiento de UN instalador. La fecha de término es la evidencia de cierre MÁS RECIENTE de la orden
 * (si no hay, `completedAt`). La duración es llegada → término; sin llegada o con un orden imposible es `null`
 * (no se promedia).
 */
export const installerMetrics = (orders: InstallerOrder[], finishedAtByOrder: Map<string, Date>, now = new Date()) => {
  const rows = orders
    .filter((o) => TERMINATED.includes(o.status) || finishedAtByOrder.has(o.id))
    .map((o) => {
      const finishedAt = finishedAtByOrder.get(o.id) ?? o.completedAt ?? null;
      const ms = finishedAt && o.arrivedAt ? finishedAt.getTime() - o.arrivedAt.getTime() : null;
      return { orderId: o.id, finishedAt, durationMs: ms !== null && ms > 0 ? ms : null };
    })
    .sort((a, b) => (b.finishedAt?.getTime() ?? 0) - (a.finishedAt?.getTime() ?? 0));

  const month = rows.filter((r) => isInMonthOf(r.finishedAt, now));
  const timed = month.filter((r) => r.durationMs !== null);
  return {
    finishedThisMonth: month.length,
    averageDurationMs: timed.length ? Math.round(timed.reduce((t, r) => t + r.durationMs!, 0) / timed.length) : null,
    activeOrderId: orders.find((o) => o.status === ORDER_STATUS.ON_ROUTE)?.id ?? null,
    history: rows,
  };
};
