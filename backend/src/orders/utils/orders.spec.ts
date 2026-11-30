import { ORDER_STATUS, SERVICE_TYPE } from '../../constants/orders';
import { ROLES } from '../../constants/roles';
import {
  EMPTY_STAGE_DATES,
  MSG_COSTS_MISSING,
  MSG_ZERO_AMOUNT,
  applyStageDates,
  finalizeBlock,
  fromLegacyStatus,
} from './order-lifecycle';
import { canEditOrder, canSeeCosts, canSeeGlobalFinance, forbiddenFields } from './order-permissions';
import { ProfitOrder, calculateProfit, calculateSellerCommission, closedInMonth, orderProfit, profitSeries, salesWithoutCosts } from './profit';
import { financeBreakdown } from './finance-summary';
import { stalledDays } from './stalled-orders';

const t = (iso: string) => new Date(iso);

describe('fromLegacyStatus', () => {
  it('normaliza las etapas que ya no existen', () => {
    expect(fromLegacyStatus('por_levantamiento')).toBe(ORDER_STATUS.NEW_CONTACT);
    expect(fromLegacyStatus('por_asignar')).toBe(ORDER_STATUS.APPROVED);
    expect(fromLegacyStatus('pagado')).toBe(ORDER_STATUS.PAID);
  });
  it('una etapa desconocida truena (la migración no inventa datos)', () => {
    expect(() => fromLegacyStatus('inventada')).toThrow();
  });
});

describe('applyStageDates', () => {
  const now = t('2026-11-20T10:00:00Z');

  it('al crear en etapa de cotización solo fija stageChangedAt', () => {
    const d = applyStageDates(null, ORDER_STATUS.NEW_CONTACT, EMPTY_STAGE_DATES, now);
    expect(d).toEqual({ stageChangedAt: now, approvedAt: null, completedAt: null, paidAt: null });
  });

  it('aprobarla fija approvedAt, y no se vuelve a mover', () => {
    const first = applyStageDates(ORDER_STATUS.QUOTE_SENT, ORDER_STATUS.APPROVED, EMPTY_STAGE_DATES, now);
    expect(first.approvedAt).toEqual(now);
    const later = applyStageDates(ORDER_STATUS.APPROVED, ORDER_STATUS.ON_ROUTE, first, t('2026-11-25T10:00:00Z'));
    expect(later.approvedAt).toEqual(now);
  });

  it('instalada fija completedAt una sola vez (Instalada → Por cobrar no lo cambia)', () => {
    const a = applyStageDates(ORDER_STATUS.ON_ROUTE, ORDER_STATUS.INSTALLED, EMPTY_STAGE_DATES, now);
    expect(a.completedAt).toEqual(now);
    const b = applyStageDates(ORDER_STATUS.INSTALLED, ORDER_STATUS.TO_COLLECT, a, t('2026-11-22T10:00:00Z'));
    expect(b.completedAt).toEqual(now);
  });

  it('pagada fija paidAt; quedarse en pagada no lo mueve', () => {
    const a = applyStageDates(ORDER_STATUS.TO_COLLECT, ORDER_STATUS.PAID, EMPTY_STAGE_DATES, now);
    expect(a.paidAt).toEqual(now);
    const b = applyStageDates(ORDER_STATUS.PAID, ORDER_STATUS.PAID, a, t('2026-11-30T10:00:00Z'));
    expect(b.paidAt).toEqual(now);
    expect(b.stageChangedAt).toEqual(now);
  });

  it('rechazada o cancelada no cuentan como venta', () => {
    const d = applyStageDates(ORDER_STATUS.QUOTE_SENT, ORDER_STATUS.REJECTED, EMPTY_STAGE_DATES, now);
    expect(d.approvedAt).toBeNull();
  });
});

describe('finalizeBlock', () => {
  it('sin monto no se puede finalizar', () => {
    expect(finalizeBlock({ isWarranty: false, costsRecorded: true, quotedAmount: 0 })).toBe(MSG_ZERO_AMOUNT);
    expect(finalizeBlock({ isWarranty: false, costsRecorded: true, quotedAmount: null })).toBe(MSG_ZERO_AMOUNT);
  });
  it('sin costos no se puede finalizar', () => {
    expect(finalizeBlock({ isWarranty: false, costsRecorded: false, quotedAmount: 1500 })).toBe(MSG_COSTS_MISSING);
  });
  it('con monto y costos sí', () => {
    expect(finalizeBlock({ isWarranty: false, costsRecorded: true, quotedAmount: 1500 })).toBeNull();
  });
  it('una garantía se finaliza sin monto ni costos', () => {
    expect(finalizeBlock({ isWarranty: true, costsRecorded: false, quotedAmount: 0 })).toBeNull();
  });
});

describe('permisos de orden', () => {
  it('el vendedor edita solo lo suyo; admin y director todo', () => {
    expect(canEditOrder(ROLES.SELLER, 'u1', 'u1')).toBe(true);
    expect(canEditOrder(ROLES.SELLER, 'u1', 'u2')).toBe(false);
    expect(canEditOrder(ROLES.SELLER, undefined, null)).toBe(false);
    expect(canEditOrder(ROLES.ADMIN, 'a', 'u2')).toBe(true);
    expect(canEditOrder(ROLES.DIRECTOR, 'd', null)).toBe(true);
    expect(canEditOrder(ROLES.INSTALLER, 'i', 'i')).toBe(false);
  });

  it('el vendedor no puede tocar montos, asignaciones ni agenda', () => {
    expect(forbiddenFields(ROLES.SELLER, ['notes', 'quotedAmount', 'installer', 'scheduledAt', 'isWarranty'])).toEqual([
      'quotedAmount',
      'installer',
      'scheduledAt',
      'isWarranty',
    ]);
  });

  it('el instalador solo cambia llegada y etapa (antes podía cambiar montos)', () => {
    expect(forbiddenFields(ROLES.INSTALLER, ['arrivedAt', 'status'])).toEqual([]);
    expect(forbiddenFields(ROLES.INSTALLER, ['quotedAmount', 'downPayment'])).toEqual(['quotedAmount', 'downPayment']);
  });

  it('costos: admin y director; finanzas globales: solo director', () => {
    expect(canSeeCosts(ROLES.ADMIN)).toBe(true);
    expect(canSeeCosts(ROLES.SELLER)).toBe(false);
    expect(canSeeGlobalFinance(ROLES.ADMIN)).toBe(false);
    expect(canSeeGlobalFinance(ROLES.DIRECTOR)).toBe(true);
  });
});

const order = (o: Partial<ProfitOrder>): ProfitOrder => ({
  id: Math.random().toString(36).slice(2),
  status: ORDER_STATUS.PAID,
  quotedAmount: 10000,
  costsRecorded: true,
  materials: 4000,
  labor: 1500,
  commission: 500,
  createdAt: t('2026-11-01T12:00:00Z'),
  ...o,
});

describe('orderProfit y calculateProfit', () => {
  it('precio − (materiales + mano de obra + comisión) sin errores de coma flotante', () => {
    const p = orderProfit(10000, 4000, 1500, 500);
    expect(p).toEqual({ price: 10000, cost: 6000, profit: 4000, margin: 40 });
    expect(orderProfit(0.3, 0.1, 0.1, 0).profit).toBe(0.1);
  });

  it('solo cuentan las ventas (aprobada → pagada)', () => {
    const r = calculateProfit([
      order({}),
      order({ status: ORDER_STATUS.QUOTE_SENT }),
      order({ status: ORDER_STATUS.REJECTED }),
      order({ status: ORDER_STATUS.CANCELLED }),
    ]);
    expect(r.sold).toBe(10000);
    expect(r.profit).toBe(4000);
  });

  it('las ventas sin costos no inflan la utilidad: se cuentan aparte', () => {
    const noCosts = order({ costsRecorded: false, quotedAmount: 8000, materials: 0, labor: 0, commission: 0 });
    const r = calculateProfit([order({}), noCosts]);
    expect(r.sold).toBe(18000);
    expect(r.price).toBe(10000);
    expect(r.profit).toBe(4000);
    expect(r.withoutCosts).toBe(1);
    expect(r.soldWithoutCosts).toBe(8000);
    expect(salesWithoutCosts([noCosts, noCosts])).toHaveLength(1);
  });

  it('margen 0 si el precio es 0', () => {
    expect(calculateProfit([]).margin).toBe(0);
  });
});

describe('closedInMonth y profitSeries', () => {
  const now = t('2026-11-20T18:00:00Z');
  it('usa paidAt para pagadas y completedAt para instaladas, solo del mes actual', () => {
    const rows = [
      order({ paidAt: t('2026-11-10T10:00:00Z') }),
      order({ paidAt: t('2026-10-30T10:00:00Z') }),
      order({ status: ORDER_STATUS.INSTALLED, completedAt: t('2026-11-12T10:00:00Z') }),
      order({ status: ORDER_STATUS.INSTALLED, completedAt: null }),
    ];
    expect(closedInMonth(rows, now)).toHaveLength(2);
  });

  it('agrupa por día de venta y ordena', () => {
    const rows = [
      order({ approvedAt: t('2026-11-12T10:00:00Z') }),
      order({ approvedAt: t('2026-11-05T10:00:00Z') }),
      order({ approvedAt: t('2026-11-12T20:00:00Z') }),
    ];
    const series = profitSeries(rows);
    expect(series.map((s) => s.day)).toEqual(['2026-11-05', '2026-11-12']);
    expect(series[1].sold).toBe(20000);
  });
});

describe('financeBreakdown', () => {
  const rows = [
    { status: ORDER_STATUS.QUOTE_SENT, serviceType: SERVICE_TYPE.EQUIPMENT_SALE, quotedAmount: 5000, downPayment: 0 },
    { status: ORDER_STATUS.APPROVED, serviceType: SERVICE_TYPE.EQUIPMENT_SALE, quotedAmount: 20000, downPayment: 8000 },
    { status: ORDER_STATUS.PAID, serviceType: SERVICE_TYPE.MAINTENANCE, quotedAmount: 3000, downPayment: 3000 },
    { status: ORDER_STATUS.REJECTED, serviceType: SERVICE_TYPE.EQUIPMENT_SALE, quotedAmount: 9999, downPayment: 0 },
  ];
  it('el total sale de las mismas filas que el desglose', () => {
    const sold = financeBreakdown(rows, 'GLOBAL', 'SOLD');
    expect(sold.rows).toHaveLength(2);
    expect(sold.total).toBe(23000);
  });
  it('separa ventas de mantenimiento', () => {
    expect(financeBreakdown(rows, 'SALES', 'SOLD').total).toBe(20000);
    expect(financeBreakdown(rows, 'MAINTENANCE', 'SOLD').total).toBe(3000);
  });
  it('cotizado no incluye ventas ni rechazadas; cobrado suma anticipos', () => {
    expect(financeBreakdown(rows, 'GLOBAL', 'QUOTED').total).toBe(5000);
    expect(financeBreakdown(rows, 'GLOBAL', 'COLLECTED').total).toBe(11000);
  });
});

describe('stalledDays', () => {
  const now = t('2026-11-20T12:00:00Z');
  it('detenida al llegar al límite de su etapa', () => {
    const o = { status: ORDER_STATUS.NEW_CONTACT, createdAt: t('2026-11-01T00:00:00Z'), stageChangedAt: t('2026-11-18T12:00:00Z') };
    expect(stalledDays(o, now)).toBe(2);
    expect(stalledDays({ ...o, stageChangedAt: t('2026-11-19T12:00:00Z') }, now)).toBeNull();
  });
  it('etapas sin límite (cotización enviada, pagada) nunca se marcan', () => {
    expect(stalledDays({ status: ORDER_STATUS.QUOTE_SENT, createdAt: t('2025-01-01T00:00:00Z') }, now)).toBeNull();
    expect(stalledDays({ status: ORDER_STATUS.PAID, createdAt: t('2025-01-01T00:00:00Z') }, now)).toBeNull();
  });
  it('sin fecha de cambio usa la última actualización y luego la creación', () => {
    expect(stalledDays({ status: ORDER_STATUS.ON_ROUTE, createdAt: t('2026-11-01T00:00:00Z'), updatedAt: t('2026-11-10T12:00:00Z') }, now)).toBe(10);
    expect(stalledDays({ status: ORDER_STATUS.ON_ROUTE, createdAt: t('2026-11-01T12:00:00Z') }, now)).toBe(19);
  });
});

describe('comisión del vendedor', () => {
  it('4 % si el prospecto es propio, 3 % si lo aportó la empresa', () => {
    expect(calculateSellerCommission(10000, 'OWN')).toBe(400);
    expect(calculateSellerCommission(10000, 'COMPANY')).toBe(300);
  });
  it('redondea a centavos y tolera montos vacíos', () => {
    expect(calculateSellerCommission(1234.56, 'OWN')).toBe(49.38);
    expect(calculateSellerCommission(null, 'OWN')).toBe(0);
  });
});

import { rejectionBlock, stageTransitionBlock } from './order-transitions';
import { makeFolio } from './folio';

describe('matriz de transiciones por rol', () => {
  const S = ORDER_STATUS;
  it('Administración y Dirección mueven a cualquier etapa', () => {
    expect(stageTransitionBlock('ADMIN', S.NEW_CONTACT, S.PAID)).toBeNull();
    expect(stageTransitionBlock('DIRECTOR', S.PAID, S.CANCELLED)).toBeNull();
  });
  it('el vendedor avanza hasta Cotización enviada, rechaza y recupera; no pasa a Aprobada', () => {
    expect(stageTransitionBlock('SELLER', S.NEW_CONTACT, S.QUOTE_SENT)).toBeNull();
    expect(stageTransitionBlock('SELLER', S.QUOTE_SENT, S.REJECTED)).toBeNull();
    expect(stageTransitionBlock('SELLER', S.REJECTED, S.WAITING_QUOTE)).toBeNull();
    expect(stageTransitionBlock('SELLER', S.QUOTE_SENT, S.APPROVED)).toMatch(/Administración/);
    expect(stageTransitionBlock('SELLER', S.APPROVED, S.NEW_CONTACT)).toMatch(/Administración/);
    expect(stageTransitionBlock('SELLER', S.NEW_CONTACT, S.CANCELLED)).not.toBeNull();
  });
  it('el instalador solo pasa a En ruta o Instalada desde Aprobada/En ruta', () => {
    expect(stageTransitionBlock('INSTALLER', S.APPROVED, S.ON_ROUTE)).toBeNull();
    expect(stageTransitionBlock('INSTALLER', S.ON_ROUTE, S.INSTALLED)).toBeNull();
    expect(stageTransitionBlock('INSTALLER', S.ON_ROUTE, S.PAID)).not.toBeNull();
    expect(stageTransitionBlock('INSTALLER', S.NEW_CONTACT, S.ON_ROUTE)).not.toBeNull();
  });
});

describe('rechazo y folio', () => {
  it('Rechazada exige motivo y nota', () => {
    expect(rejectionBlock(ORDER_STATUS.REJECTED, 'PRICE', '')).not.toBeNull();
    expect(rejectionBlock(ORDER_STATUS.REJECTED, undefined, 'caro')).not.toBeNull();
    expect(rejectionBlock(ORDER_STATUS.REJECTED, 'PRICE', 'caro')).toBeNull();
    expect(rejectionBlock(ORDER_STATUS.QUOTE_SENT)).toBeNull();
  });
  it('el folio usa la fecha de Ciudad de México', () => {
    // 2026-11-30 03:00 UTC sigue siendo 29 de noviembre en México
    expect(makeFolio(new Date('2026-11-30T03:00:00Z'), () => 'ab12')).toBe('ORD-261129-ab12');
    expect(makeFolio(new Date('2026-11-30T12:00:00Z'), () => 'ab12')).toBe('ORD-261130-ab12');
  });
});
