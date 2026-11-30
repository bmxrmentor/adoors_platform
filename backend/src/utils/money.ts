/** Montos en MXN con 2 decimales. Todo el cálculo se hace en centavos enteros (sin errores de coma flotante). */
export const toCents = (value: unknown): number => {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

export const fromCents = (cents: number): number => cents / 100;

/** Redondea a 2 decimales. */
export const roundMoney = (value: unknown): number => fromCents(toCents(value));

/** Suma exacta de montos. */
export const sumMoney = (values: unknown[]): number => fromCents(values.reduce<number>((t, v) => t + toCents(v), 0));

/** `numeric` de Postgres llega como string; el transformer lo vuelve número. */
export const DecimalNumberTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) => (value === null || value === undefined ? null : Number(value)),
};
