import { MSG_PAYMENT_EXCEEDS, confirmBlock, pendingBalance } from './payment-rules';

describe('abonos', () => {
  it('saldo pendiente = cotizado − anticipo, nunca negativo', () => {
    expect(pendingBalance(10000, 2500)).toBe(7500);
    expect(pendingBalance(10000, 12000)).toBe(0);
    expect(pendingBalance(null, 0)).toBe(0);
  });

  it('no deja confirmar un abono que pasa del monto cotizado', () => {
    expect(confirmBlock(7500, 10000, 2500)).toBeNull();
    expect(confirmBlock(7500.01, 10000, 2500)).toBe(MSG_PAYMENT_EXCEEDS);
  });

  it('sin monto cotizado todavía no hay tope', () => {
    expect(confirmBlock(5000, null, 0)).toBeNull();
    expect(confirmBlock(5000, 0, 0)).toBeNull();
  });
});
