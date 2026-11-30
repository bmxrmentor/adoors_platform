/** Nombre de la cookie de sesión (httpOnly). El front nunca la lee. */
export const SESSION_COOKIE = 'adoors_session';
/** Header que exige el CsrfGuard en métodos que escriben. */
export const CSRF_HEADER = 'x-requested-with';
export const CSRF_HEADER_VALUE = 'adoors';
/** Si al token le queda menos que esto, GET /auth/me lo renueva. */
export const SESSION_RENEW_BEFORE_MS = 2 * 24 * 60 * 60 * 1000;
