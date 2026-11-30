import { createHash, randomBytes } from 'crypto';

/** Token aleatorio de 256 bits para links de un solo uso (reset, invitación, tutor). */
export const generateSecureToken = (): string => randomBytes(32).toString('base64url');

/** Solo se guarda el hash: si se filtra la BD, los links no sirven. */
export const hashSecureToken = (token: string): string =>
  createHash('sha256').update(token, 'utf8').digest('hex');
