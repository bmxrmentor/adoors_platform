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
