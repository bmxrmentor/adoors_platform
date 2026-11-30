import { createHash, randomBytes } from 'crypto';

export const SHARE_DEFAULT_DAYS = 30;

/** Token aleatorio de 256 bits (base64url). Se entrega una vez; en la base solo vive su hash. */
export const newShareToken = (): string => randomBytes(32).toString('base64url');
export const hashShareToken = (token: string): string => createHash('sha256').update(token).digest('hex');
/** ¿Tiene la forma de un token nuestro? Descarta basura antes de consultar la base. */
export const looksLikeShareToken = (token: string): boolean => /^[A-Za-z0-9_-]{43}$/.test(token);
export const shareExpiry = (days = SHARE_DEFAULT_DAYS, now = new Date()): Date => new Date(now.getTime() + days * 86_400_000);
