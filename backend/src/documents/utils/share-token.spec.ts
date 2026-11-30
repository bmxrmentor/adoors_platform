import { SHARE_DEFAULT_DAYS, hashShareToken, looksLikeShareToken, newShareToken, shareExpiry } from './share-token';

describe('token del enlace de cotización', () => {
  it('es de 256 bits, distinto cada vez y con forma reconocible', () => {
    const a = newShareToken();
    expect(a).toHaveLength(43);
    expect(looksLikeShareToken(a)).toBe(true);
    expect(newShareToken()).not.toBe(a);
  });
  it('descarta lo que no tiene forma de token', () => {
    for (const t of ['', 'abc', 'x'.repeat(44), `${'a'.repeat(42)}!`, '../etc/passwd']) expect(looksLikeShareToken(t)).toBe(false);
  });
  it('el hash es SHA-256 estable y no contiene el token', () => {
    const t = newShareToken();
    expect(hashShareToken(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashShareToken(t)).toBe(hashShareToken(t));
    expect(hashShareToken(t)).not.toContain(t);
  });
  it('vence a los 30 días por defecto', () => {
    const now = new Date('2026-12-01T12:00:00Z');
    expect(SHARE_DEFAULT_DAYS).toBe(30);
    expect(shareExpiry(undefined, now).toISOString()).toBe('2026-12-31T12:00:00.000Z');
    expect(shareExpiry(7, now).toISOString()).toBe('2026-12-08T12:00:00.000Z');
  });
});
