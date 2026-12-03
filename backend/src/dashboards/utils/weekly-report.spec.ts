import { ORDER_STATUS, PROSPECT_CHANNEL, REJECTION_REASON, SERVICE_TYPE } from '../../constants/orders';
import { bySeller, daysWithoutContact, hasActivity, lossReasons, quoteDate, ReportOrder, weeklyMetrics } from './weekly-report';
import { weekOf } from './zone';

const at = (iso: string) => new Date(iso);
let n = 0;
const order = (o: Partial<ReportOrder> = {}): ReportOrder => ({
  id: `o${++n}`,
  sellerId: 'ana',
  status: ORDER_STATUS.NEW_CONTACT,
  serviceType: SERVICE_TYPE.EQUIPMENT_SALE,
  quotedAmount: null,
  rejectionReason: null,
  prospectChannel: PROSPECT_CHANNEL.OWN,
  createdAt: at('2026-11-01T18:00:00Z'),
  ...o,
});

// Semana del lunes 23 al domingo 29 de noviembre de 2026 (México = UTC-6)
const W = weekOf('2026-11-25')!;
const NOW = at('2026-11-27T18:00:00Z');

describe('weekOf (semana de lunes a lunes en hora de México)', () => {
  it('cualquier día cae en su semana de lunes 00:00 a lunes 00:00', () => {
    expect(W.monday).toBe('2026-11-23');
    expect(W.sunday).toBe('2026-11-29');
    expect(W.from.toISOString()).toBe('2026-11-23T06:00:00.000Z');
    expect(W.to.toISOString()).toBe('2026-11-30T06:00:00.000Z');
    expect(weekOf('2026-11-23')!.monday).toBe('2026-11-23'); // el lunes es su propio inicio
    expect(weekOf('2026-11-29')!.monday).toBe('2026-11-23'); // el domingo cierra la semana
  });

  it('sin día usa hoy en México (el domingo 23:30 en México ya es lunes en UTC)', () => {
    expect(weekOf(undefined, at('2026-11-30T05:30:00Z'))!.monday).toBe('2026-11-23');
  });

  it('día inválido → null', () => {
    expect(weekOf('2026-02-31')).toBeNull();
    expect(weekOf('ayer')).toBeNull();
  });
});

describe('weeklyMetrics', () => {
  it('prospectos nuevos: alta dentro de la semana (bordes exactos) y sin canceladas', () => {
    const inside = order({ createdAt: at('2026-11-23T06:00:00Z') });
    const lastMs = order({ createdAt: at('2026-11-30T05:59:59.999Z') });
    const nextMonday = order({ createdAt: at('2026-11-30T06:00:00Z') });
    const sundayBefore = order({ createdAt: at('2026-11-23T05:59:59Z') });
    const cancelled = order({ createdAt: at('2026-11-24T18:00:00Z'), status: ORDER_STATUS.CANCELLED });
    const m = weeklyMetrics([inside, lastMs, nextMonday, sundayBefore, cancelled], W, NOW);
    expect(m.newProspects.map((o) => o.id)).toEqual([inside.id, lastMs.id]);
  });

  it('cotizaciones enviadas: fecha de cotización o, si se saltó, la de aprobación', () => {
    const sent = order({ status: ORDER_STATUS.QUOTE_SENT, quoteSentAt: at('2026-11-24T18:00:00Z'), quotedAmount: 1000.1 });
    const skipped = order({ status: ORDER_STATUS.APPROVED, approvedAt: at('2026-11-25T18:00:00Z'), quotedAmount: 500.2 });
    const early = order({ status: ORDER_STATUS.NEW_CONTACT, approvedAt: at('2026-11-25T18:00:00Z') });
    expect(quoteDate(early)).toBeNull();
    const m = weeklyMetrics([sent, skipped, early], W, NOW);
    expect(m.quotesSent.map((o) => o.id)).toEqual([sent.id, skipped.id]);
    expect(m.quotedAmount).toBe(1500.3);
  });

  it('cerrados: aprobada en la semana y que no esté rechazada ni cancelada', () => {
    const won = order({ status: ORDER_STATUS.PAID, approvedAt: at('2026-11-26T18:00:00Z'), quotedAmount: 2000 });
    const rejected = order({ status: ORDER_STATUS.REJECTED, approvedAt: at('2026-11-26T18:00:00Z'), quotedAmount: 900 });
    const before = order({ status: ORDER_STATUS.APPROVED, approvedAt: at('2026-11-20T18:00:00Z'), quotedAmount: 900 });
    const m = weeklyMetrics([won, rejected, before], W, NOW);
    expect(m.closed.map((o) => o.id)).toEqual([won.id]);
    expect(m.closedAmount).toBe(2000);
  });

  it('perdidos: rechazadas cuyo cambio de etapa cae en la semana, agrupadas por motivo', () => {
    const a = order({ status: ORDER_STATUS.REJECTED, stageChangedAt: at('2026-11-24T18:00:00Z'), rejectionReason: REJECTION_REASON.PRICE });
    const b = order({ status: ORDER_STATUS.REJECTED, stageChangedAt: at('2026-11-25T18:00:00Z'), rejectionReason: REJECTION_REASON.PRICE });
    const c = order({ status: ORDER_STATUS.REJECTED, updatedAt: at('2026-11-25T18:00:00Z') });
    const old = order({ status: ORDER_STATUS.REJECTED, stageChangedAt: at('2026-11-10T18:00:00Z'), updatedAt: at('2026-11-25T18:00:00Z') });
    const m = weeklyMetrics([a, b, c, old], W, NOW);
    expect(m.lost.map((o) => o.id)).toEqual([a.id, b.id, c.id]);
    expect(lossReasons(m.lost).map((r) => [r.reason, r.orders.length])).toEqual([[REJECTION_REASON.PRICE, 2], [null, 1]]);
  });

  it('en seguimiento y por cerrar son la foto de hoy, no de la semana', () => {
    const newOld = order({ createdAt: at('2026-01-05T18:00:00Z') });
    const waiting = order({ status: ORDER_STATUS.WAITING_QUOTE });
    const quoted = order({ status: ORDER_STATUS.QUOTE_SENT, quotedAmount: 750.5 });
    const m = weeklyMetrics([newOld, waiting, quoted], W, NOW);
    expect(m.following.map((o) => o.id)).toEqual([newOld.id, waiting.id]);
    expect(m.toClose.map((o) => o.id)).toEqual([quoted.id]);
    expect(m.toCloseAmount).toBe(750.5);
  });

  it('sin contacto: activas con MÁS de 7 días desde el último contacto (7 no, 8 sí)', () => {
    const seven = order({ lastContactAt: at('2026-11-20T18:00:00Z') });
    const eight = order({ lastContactAt: at('2026-11-19T18:00:00Z') });
    const viaStage = order({ status: ORDER_STATUS.QUOTE_SENT, stageChangedAt: at('2026-11-01T18:00:00Z') });
    const closedOld = order({ status: ORDER_STATUS.PAID, lastContactAt: at('2026-01-01T18:00:00Z') });
    expect(daysWithoutContact(seven, NOW)).toBe(7);
    const m = weeklyMetrics([seven, eight, viaStage, closedOld], W, NOW);
    expect(m.withoutContact.map((o) => o.id)).toEqual([eight.id, viaStage.id]);
  });

  it('sin canal: solo las activas', () => {
    const active = order({ prospectChannel: null });
    const closedNoChannel = order({ status: ORDER_STATUS.APPROVED, prospectChannel: null });
    expect(weeklyMetrics([active, closedNoChannel], W, NOW).withoutChannel.map((o) => o.id)).toEqual([active.id]);
  });

  it('excluye los mantenimientos de todo', () => {
    const m = weeklyMetrics([order({ serviceType: SERVICE_TYPE.MAINTENANCE, createdAt: at('2026-11-24T18:00:00Z'), prospectChannel: null })], W, NOW);
    expect(hasActivity(m)).toBe(false);
    expect(m.withoutChannel).toHaveLength(0);
  });
});

describe('bySeller', () => {
  it('agrupa por vendedor, con "sin vendedor" aparte y sin mantenimientos', () => {
    const groups = bySeller(
      [
        order({ sellerId: 'ana', createdAt: at('2026-11-24T18:00:00Z') }),
        order({ sellerId: 'ana', status: ORDER_STATUS.QUOTE_SENT }),
        order({ sellerId: 'luis', status: ORDER_STATUS.APPROVED, approvedAt: at('2026-11-25T18:00:00Z'), quotedAmount: 10 }),
        order({ sellerId: null }),
        order({ sellerId: 'solo-mantenimiento', serviceType: SERVICE_TYPE.MAINTENANCE }),
      ],
      W,
      NOW,
    );
    expect([...groups.keys()]).toEqual(['ana', 'luis', null]);
    expect(groups.get('ana')!.newProspects).toHaveLength(1);
    expect(groups.get('ana')!.toClose).toHaveLength(1);
    expect(groups.get('luis')!.closedAmount).toBe(10);
    expect(groups.get(null)!.following).toHaveLength(1);
  });
});
