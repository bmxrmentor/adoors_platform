import { ORDER_STATUS } from '../../constants/orders';
import { followUpDays, needsPaymentConfirmation } from './card-alerts';

const now = new Date('2026-12-03T18:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

describe('followUpDays (Requiere seguimiento)', () => {
  const quote = (changed: Date | null, extra = {}) => ({ status: ORDER_STATUS.QUOTE_SENT, createdAt: daysAgo(30), stageChangedAt: changed, ...extra });

  it('a los 3 días en Cotización enviada pide seguimiento; a los 2 todavía no', () => {
    expect(followUpDays(quote(daysAgo(2.9)), now)).toBeNull();
    expect(followUpDays(quote(daysAgo(3)), now)).toBe(3);
    expect(followUpDays(quote(daysAgo(10)), now)).toBe(10);
  });
  it('solo en Cotización enviada', () => {
    for (const status of [ORDER_STATUS.NEW_CONTACT, ORDER_STATUS.WAITING_QUOTE, ORDER_STATUS.APPROVED, ORDER_STATUS.REJECTED, ORDER_STATUS.PAID]) {
      expect(followUpDays({ status, createdAt: daysAgo(30), stageChangedAt: daysAgo(20) }, now)).toBeNull();
    }
  });
  it('sin fecha de etapa (migradas) cuenta desde la última actualización y si no, desde la alta', () => {
    expect(followUpDays(quote(null, { updatedAt: daysAgo(5) }), now)).toBe(5);
    expect(followUpDays({ status: ORDER_STATUS.QUOTE_SENT, createdAt: daysAgo(4), stageChangedAt: null, updatedAt: null }, now)).toBe(4);
  });
  it('un "Registré contacto" posterior a la etapa reinicia la cuenta; uno anterior no cuenta', () => {
    expect(followUpDays(quote(daysAgo(10), { lastContactAt: daysAgo(1) }), now)).toBeNull();
    expect(followUpDays(quote(daysAgo(10), { lastContactAt: daysAgo(4) }), now)).toBe(4);
    expect(followUpDays(quote(daysAgo(5), { lastContactAt: daysAgo(20) }), now)).toBe(5);
  });
});

describe('needsPaymentConfirmation (Confirmar Pago)', () => {
  const o = (status: ORDER_STATUS, quotedAmount: number | null, downPayment: number | null) => ({ status, quotedAmount, downPayment });

  it('instalada o por cobrar con saldo → sí', () => {
    expect(needsPaymentConfirmation(o(ORDER_STATUS.INSTALLED, 9300, 4000))).toBe(true);
    expect(needsPaymentConfirmation(o(ORDER_STATUS.TO_COLLECT, 9300, 0))).toBe(true);
    expect(needsPaymentConfirmation(o(ORDER_STATUS.INSTALLED, 9300, null))).toBe(true);
  });
  it('cubierto exacto (en centavos), sin monto o en otra etapa → no', () => {
    expect(needsPaymentConfirmation(o(ORDER_STATUS.INSTALLED, 9300.1, 9300.1))).toBe(false);
    expect(needsPaymentConfirmation(o(ORDER_STATUS.INSTALLED, 0.1 + 0.2, 0.3))).toBe(false); // sin errores de flotantes
    expect(needsPaymentConfirmation(o(ORDER_STATUS.INSTALLED, 0, 0))).toBe(false);
    expect(needsPaymentConfirmation(o(ORDER_STATUS.INSTALLED, null, 0))).toBe(false);
    expect(needsPaymentConfirmation(o(ORDER_STATUS.APPROVED, 9300, 0))).toBe(false);
    expect(needsPaymentConfirmation(o(ORDER_STATUS.PAID, 9300, 0))).toBe(false);
  });
});
