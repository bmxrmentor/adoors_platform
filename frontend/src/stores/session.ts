import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import authApi from '@/api/auth';
import { statusOf } from '@/api/api';
import type { SessionResponse, SessionUser } from '@/api/types';

/**
 * El front no ve el token (cookie httpOnly). Sabe quién es con GET /auth/me al cargar.
 * `status`: 'unknown' mientras no se ha preguntado, luego 'authenticated' o 'guest'.
 */
export const useSessionStore = defineStore('session', () => {
  const user = ref<SessionUser | null>(null);
  const status = ref<'unknown' | 'authenticated' | 'guest'>('unknown');
  let pending: Promise<void> | null = null;

  const isAuthenticated = computed(() => status.value === 'authenticated');
  const role = computed(() => user.value?.role ?? null);
  /** Comodidad de la interfaz: la regla real vive en el backend. */
  const isOperations = computed(() => ['SUPERADMIN', 'DIRECTOR', 'ADMIN'].includes(role.value ?? ''));
  /** Finanzas globales y paneles de Dirección (Superadmin y Director). */
  const isDirection = computed(() => role.value === 'SUPERADMIN' || role.value === 'DIRECTOR');

  const set = (data: SessionResponse) => {
    user.value = data.user;
    status.value = 'authenticated';
  };

  const clear = () => {
    user.value = null;
    status.value = 'guest';
  };

  /** Una sola llamada a /auth/me aunque varias rutas la pidan a la vez. */
  const load = (force = false): Promise<void> => {
    if (!force && status.value !== 'unknown') return Promise.resolve();
    pending ??= authApi
      .me()
      .then(({ data }) => set(data))
      .catch((error) => {
        if (statusOf(error) === 401) clear();
        else throw error;
      })
      .finally(() => (pending = null));
    return pending;
  };

  const login = async (email: string, password: string) => {
    const { data } = await authApi.login(email, password);
    set(data);
  };

  const logout = async (everywhere = false) => {
    try {
      await (everywhere ? authApi.logoutAll() : authApi.logout());
    } finally {
      clear();
    }
  };

  return { user, status, isAuthenticated, role, isOperations, isDirection, load, login, logout, clear };
});
