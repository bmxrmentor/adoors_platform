<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { CalendarClock, User } from '@lucide/vue';
import ordersApi, { type Order, type UpdateOrderInput } from '@/api/orders';
import { errorMessage } from '@/api/api';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import { useInstallers } from '@/composables/useInstallers';
import { useNotify } from '@/composables/useNotify';
import { fromLocalInput, toLocalInput } from '@/utils/format';

/**
 * Asignación rápida en la tarjeta del Pipeline General (como en Lovable): instalador, fecha de instalación
 * y notas (las ve también el instalador en su agenda). Siempre visibles, haya o no instalador. Cada campo se guarda solo al cambiarlo / salir de él.
 */
const props = defineProps<{ order: Order }>();
const emit = defineEmits<{ changed: [order: Order] }>();
const notify = useNotify();

const installers = useInstallers();

const installerId = ref('');
const scheduledAt = ref('');
const notes = ref('');
const sync = () => {
  installerId.value = props.order.installer?.id ?? '';
  scheduledAt.value = toLocalInput(props.order.scheduledAt);
  notes.value = props.order.notes ?? '';
};
watch(() => props.order, sync, { immediate: true });

const saving = ref(false);
const save = async (patch: UpdateOrderInput) => {
  saving.value = true;
  try {
    const { data } = await ordersApi.update(props.order.id, patch);
    notify.success('Guardado');
    emit('changed', data);
  } catch (e) {
    notify.error(errorMessage(e));
    sync();
  } finally {
    saving.value = false;
  }
};

const onInstaller = (v?: string) => {
  installerId.value = v ?? '';
  if (installerId.value !== (props.order.installer?.id ?? '')) save({ installerId: installerId.value || null });
};
const onDate = () => {
  if (!saving.value && scheduledAt.value !== toLocalInput(props.order.scheduledAt)) save({ scheduledAt: fromLocalInput(scheduledAt.value) });
};
const onNotes = () => {
  if (!saving.value && notes.value.trim() !== (props.order.notes ?? '').trim()) save({ notes: notes.value.trim() });
};

const current = computed(() => props.order.installer);
</script>

<template>
  <div class="mt-3 flex flex-col gap-2 border-t pt-3" draggable="false" @dragstart.stop.prevent @mousedown.stop>
    <label class="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground" :for="`inst-${order.id}`">
      <User class="size-3.5" aria-hidden="true" /> Instalador
    </label>
    <NativeSelect :id="`inst-${order.id}`" class="h-9 text-sm" :model-value="installerId" :disabled="saving" @update:model-value="onInstaller">
      <option value="">Sin asignar</option>
      <option v-for="u in installers" :key="u.id" :value="u.id">{{ u.fullName }}</option>
      <option v-if="current && !installers.some((u) => u.id === current!.id)" :value="current.id">{{ current.fullName }}</option>
    </NativeSelect>

    <label class="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground" :for="`date-${order.id}`">
      <CalendarClock class="size-3.5" aria-hidden="true" /> Fecha y hora de instalación
    </label>
    <Input :id="`date-${order.id}`" v-model="scheduledAt" type="datetime-local" class="h-9 text-sm" :disabled="saving" @blur="onDate" />
    <Textarea
      v-model="notes"
      rows="2"
      class="text-sm"
      placeholder="Notas (las ve el instalador): material, acceso, horario del cliente…"
      :aria-label="`Notas de ${order.folio}`"
      :disabled="saving"
      @blur="onNotes"
    />
  </div>
</template>
