import { CLEAN_LOCK, LOCK_MINUTES, MAX_FAILED_ATTEMPTS, isLocked, lockMessage, registerFailure } from './lockout';

const now = new Date('2026-11-05T20:00:00Z');

describe('lockout', () => {
  it('cuenta los fallos sin bloquear antes del 5º', () => {
    let s = { ...CLEAN_LOCK };
    for (let i = 1; i < MAX_FAILED_ATTEMPTS; i++) {
      s = registerFailure(s, now);
      expect(s.failedAttempts).toBe(i);
      expect(isLocked(s, now)).toBe(false);
    }
  });

  it('el 5º fallo bloquea 15 min y reinicia el contador', () => {
    const s = registerFailure({ failedAttempts: 4, lockedUntil: null, lockCount: 0 }, now);
    expect(s.failedAttempts).toBe(0);
    expect(s.lockCount).toBe(1);
    expect(s.lockedUntil.getTime() - now.getTime()).toBe(15 * 60_000);
    expect(isLocked(s, now)).toBe(true);
  });

  it('cada bloqueo seguido dura más: 15 min → 1 h → 24 h → 24 h', () => {
    const minutes = [0, 1, 2, 3].map((level) => {
      const s = registerFailure({ failedAttempts: 4, lockedUntil: null, lockCount: level }, now);
      return (s.lockedUntil.getTime() - now.getTime()) / 60_000;
    });
    expect(minutes).toEqual([...LOCK_MINUTES, LOCK_MINUTES[2]]);
  });

  it('un bloqueo vencido ya no bloquea', () => {
    expect(isLocked({ lockedUntil: new Date(now.getTime() - 1) }, now)).toBe(false);
  });

  it('mensaje en minutos u horas', () => {
    expect(lockMessage(new Date(now.getTime() + 15 * 60_000), now)).toBe(
      'Demasiados intentos. Vuelve a intentar en 15 minutos',
    );
    expect(lockMessage(new Date(now.getTime() + 24 * 60 * 60_000), now)).toBe(
      'Demasiados intentos. Vuelve a intentar en 24 horas',
    );
  });
});
