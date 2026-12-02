/**
 * Normaliza un teléfono mexicano a 10 dígitos para armar enlaces tel: y wa.me.
 * Acepta espacios, guiones, +52 y, si hay dos números capturados, usa el último.
 * Devuelve null si no hay al menos 10 dígitos.
 */
export function phoneMx(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  return digits.replace(/^52(?=\d{10}$)/, '').slice(-10);
}

export const callLink = (ten: string) => `tel:+52${ten}`;
export const whatsappLink = (ten: string) => `https://wa.me/52${ten}`;

/**
 * Teléfono a formato internacional (E.164) para mandarlo al servidor: `614 123 4567` → `+526141234567`.
 * Acepta espacios, guiones y paréntesis; con `+` respeta el país; con 10 dígitos asume México; con `52` + 10
 * dígitos le pone el `+`. Lo demás se manda tal cual y el servidor responde con un mensaje claro. Vacío → ''.
 */
export function toE164Mx(phone: string | null | undefined): string {
  const raw = (phone ?? '').trim();
  if (!raw) return '';
  const cleaned = raw.replace(/[\s\-().]/g, '');
  if (cleaned.startsWith('+')) return cleaned;
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10) return `+52${digits}`;
  if (digits.length === 12 && digits.startsWith('52')) return `+${digits}`;
  return cleaned;
}
