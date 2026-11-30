import axios, { AxiosError } from 'axios';

/**
 * Mismo dominio que el backend (Nest sirve esta SPA); en dev el proxy de Vite manda /api a :3000.
 * La sesión viaja sola en la cookie httpOnly `adoors_session`: aquí NO se guarda ni se lee ningún token.
 */
const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    // El CsrfGuard exige este header en todo POST/PUT/PATCH/DELETE
    'X-Requested-With': 'adoors',
  },
});

// 401 en una ruta protegida → la sesión ya no sirve: limpiar y mandar a /login
let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => (onUnauthorized = fn);

const AUTH_ENTRY = ['/auth/login', '/auth/forgot', '/auth/reset', '/auth/me'];

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    const url = error.config?.url ?? '';
    if (error.response?.status === 401 && !AUTH_ENTRY.some((u) => url.startsWith(u))) onUnauthorized();
    return Promise.reject(error);
  },
);

/** Mensaje legible del error del backend (Nest manda string o arreglo en `message`). */
export const errorMessage = (error: unknown, fallback = 'No se pudo completar. Intenta de nuevo'): string => {
  const e = error as AxiosError<{ message?: string | string[] }>;
  if (!e?.response) return 'Sin conexión. Revisa tu internet e intenta de nuevo';
  const msg = e.response.data?.message;
  const text = Array.isArray(msg) ? msg[0] : msg;
  if (e.response.status === 429) return text && !/throttler/i.test(text) ? text : 'Demasiados intentos. Espera un minuto';
  if (e.response.status >= 500) return 'El servidor tuvo un problema. Intenta en unos minutos';
  return text || fallback;
};

export const statusOf = (error: unknown): number | undefined => (error as AxiosError)?.response?.status;

export default api;
