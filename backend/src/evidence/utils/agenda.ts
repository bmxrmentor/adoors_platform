import { endOfDay, startOfDay } from '../../dashboards/utils/zone';

/** Dónde cae una instalación respecto a hoy, en la zona del negocio. El front solo pone el texto ("Hoy · 10:00"). */
export type ScheduleBucket = 'LATE' | 'TODAY' | 'TOMORROW' | 'LATER' | 'UNSCHEDULED';

export const scheduleBucket = (scheduledAt: Date | null | undefined, now = new Date()): ScheduleBucket => {
  if (!scheduledAt) return 'UNSCHEDULED';
  const t = scheduledAt.getTime();
  const todayStart = startOfDay(now).getTime();
  const todayEnd = endOfDay(now).getTime();
  if (t < todayStart) return 'LATE';
  if (t <= todayEnd) return 'TODAY';
  if (t <= endOfDay(new Date(todayEnd + 1)).getTime()) return 'TOMORROW';
  return 'LATER';
};

/** Una asignación es "nueva" mientras tenga menos de 48 h y el instalador no haya llegado. */
export const NEW_ASSIGNMENT_HOURS = 48;

export const isNewAssignment = (assignedAt: Date | null | undefined, arrivedAt: Date | null | undefined, now = new Date()): boolean => {
  if (!assignedAt || arrivedAt) return false;
  const age = now.getTime() - assignedAt.getTime();
  return age >= 0 && age < NEW_ASSIGNMENT_HOURS * 3_600_000;
};

/**
 * Las asignaciones nuevas van primero (la más reciente arriba); el resto conserva el orden con que llegó
 * (por fecha programada, las sin fecha al final). Estable: no reordena lo que no es nuevo.
 */
export const sortAgenda = <T extends { isNew: boolean; assignedAt: Date | null }>(items: T[]): T[] => {
  const fresh = items.filter((i) => i.isNew).sort((a, b) => (b.assignedAt?.getTime() ?? 0) - (a.assignedAt?.getTime() ?? 0));
  return [...fresh, ...items.filter((i) => !i.isNew)];
};
