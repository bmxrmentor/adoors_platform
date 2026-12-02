/** Sin caracteres que se confunden al dictarlos o leerlos (0/O, 1/l/I). */
const LETTERS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';

const pick = (chars: string): string => chars[crypto.getRandomValues(new Uint32Array(1))[0] % chars.length];

/**
 * Contraseña legible para dársela a alguien de viva voz o por mensaje: letras y números sin ambigüedades, con al
 * menos una letra y un número (la regla del servidor: 8 a 72). Usa `crypto.getRandomValues`.
 */
export function generatePassword(length = 10): string {
  const size = Math.max(8, length);
  const chars = [pick(LETTERS), pick(DIGITS), ...Array.from({ length: size - 2 }, () => pick(LETTERS + DIGITS))];
  // Mezcla (Fisher–Yates) para que la letra y el número obligatorios no queden siempre al inicio
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
