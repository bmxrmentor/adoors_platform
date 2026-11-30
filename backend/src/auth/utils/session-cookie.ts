import { CookieOptions, Response } from 'express';
import { SESSION_COOKIE } from '../../constants/session';

/** Una sola definición de la cookie para ponerla y para borrarla (deben coincidir path y flags). */
export const sessionCookieOptions = (secure: boolean): CookieOptions => ({
  httpOnly: true,
  secure,
  sameSite: 'strict',
  path: '/api',
});

export const setSessionCookie = (res: Response, token: string, maxAgeMs: number, secure: boolean) => {
  res.cookie(SESSION_COOKIE, token, { ...sessionCookieOptions(secure), maxAge: maxAgeMs });
};

export const clearSessionCookie = (res: Response, secure: boolean) => {
  res.clearCookie(SESSION_COOKIE, sessionCookieOptions(secure));
};
