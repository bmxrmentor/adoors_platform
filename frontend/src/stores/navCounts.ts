import { defineStore } from 'pinia';
import { ref } from 'vue';
import ordersApi from '@/api/orders';

/**
 * Globos rojos del menú (pendientes del Pipeline). El número lo cuenta el servidor; aquí solo se guarda y se
 * refresca. Si falla la consulta se queda con el último valor: el menú nunca debe estorbar ni mostrar errores.
 */
export const useNavCountsStore = defineStore('navCounts', () => {
  const pipeline = ref<number | null>(null);
  const mine = ref(0);

  const refresh = async () => {
    try {
      const { data } = await ordersApi.pendingCount();
      pipeline.value = data.pipeline;
      mine.value = data.mine;
    } catch {
      /* sin globo antes que un aviso de error */
    }
  };

  const reset = () => {
    pipeline.value = null;
    mine.value = 0;
  };

  return { pipeline, mine, refresh, reset };
});
