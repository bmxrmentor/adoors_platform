import { balanceOf, collectionTotals, commissionState } from './collection-math';

describe('saldo pendiente', () => {
  it('monto − anticipo en centavos exactos, nunca negativo', () => {
    expect(balanceOf(10000, 2500)).toBe(7500);
    expect(balanceOf(0.3, 0.1)).toBe(0.2); // sin errores de coma flotante
    expect(balanceOf(100, 150)).toBe(0); // anticipo mayor: saldo 0, no negativo
  });
  it('sin monto cotizado el saldo es null (la vista muestra "Sin monto")', () => {
    expect(balanceOf(null, 500)).toBeNull();
    expect(balanceOf(undefined, 0)).toBeNull();
  });
});

describe('totales de Cobranza', () => {
  it('salen de las mismas filas que se listan', () => {
    const rows = [
      { quotedAmount: 10000.1, downPayment: 2500.05, balance: balanceOf(10000.1, 2500.05) },
      { quotedAmount: 5000.2, downPayment: 0, balance: balanceOf(5000.2, 0) },
      { quotedAmount: null, downPayment: 100, balance: null },
    ];
    expect(collectionTotals(rows)).toEqual({ quoted: 15000.3, downPayment: 2600.05, balance: 12500.25 });
  });
  it('sin filas todo en cero', () => {
    expect(collectionTotals([])).toEqual({ quoted: 0, downPayment: 0, balance: 0 });
  });
});

describe('estado de la comisión', () => {
  it('pendiente solo cuando la orden ya está pagada y la comisión no', () => {
    expect(commissionState('PAID', false)).toBe('PENDING');
    expect(commissionState('PAID', true)).toBe('PAID');
    expect(commissionState('INSTALLED', false)).toBe('IN_PROGRESS');
    expect(commissionState('APPROVED', false)).toBe('IN_PROGRESS');
    expect(commissionState('PAID', false, 0)).toBe('NONE'); // garantía o monto $0: nada que pagar
    expect(commissionState('PAID', false, 800)).toBe('PENDING');
  });
});
