import * as jwt from 'jsonwebtoken';
import { AuthTokenResult, PayloadToken } from '../auth/interfaces/auth.interface';

export const signToken = (payload: PayloadToken, secret: string, expiresIn: string): string =>
  jwt.sign(payload, secret, {
    algorithm: 'HS256',
    expiresIn: expiresIn as jwt.SignOptions['expiresIn'],
  });

/**
 * Se VERIFICA la firma y la expiración (igual que en la tanda).
 * Regresa el payload o un string con el motivo del error.
 */
export const verifyToken = (token: string, secret: string): AuthTokenResult | string => {
  try {
    return jwt.verify(token, secret, { algorithms: ['HS256'] }) as AuthTokenResult;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) return 'Expired Token';
    return 'Invalid token';
  }
};
