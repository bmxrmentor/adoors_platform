/** Intentos fallidos seguidos antes de bloquear. */
export const MAX_FAILED_ATTEMPTS = 5;
/** Bloqueo progresivo: 1er bloqueo 15 min, 2º 1 h, 3º en adelante 24 h. */
export const LOCK_MINUTES = [15, 60, 24 * 60];

export interface LockState {
  failedAttempts: number;
  lockedUntil: Date | null;
  lockCount: number;
}

export const isLocked = (state: Pick<LockState, 'lockedUntil'>, now = new Date()): boolean =>
  !!state.lockedUntil && state.lockedUntil.getTime() > now.getTime();

/** Nuevo estado después de un intento fallido (función pura). */
export const registerFailure = (state: LockState, now = new Date()): LockState => {
  const attempts = (state.failedAttempts ?? 0) + 1;
  if (attempts < MAX_FAILED_ATTEMPTS) {
    return { ...state, failedAttempts: attempts };
  }
  const level = state.lockCount ?? 0;
  const minutes = LOCK_MINUTES[Math.min(level, LOCK_MINUTES.length - 1)];
  return {
    failedAttempts: 0,
    lockedUntil: new Date(now.getTime() + minutes * 60_000),
    lockCount: level + 1,
  };
};

export const CLEAN_LOCK: LockState = { failedAttempts: 0, lockedUntil: null, lockCount: 0 };

export const lockMessage = (until: Date, now = new Date()): string => {
  const minutes = Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000));
  const wait = minutes >= 120 ? `${Math.ceil(minutes / 60)} horas` : `${minutes} minutos`;
  return `Demasiados intentos. Vuelve a intentar en ${wait}`;
};
