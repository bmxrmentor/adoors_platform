<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { Plus, Trash2 } from '@lucide/vue';
import surveysApi, { type Survey } from '@/api/surveys';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import ErrorState from '@/components/ui/ErrorState.vue';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import NativeSelect from '@/components/ui/NativeSelect.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import PhotoUploader from '@/components/evidence/PhotoUploader.vue';
import { useNotify } from '@/composables/useNotify';
import { SERVICE_TYPES, type ServiceType } from '@/utils/labels';
import { needsMeasurements, pieceToText, textToPiece } from '@/utils/survey';

/**
 * Levantamiento técnico: UN formulario compartido por Administración y vendedor. Equipos, medidas (texto libre),
 * notas y fotos. Venta de accesorios no lleva medidas: las piezas van como "2 × Control remoto". El instalador
 * lo ve en solo lectura. Qué etapa mueve (el primero → Esperando cotización) lo decide el servidor.
 */
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ orderId: string; folio: string; readonly?: boolean; canChangeType?: boolean }>();
const emit = defineEmits<{ saved: [] }>();
const notify = useNotify();

const loading = ref(false);
const loadError = ref<string | null>(null);
const existing = ref<Survey | null>(null);
const serviceType = ref<ServiceType>('EQUIPMENT_SALE');

const equipment = ref<string[]>(['']);
const pieces = ref<Array<{ piece: string; quantity: string }>>([{ piece: '', quantity: '1' }]);
const measurements = ref<Array<{ width: string; height: string; equipment: string }>>([{ width: '', height: '', equipment: '' }]);
const notes = ref('');
const photos = ref<string[]>([]);
const uploader = ref<InstanceType<typeof PhotoUploader> | null>(null);
const saving = ref(false);
const formError = ref<string | null>(null);
const errors = reactive<{ equipment: string | null; measurements: string | null }>({ equipment: null, measurements: null });

const accessories = computed(() => !needsMeasurements(serviceType.value));

const fill = (s: Survey | null) => {
  existing.value = s;
  const eq = s?.equipmentTypes ?? [];
  equipment.value = serviceType.value === 'ACCESSORIES_SALE' ? [''] : eq.length ? [...eq] : [''];
  pieces.value = serviceType.value === 'ACCESSORIES_SALE' && eq.length ? eq.map(textToPiece) : [{ piece: '', quantity: '1' }];
  measurements.value = s?.measurements.length ? s.measurements.map((m) => ({ ...m })) : [{ width: '', height: '', equipment: '' }];
  notes.value = s?.sellerNotes ?? '';
  photos.value = [...(s?.photoKeys ?? [])];
};

const load = async () => {
  loading.value = true;
  loadError.value = formError.value = errors.equipment = errors.measurements = null;
  try {
    const { data } = await surveysApi.get(props.orderId);
    serviceType.value = data.serviceType;
    fill(data.survey);
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
};
watch([open, () => props.orderId], ([o]) => o && load(), { immediate: true });

// Al cambiar equipo ↔ accesorios la lista de equipos se reinicia para no mezclar formatos
const onType = () => {
  equipment.value = [''];
  pieces.value = [{ piece: '', quantity: '1' }];
};

const save = async () => {
  formError.value = errors.equipment = errors.measurements = null;
  const equipmentTypes = accessories.value ? pieces.value.filter((p) => p.piece.trim()).map(pieceToText) : equipment.value.map((e) => e.trim()).filter(Boolean);
  if (!equipmentTypes.length) errors.equipment = accessories.value ? 'Agrega al menos una pieza.' : 'Agrega al menos un equipo.';
  const rows = accessories.value ? [] : measurements.value.filter((m) => m.width.trim() || m.height.trim());
  if (!accessories.value) {
    if (rows.some((m) => !m.width.trim() || !m.height.trim())) errors.measurements = 'Cada medida necesita ancho y alto.';
    else if (!rows.length) errors.measurements = 'Agrega al menos una medida con ancho y alto.';
  }
  if (errors.equipment || errors.measurements) return;
  if (uploader.value?.busy()) return (formError.value = 'Espera a que terminen de subirse las fotos.');
  saving.value = true;
  try {
    await surveysApi.save(props.orderId, {
      ...(props.canChangeType ? { serviceType: serviceType.value } : {}),
      equipmentTypes, measurements: rows, sellerNotes: notes.value.trim() || undefined, photoKeys: photos.value,
    });
    uploader.value?.clearDraft();
    notify.success('Levantamiento guardado');
    open.value = false;
    emit('saved');
  } catch (e) {
    formError.value = errorMessage(e);
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <ResponsiveModal v-model:open="open" title="Levantamiento técnico" :description="`${folio}${existing?.editedByAdmin ? ' · Editado por Administración' : ''}`" wide :guard="!readonly">
    <div v-if="loading" class="flex flex-col gap-3" aria-hidden="true"><Skeleton class="h-10 w-full" /><Skeleton class="h-24 w-full" /><Skeleton class="h-24 w-full" /></div>
    <ErrorState v-else-if="loadError" :message="loadError" @retry="load" />
    <!-- Solo lectura (instalador) sin levantamiento: aviso, no un formulario vacío con "Medidas *" (Edgar creía que se las pedían) -->
    <p v-else-if="readonly && !existing" class="rounded-md bg-muted p-4 text-muted-foreground">Todavía no hay levantamiento de esta orden. Lo captura ventas u oficina; tú no tienes que llenar nada aquí.</p>

    <form v-else id="survey-form" class="flex flex-col gap-5" novalidate @submit.prevent="save">
      <p v-if="formError" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ formError }}</p>

      <Field v-if="canChangeType && !readonly" v-slot="{ id }" label="Tipo de servicio">
        <NativeSelect :id="id" v-model="serviceType" @update:model-value="onType"><option v-for="t in SERVICE_TYPES" :key="t.value" :value="t.value">{{ t.label }}</option></NativeSelect>
      </Field>

      <!-- Equipos / piezas -->
      <fieldset class="flex flex-col gap-2">
        <legend class="mb-1 text-sm font-medium">{{ accessories ? 'Piezas' : 'Equipos' }}<span v-if="!readonly" class="text-destructive" aria-hidden="true"> *</span></legend>
        <template v-if="accessories">
          <div v-for="(p, i) in pieces" :key="i" class="flex items-center gap-2">
            <Input v-model="p.quantity" type="number" inputmode="numeric" min="1" class="w-20 shrink-0" :aria-label="`Cantidad de la pieza ${i + 1}`" :disabled="readonly" />
            <Input v-model="p.piece" :aria-label="`Pieza ${i + 1}`" placeholder="Control remoto" :disabled="readonly" autocomplete="off" />
            <Button v-if="!readonly && pieces.length > 1" type="button" variant="ghost" size="icon" :aria-label="`Quitar pieza ${i + 1}`" @click="pieces.splice(i, 1)"><Trash2 aria-hidden="true" /></Button>
          </div>
          <Button v-if="!readonly" type="button" variant="outline" size="sm" class="self-start" @click="pieces.push({ piece: '', quantity: '1' })"><Plus aria-hidden="true" /> Agregar pieza</Button>
        </template>
        <template v-else>
          <div v-for="(_, i) in equipment" :key="i" class="flex items-center gap-2">
            <Input v-model="equipment[i]" :aria-label="`Equipo ${i + 1}`" placeholder="Puerta enrollable" :disabled="readonly" autocomplete="off" />
            <Button v-if="!readonly && equipment.length > 1" type="button" variant="ghost" size="icon" :aria-label="`Quitar equipo ${i + 1}`" @click="equipment.splice(i, 1)"><Trash2 aria-hidden="true" /></Button>
          </div>
          <Button v-if="!readonly" type="button" variant="outline" size="sm" class="self-start" @click="equipment.push('')"><Plus aria-hidden="true" /> Agregar equipo</Button>
        </template>
        <p v-if="errors.equipment" role="alert" class="text-sm font-medium text-destructive">{{ errors.equipment }}</p>
      </fieldset>

      <!-- Medidas -->
      <fieldset v-if="!accessories" class="flex flex-col gap-2">
        <legend class="mb-1 text-sm font-medium">Medidas<span v-if="!readonly" class="text-destructive" aria-hidden="true"> *</span></legend>
        <div v-for="(m, i) in measurements" :key="i" class="grid grid-cols-2 gap-2 rounded-lg border p-2 sm:grid-cols-[1fr_1fr_1.4fr_auto]">
          <Input v-model="m.width" :aria-label="`Ancho de la medida ${i + 1}`" placeholder="Ancho (3.20)" :disabled="readonly" autocomplete="off" />
          <Input v-model="m.height" :aria-label="`Alto de la medida ${i + 1}`" placeholder="Alto (2 m 50)" :disabled="readonly" autocomplete="off" />
          <Input v-model="m.equipment" class="col-span-2 sm:col-span-1" :aria-label="`Equipo de la medida ${i + 1}`" placeholder="Para qué equipo (opcional)" :disabled="readonly" autocomplete="off" />
          <Button v-if="!readonly && measurements.length > 1" type="button" variant="ghost" size="icon" class="col-span-2 sm:col-span-1" :aria-label="`Quitar medida ${i + 1}`" @click="measurements.splice(i, 1)"><Trash2 aria-hidden="true" /></Button>
        </div>
        <Button v-if="!readonly" type="button" variant="outline" size="sm" class="self-start" @click="measurements.push({ width: '', height: '', equipment: '' })"><Plus aria-hidden="true" /> Agregar medida</Button>
        <p v-if="errors.measurements" role="alert" class="text-sm font-medium text-destructive">{{ errors.measurements }}</p>
      </fieldset>

      <Field v-slot="{ id }" label="Notas para cotizar e instalar" hint="Lo que el instalador debe saber del lugar (se le muestra en su agenda).">
        <Textarea :id="id" v-model="notes" rows="3" :disabled="readonly" />
      </Field>

      <PhotoUploader ref="uploader" v-model="photos" purpose="SURVEY_PHOTO" :owner-id="orderId" label="Fotos del lugar" empty-text="Aún no hay fotos del lugar." :draft-key="`survey-${orderId}`" :disabled="readonly" />
    </form>

    <template #footer="{ close }">
      <Button variant="outline" @click="close">{{ readonly ? 'Cerrar' : 'Cancelar' }}</Button>
      <LoadingButton v-if="!readonly && !loading && !loadError" type="submit" form="survey-form" :loading="saving" loading-text="Guardando…">Guardar levantamiento</LoadingButton>
    </template>
  </ResponsiveModal>
</template>
