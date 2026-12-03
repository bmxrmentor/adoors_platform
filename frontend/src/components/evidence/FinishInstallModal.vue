<script setup lang="ts">
import { ref, watch } from 'vue';
import evidenceApi, { type AgendaItem } from '@/api/evidence';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import { useNotify } from '@/composables/useNotify';
import PhotoUploader from './PhotoUploader.vue';

/**
 * "Terminar": fotos de antes (opcionales), de después (obligatorias) y comentarios. Cada foto ya se subió al
 * elegirla; aquí solo se registran las claves y el servidor pasa la orden a Instalada.
 */
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ item: AgendaItem | null }>();
const emit = defineEmits<{ finished: [] }>();
const notify = useNotify();

const after = ref<string[]>([]);
const before = ref<string[]>([]);
const comments = ref('');
const saving = ref(false);
const error = ref<string | null>(null);
const photosError = ref<string | null>(null);
const afterUploader = ref<InstanceType<typeof PhotoUploader> | null>(null);
const beforeUploader = ref<InstanceType<typeof PhotoUploader> | null>(null);

watch(after, (list) => list.length && (photosError.value = null));
watch(open, (o) => {
  if (!o) return;
  after.value = [];
  before.value = [];
  comments.value = '';
  error.value = photosError.value = null;
});

const finish = async () => {
  if (!props.item) return;
  error.value = photosError.value = null;
  if (afterUploader.value?.busy() || beforeUploader.value?.busy()) return (error.value = 'Espera a que terminen de subirse las fotos.');
  if (!after.value.length) return (photosError.value = 'Agrega al menos una foto de evidencia.');
  saving.value = true;
  try {
    await evidenceApi.finish(props.item.id, { photoKeys: after.value, beforePhotoKeys: before.value, closingComments: comments.value.trim() || undefined });
    afterUploader.value?.clearDraft();
    beforeUploader.value?.clearDraft();
    notify.success('Instalación terminada');
    open.value = false;
    emit('finished');
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <ResponsiveModal v-model:open="open" title="Terminar instalación" :description="item ? `${item.folio} · ${item.client.businessName}` : ''" guard>
    <form v-if="item" id="finish-form" class="flex flex-col gap-5" novalidate @submit.prevent="finish">
      <p v-if="error" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ error }}</p>
      <PhotoUploader ref="beforeUploader" v-model="before" purpose="EVIDENCE_PHOTO" :owner-id="item.id" label="Fotos de antes (opcional)" empty-text="Sin fotos de antes." :draft-key="`before-${item.id}`" />
      <div>
        <PhotoUploader ref="afterUploader" v-model="after" purpose="EVIDENCE_PHOTO" :owner-id="item.id" label="Fotos de la instalación terminada *" empty-text="Agrega al menos una foto de evidencia." :draft-key="`after-${item.id}`" />
        <p v-if="photosError" role="alert" class="mt-2 text-sm font-medium text-destructive">{{ photosError }}</p>
      </div>
      <Field v-slot="{ id }" label="Comentarios (opcional)"><Textarea :id="id" v-model="comments" rows="3" /></Field>
    </form>
    <template #footer="{ close }">
      <Button variant="outline" @click="close">Cancelar</Button>
      <LoadingButton type="submit" form="finish-form" :loading="saving" loading-text="Terminando…">Terminar</LoadingButton>
    </template>
  </ResponsiveModal>
</template>
