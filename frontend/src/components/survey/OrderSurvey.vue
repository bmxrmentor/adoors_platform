<script setup lang="ts">
import { ref, watch } from 'vue';
import surveysApi, { type Survey } from '@/api/surveys';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import SurveyForm from './SurveyForm.vue';

/** Resumen del levantamiento dentro del detalle de la orden y acceso al formulario compartido. */
const props = defineProps<{ orderId: string; folio: string; canEdit: boolean; canChangeType: boolean }>();
const emit = defineEmits<{ changed: [] }>();

const survey = ref<Survey | null>(null);
const loaded = ref(false);
const failed = ref(false);
const form = ref(false);

const load = async () => {
  try {
    survey.value = (await surveysApi.get(props.orderId)).data.survey;
    failed.value = false;
  } catch {
    failed.value = true;
  } finally {
    loaded.value = true;
  }
};
watch(() => props.orderId, load, { immediate: true });
const onSaved = async () => {
  await load();
  emit('changed');
};
</script>

<template>
  <section aria-labelledby="sec-survey">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h3 id="sec-survey" class="t-label uppercase tracking-wide text-muted-foreground">Levantamiento</h3>
      <Button v-if="loaded && !failed && (canEdit || survey)" size="sm" variant="outline" @click="form = true">{{ !canEdit ? 'Ver' : survey ? 'Editar' : 'Capturar' }}</Button>
    </div>
    <p v-if="failed" class="t-body-sm text-muted-foreground">No se pudo cargar el levantamiento. <button type="button" class="underline" @click="load">Reintentar</button></p>
    <p v-else-if="loaded && !survey" class="t-body-sm text-muted-foreground">Aún no hay levantamiento.</p>
    <div v-else-if="survey" class="flex flex-col gap-1">
      <p class="font-medium">{{ survey.equipmentTypes.join(' · ') }}</p>
      <p v-if="survey.measurements.length" class="t-body-sm text-muted-foreground">{{ survey.measurements.map((m) => `${m.width} × ${m.height}`).join(' · ') }}</p>
      <p class="t-body-sm text-muted-foreground">{{ survey.photoKeys.length }} {{ survey.photoKeys.length === 1 ? 'foto' : 'fotos' }}</p>
      <Badge v-if="survey.editedByAdmin" variant="secondary" class="self-start">Editado por Administración</Badge>
    </div>
    <SurveyForm v-model:open="form" :order-id="orderId" :folio="folio" :readonly="!canEdit" :can-change-type="canChangeType" @saved="onSaved" />
  </section>
</template>
