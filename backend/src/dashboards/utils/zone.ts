/**
 * Periodos en la zona del negocio (America/Mexico_City), nunca la del servidor ni la del dispositivo:
 * "hoy", "este mes" y el rango del selector se miden igual para todos.
 */
export const BUSINESS_TZ = 'America/Mexico_City';

interface Parts { y: number; m: number; d: number; h: number; mi: number; s: number }

const partsOf = (date: Date, timeZone: string): Parts => {
  const f = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, Number(x.value)]));
  return { y: p.year, m: p.month, d: p.day, h: p.hour, mi: p.minute, s: p.second };
};

/** Desfase (ms) de la zona respecto a UTC en ese instante. */
const offsetMs = (date: Date, timeZone: string): number => {
  const p = partsOf(date, timeZone);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(date.getTime() / 1000) * 1000;
};

/** El instante UTC en que, en la zona, la hora de pared es y-m-d 00:00:00. */
const localMidnight = (y: number, m: number, d: number, timeZone: string): Date => {
  const guess = Date.UTC(y, m - 1, d, 0, 0, 0);
  let t = guess - offsetMs(new Date(guess), timeZone);
  t = guess - offsetMs(new Date(t), timeZone); // segunda pasada: cubre cambios de horario
  return new Date(t);
};

export const startOfDay = (date: Date, timeZone = BUSINESS_TZ): Date => {
  const p = partsOf(date, timeZone);
  return localMidnight(p.y, p.m, p.d, timeZone);
};

export const endOfDay = (date: Date, timeZone = BUSINESS_TZ): Date => {
  const p = partsOf(date, timeZone);
  const next = new Date(Date.UTC(p.y, p.m - 1, p.d + 1));
  return new Date(localMidnight(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), timeZone).getTime() - 1);
};

export const startOfMonth = (date: Date, timeZone = BUSINESS_TZ): Date => {
  const p = partsOf(date, timeZone);
  return localMidnight(p.y, p.m, 1, timeZone);
};

export interface Period { from: Date; to: Date }

/** `YYYY-MM-DD` → día completo en la zona. `null` si no es una fecha válida. */
export const dayRange = (value: string, timeZone = BUSINESS_TZ): Period | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const probe = new Date(Date.UTC(y, mo - 1, d, 12));
  if (probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null; // 2026-02-31
  return { from: localMidnight(y, mo, d, timeZone), to: endOfDay(probe, timeZone) };
};

export const todayPeriod = (now = new Date()): Period => ({ from: startOfDay(now), to: endOfDay(now) });
/** Del día 1 del mes en curso hasta el final de hoy. */
export const monthToDatePeriod = (now = new Date()): Period => ({ from: startOfMonth(now), to: endOfDay(now) });

/** Rango pedido por el selector. Sin rango: el mes en curso. Devuelve el mensaje de error o el periodo. */
export const resolvePeriod = (from?: string, to?: string, now = new Date()): Period | string => {
  if (!from && !to) return monthToDatePeriod(now);
  const a = dayRange(from ?? to!);
  const b = dayRange(to ?? from!);
  if (!a || !b) return 'Las fechas deben tener el formato AAAA-MM-DD';
  if (a.from > b.to) return 'La fecha inicial no puede ser posterior a la final';
  return { from: a.from, to: b.to };
};

export const inPeriod = (date: Date | null | undefined, period: Period): boolean =>
  !!date && date.getTime() >= period.from.getTime() && date.getTime() <= period.to.getTime();

export const isInMonthOf = (date: Date | null | undefined, now: Date, timeZone = BUSINESS_TZ): boolean =>
  !!date && inPeriod(date, { from: startOfMonth(now, timeZone), to: endOfDay(now, timeZone) });

/** Fecha de pared `YYYY-MM-DD` de ese instante en la zona del negocio. */
export const businessDate = (date: Date, timeZone = BUSINESS_TZ): string => {
  const p = partsOf(date, timeZone);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
};

const isoOf = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Semana de ventas: del lunes 00:00 al lunes siguiente 00:00 (excluido), en la zona del negocio. */
export interface Week { from: Date; to: Date; monday: string; sunday: string }

/** Semana que contiene el día `YYYY-MM-DD` (o la de hoy). `null` si el día no es válido. */
export const weekOf = (day?: string, now = new Date(), timeZone = BUSINESS_TZ): Week | null => {
  const value = day ?? businessDate(now, timeZone);
  if (!dayRange(value, timeZone)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const noon = Date.UTC(y, m - 1, d, 12);
  const back = (new Date(noon).getUTCDay() + 6) % 7; // lunes = 0
  const monday = isoOf(noon - back * 86_400_000);
  const nextMonday = isoOf(noon + (7 - back) * 86_400_000);
  return {
    from: dayRange(monday, timeZone)!.from,
    to: dayRange(nextMonday, timeZone)!.from,
    monday,
    sunday: isoOf(noon + (6 - back) * 86_400_000),
  };
};
