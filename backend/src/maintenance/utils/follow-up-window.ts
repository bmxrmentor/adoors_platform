import { BUSINESS_TZ, startOfDay } from '../../dashboards/utils/zone';

/** Meses desde la instalación a partir de los cuales una orden entra al seguimiento. */
export const FOLLOW_UP_MONTHS = 5;

interface LocalDate { y: number; m: number; d: number }

/** Año-mes-día en la zona del negocio (nunca la del servidor ni la del dispositivo). */
const localDate = (date: Date, timeZone = BUSINESS_TZ): LocalDate => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(date).map((x) => [x.type, Number(x.value)]),
  );
  return { y: p.year, m: p.month, d: p.day };
};

const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Suma meses de calendario; si el día no existe en el mes destino cae en el último (31-ago + 6 = 28-feb). */
const addMonths = ({ y, m, d }: LocalDate, months: number): LocalDate => {
  const index = y * 12 + (m - 1) + months;
  const ny = Math.floor(index / 12);
  const nm = (index % 12) + 1;
  return { y: ny, m: nm, d: Math.min(d, daysInMonth(ny, nm)) };
};

const key = (l: LocalDate) => l.y * 10000 + l.m * 100 + l.d;

/** Meses COMPLETOS de calendario entre la instalación y hoy (en la zona del negocio). Nunca negativo. */
export const monthsSince = (installedAt: Date, now = new Date(), timeZone = BUSINESS_TZ): number => {
  const from = localDate(installedAt, timeZone);
  const today = localDate(now, timeZone);
  let months = (today.y - from.y) * 12 + (today.m - from.m);
  while (months > 0 && key(addMonths(from, months)) > key(today)) months--;
  return Math.max(0, months);
};

/** ¿Ya cumplió el plazo del seguimiento (5 meses cumplidos)? El día exacto cuenta. */
export const isDueForFollowUp = (installedAt: Date, now = new Date()): boolean => monthsSince(installedAt, now) >= FOLLOW_UP_MONTHS;

/** `YYYY-MM-DD` → instante de inicio de ese día en la zona del negocio; null si no es una fecha válida. */
export const parseSince = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const probe = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  if (probe.getUTCMonth() !== Number(m[2]) - 1) return null;
  return startOfDay(probe);
};
