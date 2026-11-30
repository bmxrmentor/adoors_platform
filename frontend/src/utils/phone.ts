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
