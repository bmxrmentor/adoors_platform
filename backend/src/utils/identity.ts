/** `" Seba@X.com "` → `"seba@x.com"`. */
export const normalizeEmail = (email: string): string => String(email ?? '').trim().toLowerCase();

/** Nombre: sin espacios de más. */
export const normalizeName = (name: string): string =>
  String(name ?? '')
    .trim()
    .replace(/\s+/g, ' ');

/** Teléfono a E.164: quita espacios, guiones y paréntesis. `"+52 656 123 4567"` → `"+526561234567"`. */
export const normalizePhone = (phone?: string | null): string | null => {
  if (!phone) return null;
  const cleaned = String(phone).replace(/[\s\-().]/g, '');
  return cleaned || null;
};

export const E164_REGEX = /^\+[1-9]\d{7,14}$/;

/** 8–72 caracteres (límite de bcrypt), al menos una letra y un número. */
export const PASSWORD_REGEX = /^(?=.*[A-Za-zÁÉÍÓÚÜÑáéíóúüñ])(?=.*\d).{8,72}$/;
export const PASSWORD_MESSAGE = 'La contraseña debe tener de 8 a 72 caracteres, con al menos una letra y un número';

export const isValidTimezone = (tz: string): boolean => {
  if (!tz || typeof tz !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/** Fecha `YYYY-MM-DD` de "hoy" en una zona horaria. */
export const todayInTz = (timeZone: string, now = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
