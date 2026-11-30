/** Todo el formato de montos y fechas sale de aquí. El front nunca calcula: solo muestra. */
const TZ = 'America/Mexico_City';

const MXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
export const formatMXN = (value: number | string | null | undefined): string => MXN.format(Number(value ?? 0));

const DATE = new Intl.DateTimeFormat('es-MX', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
const DATE_TIME = new Intl.DateTimeFormat('es-MX', {
  timeZone: TZ,
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export const formatDate = (iso: string | Date | null | undefined): string => (iso ? DATE.format(new Date(iso)) : '—');
export const formatDateTime = (iso: string | Date | null | undefined): string =>
  iso ? DATE_TIME.format(new Date(iso)) : '—';

const RTF = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

/** "hace 3 h" para fechas recientes (< 7 días); si no, la fecha. La completa va en `title`. */
export const formatRelative = (iso: string | Date | null | undefined, now = new Date()): string => {
  if (!iso) return '—';
  const diff = new Date(iso).getTime() - now.getTime();
  const min = Math.round(diff / 60_000);
  if (Math.abs(min) < 60) return RTF.format(min, 'minute');
  const hours = Math.round(min / 60);
  if (Math.abs(hours) < 24) return RTF.format(hours, 'hour');
  const days = Math.round(hours / 24);
  return Math.abs(days) < 7 ? RTF.format(days, 'day') : formatDate(iso);
};

export const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** <input type="datetime-local"> ↔ ISO. Solo conversión de formato: la hora se guarda tal cual la capturó la persona. */
export const toLocalInput = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fromLocalInput = (value: string): string | null => (value ? new Date(value).toISOString() : null);

/** "2 h 5 min" para duraciones; "—" si no hay dato. */
export const formatDuration = (ms: number | null | undefined): string => {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) return '—';
  const min = Math.round(ms / 60_000);
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
};

/** Tamaño de archivo legible: 850 KB, 2.4 MB. */
export const formatBytes = (bytes: number | null | undefined): string => {
  if (!bytes || bytes < 0) return '—';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const TIME = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
export const formatTime = (iso: string | Date | null | undefined): string => (iso ? TIME.format(new Date(iso)) : '—');
