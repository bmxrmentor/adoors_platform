import { randomBytes } from 'crypto';

/** Folio `ORD-YYMMDD-XXXX` (4 hex). La fecha es la del negocio (Ciudad de México), no la del servidor. */
export const makeFolio = (now = new Date(), random: () => string = () => randomBytes(2).toString('hex')): string => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: '2-digit', month: '2-digit', day: '2-digit' })
    .formatToParts(now)
    .reduce<Record<string, string>>((acc, p) => ({ ...acc, [p.type]: p.value }), {});
  return `ORD-${parts.year}${parts.month}${parts.day}-${random()}`;
};
