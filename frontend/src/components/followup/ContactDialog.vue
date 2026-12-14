<script setup lang="ts">
import { ref, watch } from 'vue';
import ordersApi, { type Order } from '@/api/orders';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import { useNotify } from '@/composables/useNotify';
import { CONTACT_MEDIUMS, type ContactMedium } from '@/utils/labels';

/**
 * "Registré contacto": medio (por omisión, llamada) y nota opcional. La fecha y el último contacto los pone el
 * servidor; el botón se deshabilita mientras guarda para no duplicar.
 */
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ orderId: string; folio: string; asNote?: boolean }>();
const emit = defineEmits<{ saved: [order: Order] }>();
const notify = useNotify();

const medium = ref<ContactMedium>('CALL');
const note = ref('');
const sending = ref(false);
const error = ref<string | null>(null);

watch(open, (o) => {
  if (!o) return;
  medium.value = 'CALL';
  note.value = '';
  error.value = null;
});

const submit = async () => {
  error.value = null;
  sending.value = true;
  try {
    const { data } = await ordersApi.addContact(props.orderId, { medium: medium.value, note: note.value.trim() || undefined });
    notify.success('Contacto registrado');
    open.value = false;
    emit('saved', data);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <ResponsiveModal v-model:open="open" :title="asNote ? 'Agregar nota' : 'Registrar contacto'" :description="folio" guard>
    <form :id="`contact-form-${orderId}`" class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <p v-if="error" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ error }}</p>
      <fieldset>
        <legend class="t-label mb-2">{{ asNote ? '¿Por dónde fue?' : '¿Cómo lo contactaste?' }}</legend>
        <div class="flex flex-wrap gap-2">
          <Button
            v-for="m in CONTACT_MEDIUMS"
            :key="m.value"
            type="button"
            :aria-pressed="medium === m.value"
            :variant="medium === m.value ? 'default' : 'outline'"
            class="min-h-11"
            @click="medium = m.value"
          >
            {{ m.label }}
          </Button>
        </div>
      </fieldset>
      <Field v-slot="{ id }" :label="asNote ? '¿Qué está pasando?' : '¿Qué te dijo?'" :hint="asNote ? 'Ej. esperando material, el cliente pidió cambiar la fecha…' : 'Opcional'">
        <Textarea :id="id" v-model="note" rows="3" maxlength="2000" placeholder="Ej. lo está platicando con su socio, le marco el viernes…" />
      </Field>
    </form>
    <template #footer="{ close }">
      <Button variant="outline" @click="close">Cancelar</Button>
      <LoadingButton type="submit" :form="`contact-form-${orderId}`" :loading="sending" loading-text="Guardando…">Guardar contacto</LoadingButton>
    </template>
  </ResponsiveModal>
</template>
