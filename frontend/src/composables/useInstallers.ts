import { ref } from 'vue';
import usersApi, { type StaffUser } from '@/api/users';

// Una sola consulta de instaladores activos para todas las tarjetas del tablero
let request: Promise<StaffUser[]> | null = null;
const installers = ref<StaffUser[]>([]);

/** Instaladores activos (cacheado en memoria mientras dure la sesión de la página). */
export const useInstallers = () => {
  request ??= usersApi
    .list({ status: 'ACTIVE', limit: 100 })
    .then((r) => (installers.value = r.data.items.filter((u) => u.role === 'INSTALLER')))
    .catch(() => {
      request = null;
      return [];
    });
  return installers;
};
