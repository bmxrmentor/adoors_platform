import { fromCents, sumMoney, toCents } from '../../utils/money';

/** Saldo pendiente = max(0, monto − anticipo), en centavos exactos. `null` si la orden no tiene monto. */
export const balanceOf = (quoted: number | null | undefined, downPayment: number | null | undefined): number | null =>
  quoted === null || quoted === undefined ? null : fromCents(Math.max(0, toCents(quoted) - toCents(downPayment)));

/** Totales de Cobranza: salen de las MISMAS filas que se listan (la cifra y la tabla nunca difieren). */
export const collectionTotals = (rows: Array<{ quotedAmount: number | null; downPayment: number; balance: number | null }>) => ({
  quoted: sumMoney(rows.map((r) => r.quotedAmount)),
  downPayment: sumMoney(rows.map((r) => r.downPayment)),
  balance: sumMoney(rows.map((r) => r.balance)),
});

export type CommissionState = 'IN_PROGRESS' | 'PENDING' | 'PAID' | 'NONE';

/**
 * Estado de la comisión de una orden:
 *  - PENDING: la orden ya se cobró (PAGADA) y la comisión aún no se paga al vendedor;
 *  - PAID: Administración ya la marcó como pagada;
 *  - IN_PROGRESS: la venta sigue en proceso (la comisión se devenga al cobrar);
 *  - NONE: no hay comisión que pagar (garantía o monto $0): nunca queda "pendiente".
 */
export const commissionState = (status: string, commissionPaid: boolean, amount = 1): CommissionState =>
  amount === 0 ? 'NONE' : commissionPaid ? 'PAID' : status === 'PAID' ? 'PENDING' : 'IN_PROGRESS';
