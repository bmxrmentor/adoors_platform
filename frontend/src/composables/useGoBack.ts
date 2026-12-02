import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { HOME } from '@/router/nav';
import { useSessionStore } from '@/stores/session';

/**
 * "Volver" de cada vista. Si hay historial dentro de la app, regresa a donde estabas; si se entró directo por un
 * enlace (o desde la app instalada), lleva al inicio del rol. No se ofrece en el propio inicio sin historial,
 * porque ahí no hay a dónde volver.
 */
export const useGoBack = () => {
  const router = useRouter();
  const route = useRoute();
  const session = useSessionStore();

  const home = computed(() => HOME[session.role ?? 'SELLER']);
  /** vue-router guarda la ubicación anterior en `history.state.back`; es nula al entrar directo */
  const hasHistory = () => !!window.history.state?.back;

  const canGoBack = computed(() => {
    void route.fullPath; // se recalcula al cambiar de pantalla (history.state no es reactivo)
    return hasHistory() || route.path !== home.value;
  });

  const goBack = () => (hasHistory() ? router.back() : router.replace(home.value));

  return { canGoBack, goBack };
};
