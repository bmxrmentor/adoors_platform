import { describe, expect, it } from 'vitest';
import { generatePassword } from './password';
import { toE164Mx } from './phone';

describe('generatePassword', () => {
  it('cumple la regla del servidor (8–72, con letra y número) y no usa caracteres ambiguos', () => {
    for (let i = 0; i < 200; i++) {
      const p = generatePassword();
      expect(p).toHaveLength(10);
      expect(p).toMatch(/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/);
      expect(p).not.toMatch(/[0OIl1]/);
    }
  });

  it('respeta el largo pedido y nunca baja de 8', () => {
    expect(generatePassword(14)).toHaveLength(14);
    expect(generatePassword(3)).toHaveLength(8);
  });

  it('no repite: dos contraseñas seguidas son distintas', () => {
    expect(new Set(Array.from({ length: 50 }, () => generatePassword())).size).toBe(50);
  });
});

describe('toE164Mx', () => {
  it('10 dígitos → +52, con espacios, guiones o paréntesis', () => {
    expect(toE164Mx('614 123 4567')).toBe('+526141234567');
    expect(toE164Mx('(614) 123-4567')).toBe('+526141234567');
    expect(toE164Mx('6141234567')).toBe('+526141234567');
  });
  it('respeta el + y otros países; 52 + 10 dígitos le pone el +', () => {
    expect(toE164Mx('+52 614 123 4567')).toBe('+526141234567');
    expect(toE164Mx('+1 915 555 0100')).toBe('+19155550100');
    expect(toE164Mx('526141234567')).toBe('+526141234567');
  });
  it('vacío → vacío; lo raro se manda tal cual para que el servidor lo explique', () => {
    expect(toE164Mx('')).toBe('');
    expect(toE164Mx(null)).toBe('');
    expect(toE164Mx('12345')).toBe('12345');
  });
});
