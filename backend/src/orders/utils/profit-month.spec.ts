import { ORDER_STATUS } from '../../constants/orders';
import { ProfitOrder, closedInMonth } from './profit';

const order = (id: string, status: ORDER_STATUS, date: string): ProfitOrder => ({
  id, status, quotedAmount: 1000, costsRecorded: true, materials: 0, labor: 0, commission: 0, createdAt: new Date(date),
  completedAt: new Date(date), paidAt: new Date(date),
});

describe('closedInMonth en la zona del negocio', () => {
  // 2026-12-15 12:00 en la Ciudad de México
  const now = new Date('2026-12-15T18:00:00Z');

  it('1 de diciembre 00:30 hora local (06:30 UTC) cuenta en diciembre', () => {
    expect(closedInMonth([order('a', ORDER_STATUS.PAID, '2026-12-01T06:30:00Z')], now)).toHaveLength(1);
  });
  it('30 de noviembre 23:30 local (05:30 UTC del 1 de dic) es de noviembre aunque en UTC ya sea diciembre', () => {
    expect(closedInMonth([order('b', ORDER_STATUS.PAID, '2026-12-01T05:30:00Z')], now)).toHaveLength(0);
  });
  it('usa paidAt para pagadas y completedAt para instaladas; lo futuro no cuenta', () => {
    const paid = { ...order('c', ORDER_STATUS.PAID, '2026-12-10T12:00:00Z'), completedAt: new Date('2026-01-01') };
    const installed = { ...order('d', ORDER_STATUS.INSTALLED, '2026-12-10T12:00:00Z'), paidAt: null };
    const future = order('e', ORDER_STATUS.PAID, '2026-12-20T12:00:00Z');
    expect(closedInMonth([paid, installed, future], now).map((o) => o.id)).toEqual(['c', 'd']);
  });
  it('una orden aprobada (no cerrada) no cuenta', () => {
    expect(closedInMonth([order('f', ORDER_STATUS.APPROVED, '2026-12-10T12:00:00Z')], now)).toHaveLength(0);
  });
});
