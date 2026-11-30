import { computed, onMounted, ref, shallowRef, type Ref } from 'vue';
import { errorMessage } from '@/api/api';

/** Tiempo antes de mostrar el skeleton (evita parpadeo si la respuesta es rápida). */
export const SKELETON_DELAY_MS = 150;

export interface AsyncState<T> {
  data: Ref<T | null>;
  /** true solo si la carga ya tardó más de SKELETON_DELAY_MS */
  loading: Ref<boolean>;
  /** true mientras hay una petición en curso (aunque no se muestre skeleton) */
  busy: Ref<boolean>;
  error: Ref<string | null>;
  isEmpty: Ref<boolean>;
  reload: () => Promise<void>;
}

/**
 * Estados de una vista con datos: loading (skeleton) · empty · error · success.
 * En desarrollo se puede forzar un estado con ?state=loading|empty|error.
 */
export function useAsync<T>(
  fn: () => Promise<T>,
  opts: { immediate?: boolean; isEmpty?: (data: T) => boolean } = {},
): AsyncState<T> {
  const data = shallowRef<T | null>(null) as Ref<T | null>;
  const loading = ref(false);
  const busy = ref(false);
  const error = ref<string | null>(null);

  const forced = import.meta.env.DEV ? new URLSearchParams(location.search).get('state') : null;

  const reload = async () => {
    if (forced === 'loading') {
      loading.value = true;
      return;
    }
    if (forced === 'error') {
      error.value = 'No se pudo cargar. Revisa tu conexión e intenta de nuevo';
      return;
    }
    busy.value = true;
    error.value = null;
    const timer = setTimeout(() => (loading.value = true), SKELETON_DELAY_MS);
    try {
      data.value = await fn();
      if (forced === 'empty') data.value = (Array.isArray(data.value) ? [] : null) as T;
    } catch (e) {
      error.value = errorMessage(e, 'No se pudo cargar. Intenta de nuevo');
    } finally {
      clearTimeout(timer);
      loading.value = false;
      busy.value = false;
    }
  };

  const isEmpty = computed(() => {
    if (busy.value || loading.value || error.value) return false;
    const d = data.value;
    if (d === null || d === undefined) return forced === 'empty';
    if (opts.isEmpty) return opts.isEmpty(d);
    return Array.isArray(d) ? d.length === 0 : false;
  });

  if (opts.immediate !== false) onMounted(reload);

  return { data, loading, busy, error, isEmpty, reload };
}
