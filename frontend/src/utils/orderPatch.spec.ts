import { describe, expect, it } from 'vitest';
import type { Order } from '@/api/orders';
import { buildPatch, formFromOrder } from './orderPatch';

const order = (over: Partial<Order> = {}): Order => ({
  id: 'o1', folio: 'ORD-261129-ab12', status: 'NEW_CONTACT',
  client: { id: 'c1', businessName: 'Bodegas', phone: null, email: null, address: null },
  requiredService: 'Puerta 4x3', serviceType: 'EQUIPMENT_SALE', scheduledAt: null, arrivedAt: null, isWarranty: false,
  stageChangedAt: null, createdAt: '2026-11-29T10:00:00Z', updatedAt: '2026-11-29T10:00:00Z',
  seller: { id: 's1', fullName: 'Marcia', phone: null }, installer: null, quotedAmount: 1000, downPayment: 0, balance: 1000,
  sellerCommission: null, commissionPaid: false, isMerik: false, notes: null, ...over,
});

describe('buildPatch', () => {
  it('sin cambios no manda nada', () => {
    const o = order();
    expect(buildPatch(o, formFromOrder(o), true)).toEqual({});
    expect(buildPatch(o, formFromOrder(o), false)).toEqual({});
  });

  it('manda solo lo que cambió', () => {
    const o = order();
    const f = formFromOrder(o);
    f.notes = '  Visita el lunes ';
    f.quotedAmount = '1500.5';
    expect(buildPatch(o, f, true)).toEqual({ notes: 'Visita el lunes', quotedAmount: 1500.5 });
  });

  it('un vendedor nunca manda campos de administración, aunque los toque', () => {
    const o = order();
    const f = formFromOrder(o);
    f.quotedAmount = '1';
    f.installerId = 'i1';
    f.isMerik = true;
    expect(buildPatch(o, f, false)).toEqual({ isMerik: true });
  });

  it('vaciar el monto lo manda como null; asignar y quitar instalador', () => {
    const o = order();
    const f = formFromOrder(o);
    f.quotedAmount = '';
    f.installerId = 'i1';
    expect(buildPatch(o, f, true)).toEqual({ quotedAmount: null, installerId: 'i1' });
    const g = formFromOrder(order({ installer: { id: 'i1', fullName: 'Jorge', phone: null } }));
    g.installerId = '';
    expect(buildPatch(order({ installer: { id: 'i1', fullName: 'Jorge', phone: null } }), g, true)).toEqual({ installerId: null });
  });
});
