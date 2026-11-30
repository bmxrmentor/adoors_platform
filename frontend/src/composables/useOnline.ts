import { useOnline as useVueUseOnline } from '@vueuse/core';

let shared: ReturnType<typeof useVueUseOnline> | null = null;

/** true si el navegador tiene conexión. Un solo listener compartido por toda la app. */
export const useOnline = () => (shared ??= useVueUseOnline());
