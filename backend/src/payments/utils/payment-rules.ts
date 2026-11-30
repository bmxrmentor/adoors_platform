import { toCents } from '../../utils/money';

export const MSG_PAYMENT_EXCEEDS =
  'El abono supera el saldo pendiente de la orden. Revisa el monto o el costo total.';

/** Saldo pendiente de la orden (nunca negativo). Sin monto cotizado, no hay saldo que validar. */
export const pendingBalance = (quoted: number | null, downPayment: number | null): number =>
  Math.max(0, (toCents(quoted) - toCents(downPayment)) / 100);

/**
 * Regla de `revisar_abono`: al confirmar, el anticipo acumulado no puede pasar del monto cotizado
 * (si ya hay monto). Devuelve el mensaje o `null` si se puede confirmar.
 */
export const confirmBlock = (amount: number, quoted: number | null, downPayment: number | null): string | null => {
  if (toCents(quoted) > 0 && toCents(downPayment) + toCents(amount) > toCents(quoted)) {
    return MSG_PAYMENT_EXCEEDS;
  }
  return null;
};
