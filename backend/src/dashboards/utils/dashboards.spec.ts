import { ORDER_STATUS } from '../../constants/orders';
import { commissionDue } from '../../orders/utils/commission';
import { installerMetrics } from './installer-metrics';
import { operationalMetrics, OperationalOrder } from './operational-metrics';
import { goalProgress, sellerMonthMetrics, sellerPanelMetrics, SellerOrder } from './seller-metrics';
import { dayRange, endOfDay, monthToDatePeriod, resolvePeriod, startOfDay, startOfMonth, todayPeriod } from './zone';

const d = (iso: string) => new Date(iso);

describe('periodos en la zona de México (UTC−6 todo el año)', () => {
  it('"hoy" usa el día de México, no el de UTC: 03:00Z del 30 sigue siendo 29 en México', () => {
    const now = d('2026-11-30T03:00:00Z');
    expect(startOfDay(now).toISOString()).toBe('2026-11-29T06:00:00.000Z');
    expect(endOfDay(now).toISOString()).toBe('2026-11-30T05:59:59.999Z');
  });

  it('el mes empieza el día 1 a las 00:00 de México', () => {
    expect(startOfMonth(d('2026-12-01T05:00:00Z')).toISOString()).toBe('2026-11-01T06:00:00.000Z'); // 30-nov 23:00 local
    expect(startOfMonth(d('2026-12-01T07:00:00Z')).toISOString()).toBe('2026-12-01T06:00:00.000Z');
    expect(monthToDatePeriod(d('2026-11-29T18:00:00Z')).from.toISOString()).toBe('2026-11-01T06:00:00.000Z');
  });

  it('rango pedido: día completo, validación y fechas imposibles', () => {
    expect(dayRange('2026-11-29')).toEqual({ from: d('2026-11-29T06:00:00Z'), to: d('2026-11-30T05:59:59.999Z') });
    expect(dayRange('2026-02-31')).toBeNull();
    expect(dayRange('29/11/2026')).toBeNull();
    expect(resolvePeriod('2026-11-10', '2026-11-05')).toMatch(/posterior/);
    expect(resolvePeriod('basura', '2026-11-05')).toMatch(/AAAA-MM-DD/);
    const p = resolvePeriod('2026-11-01', '2026-11-30');
    expect(typeof p).not.toBe('string');
  });

  it('sin rango es el mes en curso hasta hoy', () => {
    const now = d('2026-11-29T18:00:00Z');
    expect(resolvePeriod(undefined, undefined, now)).toEqual(monthToDatePeriod(now));
    expect(todayPeriod(now).from.toISOString()).toBe('2026-11-29T06:00:00.000Z');
  });
});

const op = (over: Partial<OperationalOrder>): OperationalOrder => ({
  id: 'o', status: ORDER_STATUS.NEW_CONTACT, createdAt: d('2026-11-29T16:00:00Z'), stageChangedAt: d('2026-11-29T16:00:00Z'),
  quoteSentAt: null, quotedAmount: null, sellerId: null, installerId: null, ...over,
});
const today = todayPeriod(d('2026-11-29T18:00:00Z'));

describe('métricas operativas', () => {
  it('nuevos contactos: solo sin vendedor y creados en el periodo', () => {
    const r = operationalMetrics(
      [op({ id: 'a' }), op({ id: 'b', sellerId: 's1' }), op({ id: 'c', createdAt: d('2026-11-20T16:00:00Z') })],
      today,
    );
    expect(r.newContacts.map((o) => o.id)).toEqual(['a']);
  });

  it('el monto enviado usa la fecha REAL de envío: trabajo atrasado capturado hoy no infla el día', () => {
    const r = operationalMetrics(
      [
        op({ id: 'hoy', status: ORDER_STATUS.QUOTE_SENT, quoteSentAt: d('2026-11-29T15:00:00Z'), quotedAmount: 1000.1 }),
        op({ id: 'atrasada', status: ORDER_STATUS.QUOTE_SENT, quoteSentAt: d('2026-11-10T15:00:00Z'), stageChangedAt: d('2026-11-29T15:00:00Z'), quotedAmount: 5000 }),
        op({ id: 'sin-fecha', status: ORDER_STATUS.QUOTE_SENT, quoteSentAt: null, quotedAmount: 200.2 }),
      ],
      today,
    );
    expect(r.quotesSent.map((o) => o.id)).toEqual(['hoy', 'sin-fecha']);
    expect(r.sentAmount).toBe(1200.3); // centavos exactos
  });

  it('sin técnico: aprobada sin instalador; en curso: en ruta; por hacer: esperando cotización', () => {
    const r = operationalMetrics(
      [
        op({ id: 'a', status: ORDER_STATUS.APPROVED }),
        op({ id: 'b', status: ORDER_STATUS.APPROVED, installerId: 'i1' }),
        op({ id: 'c', status: ORDER_STATUS.ON_ROUTE }),
        op({ id: 'd', status: ORDER_STATUS.WAITING_QUOTE }),
        op({ id: 'e', status: ORDER_STATUS.PAID }),
      ],
      today,
    );
    expect(r.withoutTechnician.map((o) => o.id)).toEqual(['a']);
    expect(r.inProgress.map((o) => o.id)).toEqual(['c']);
    expect(r.quotesToDo.map((o) => o.id)).toEqual(['d']);
  });

  it('el rango no incluye lo de ayer ni lo de mañana (límites exactos)', () => {
    const r = operationalMetrics(
      [
        op({ id: 'ayer', createdAt: d('2026-11-29T05:59:59.999Z') }), // 28-nov 23:59 local
        op({ id: 'inicio', createdAt: d('2026-11-29T06:00:00Z') }),
        op({ id: 'fin', createdAt: d('2026-11-30T05:59:59.999Z') }),
        op({ id: 'manana', createdAt: d('2026-11-30T06:00:00Z') }),
      ],
      today,
    );
    expect(r.newContacts.map((o) => o.id)).toEqual(['inicio', 'fin']);
  });
});

const so = (over: Partial<SellerOrder>): SellerOrder => ({
  id: 's', status: ORDER_STATUS.APPROVED, createdAt: d('2026-11-10T16:00:00Z'), approvedAt: d('2026-11-12T16:00:00Z'), quoteSentAt: null, completedAt: null, paidAt: null,
  quotedAmount: 10000, sellerCommission: null, commissionPaid: false, prospectOrigin: 'OWN', isWarranty: false, ...over,
});
const now = d('2026-11-29T18:00:00Z');

describe('meta y métricas del vendedor', () => {
  it('progreso: tope 100 %, lo que falta y sin dividir entre cero si no hay meta', () => {
    expect(goalProgress(12500, 50000)).toEqual({ goal: 50000, percent: 25, missing: 37500, reached: false });
    expect(goalProgress(60000, 50000)).toMatchObject({ percent: 100, missing: 0, reached: true });
    expect(goalProgress(100, 0)).toMatchObject({ percent: 0, reached: false });
  });

  it('venta acumulada: vendidas aprobadas este mes; una aprobada en octubre no cuenta', () => {
    const m = sellerMonthMetrics(
      [so({ id: 'a' }), so({ id: 'b', approvedAt: d('2026-10-20T16:00:00Z') }), so({ id: 'c', status: ORDER_STATUS.QUOTE_SENT, approvedAt: null })],
      50000,
      now,
    );
    expect(m.sales).toBe(10000);
    expect(m.percent).toBe(20);
    expect(m.soldCount).toBe(1);
  });

  it('cotizado del mes: por la fecha de cotización (o la de aprobación si se saltó ese paso), no por la de alta', () => {
    const m = sellerMonthMetrics(
      [
        so({ id: 'creada-oct-cotizada-nov', createdAt: d('2026-10-15T16:00:00Z'), approvedAt: null, quoteSentAt: d('2026-11-05T16:00:00Z'), quotedAmount: 1000 }),
        so({ id: 'creada-nov-sin-cotizar', createdAt: d('2026-11-20T16:00:00Z'), approvedAt: null, quoteSentAt: null, quotedAmount: 7000 }),
        so({ id: 'cotizada-oct-aprobada-nov', createdAt: d('2026-10-02T16:00:00Z'), quoteSentAt: d('2026-10-30T16:00:00Z'), approvedAt: d('2026-11-03T16:00:00Z'), quotedAmount: 2000 }),
        so({ id: 'sin-cotizacion-aprobada-nov', quoteSentAt: null, approvedAt: d('2026-11-12T16:00:00Z'), quotedAmount: 300 }),
        so({ id: 'cotizada-nov', approvedAt: null, quoteSentAt: d('2026-11-28T16:00:00Z'), quotedAmount: 450.5 }),
      ],
      50000,
      now,
    );
    // 1000 + 300 (respaldo: aprobación) + 450.5; la de octubre cuenta en octubre aunque se aprobara en noviembre
    expect(m.quotedAmount).toBe(1750.5);
  });

  it('comisiones pendientes: pagadas sin pagar la comisión; el monto pactado manda sobre el 4 %/3 %', () => {
    const m = sellerMonthMetrics(
      [
        so({ id: 'a', status: ORDER_STATUS.PAID, paidAt: d('2026-11-20T16:00:00Z') }), // 4 % de 10,000 = 400
        so({ id: 'b', status: ORDER_STATUS.PAID, paidAt: d('2026-11-21T16:00:00Z'), prospectOrigin: 'COMPANY' }), // 3 % = 300
        so({ id: 'c', status: ORDER_STATUS.PAID, paidAt: d('2026-11-22T16:00:00Z'), sellerCommission: 555.5 }), // pactada
        so({ id: 'd', status: ORDER_STATUS.PAID, paidAt: d('2026-11-23T16:00:00Z'), commissionPaid: true }), // ya pagada
      ],
      50000,
      now,
    );
    expect(m.pendingCommission).toBe(1255.5);
    expect(m.pendingCommissionCount).toBe(3);
    expect(m.closedCount).toBe(4);
  });

  it('una garantía no genera comisión', () => {
    expect(commissionDue({ sellerCommission: null, quotedAmount: 0, prospectOrigin: 'OWN', isWarranty: true })).toBe(0);
    expect(commissionDue({ sellerCommission: 100, quotedAmount: 9999, prospectOrigin: 'OWN', isWarranty: true })).toBe(0);
  });

  it('panel de Dirección: venta del mes = pagadas este mes; propios vs empresa sin canceladas', () => {
    const m = sellerPanelMetrics(
      [
        so({ id: 'a', status: ORDER_STATUS.PAID, paidAt: d('2026-11-20T16:00:00Z') }),
        so({ id: 'b', status: ORDER_STATUS.PAID, paidAt: d('2026-10-20T16:00:00Z') }),
        so({ id: 'c', prospectOrigin: 'COMPANY' }),
        so({ id: 'd', status: ORDER_STATUS.CANCELLED }),
      ],
      50000,
      now,
    );
    expect(m.sales).toBe(10000);
    expect(m.ownProspects).toBe(2); // a y b (creadas en noviembre), la cancelada no cuenta
    expect(m.companyProspects).toBe(1);
    expect(m.activeOrders).toBe(1);
  });

  it('un vendedor sin órdenes: todo en cero', () => {
    expect(sellerMonthMetrics([], 50000, now)).toMatchObject({ sales: 0, percent: 0, pendingCommission: 0, closedCount: 0 });
  });
});

describe('rendimiento del instalador', () => {
  const io = (id: string, status: ORDER_STATUS, arrivedAt: string | null, completedAt: string | null = null) => ({
    id, status, arrivedAt: arrivedAt ? d(arrivedAt) : null, completedAt: completedAt ? d(completedAt) : null,
  });

  it('duración llegada → evidencia más reciente; promedio solo con duraciones válidas', () => {
    const finished = new Map([['a', d('2026-11-20T18:00:00Z')], ['b', d('2026-11-21T20:00:00Z')]]);
    const r = installerMetrics(
      [
        io('a', ORDER_STATUS.INSTALLED, '2026-11-20T16:00:00Z'), // 2 h
        io('b', ORDER_STATUS.INSTALLED, '2026-11-21T14:00:00Z'), // 6 h
        io('c', ORDER_STATUS.PAID, null, '2026-11-22T16:00:00Z'), // sin llegada: cuenta pero no promedia
        io('d', ORDER_STATUS.ON_ROUTE, '2026-11-29T15:00:00Z'),
      ],
      finished,
      now,
    );
    expect(r.finishedThisMonth).toBe(3);
    expect(r.averageDurationMs).toBe(4 * 3_600_000);
    expect(r.activeOrderId).toBe('d');
    expect(r.history[0]!.orderId).toBe('c'); // la más reciente primero
    expect(r.history.find((h) => h.orderId === 'c')!.durationMs).toBeNull();
  });

  it('una llegada posterior al término (dato imposible) no se promedia', () => {
    const r = installerMetrics([io('a', ORDER_STATUS.INSTALLED, '2026-11-20T20:00:00Z')], new Map([['a', d('2026-11-20T18:00:00Z')]]), now);
    expect(r.averageDurationMs).toBeNull();
    expect(r.finishedThisMonth).toBe(1);
  });

  it('orden activa: en ruta con llegada y sin evidencia; sin llegada o con evidencia el técnico está libre', () => {
    const stuck = io('viejo', ORDER_STATUS.ON_ROUTE, null); // se quedó "en ruta" sin registrar llegada
    const closed = io('cerrada', ORDER_STATUS.ON_ROUTE, '2026-11-29T15:00:00Z'); // ya mandó evidencia
    const onSite = io('ahora', ORDER_STATUS.ON_ROUTE, '2026-11-29T16:00:00Z');
    const evidence = new Map([['cerrada', d('2026-11-29T17:00:00Z')]]);
    expect(installerMetrics([stuck], new Map(), now).activeOrderId).toBeNull();
    expect(installerMetrics([stuck, closed], evidence, now).activeOrderId).toBeNull();
    expect(installerMetrics([stuck, closed, onSite], evidence, now).activeOrderId).toBe('ahora');
  });

  it('instalador sin nada: sin promedio ni orden activa', () => {
    expect(installerMetrics([], new Map(), now)).toEqual({ finishedThisMonth: 0, averageDurationMs: null, activeOrderId: null, history: [] });
  });
});
