<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import authApi from '@/api/auth';
import { errorMessage } from '@/api/api';
import { Button } from '@/components/ui/button';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';
import PasswordInput from '@/components/ui/PasswordInput.vue';
import ResponsiveModal from '@/components/ui/ResponsiveModal.vue';
import { useNotify } from '@/composables/useNotify';

/**
 * Cambiar mi contraseña: la actual, la nueva y repetirla. Al guardar se cierran mis otras sesiones y esta sigue.
 * La regla de la contraseña la valida el servidor; aquí solo se revisa que las dos nuevas coincidan.
 */
const open = defineModel<boolean>('open', { required: true });
const notify = useNotify();
const form = reactive({ current: '', next: '', repeat: '' });
const saving = ref(false);
const formError = ref<string | null>(null);
const mismatch = computed(() => (form.repeat && form.next !== form.repeat ? 'Las contraseñas no coinciden' : null));

watch(open, (o) => {
  if (!o) return;
  Object.assign(form, { current: '', next: '', repeat: '' });
  formError.value = null;
});

const submit = async () => {
  formError.value = null;
  if (!form.current || !form.next) return (formError.value = 'Escribe tu contraseña actual y la nueva.');
  if (form.next !== form.repeat) return (formError.value = 'Las contraseñas nuevas no coinciden.');
  saving.value = true;
  try {
    await authApi.changePassword(form.current, form.next);
    open.value = false;
    notify.success('Contraseña actualizada. Se cerraron tus sesiones en otros equipos.');
  } catch (e) {
    formError.value = errorMessage(e);
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <ResponsiveModal v-model:open="open" title="Cambiar contraseña" description="Al guardar se cierran tus sesiones en otros equipos; en este sigues dentro." guard>
    <form id="password-form" class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <p v-if="formError" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ formError }}</p>
      <Field v-slot="{ id }" label="Contraseña actual" required><PasswordInput :id="id" v-model="form.current" autocomplete="current-password" required /></Field>
      <Field v-slot="{ id, describedBy }" label="Contraseña nueva" hint="De 8 a 72 caracteres, con al menos una letra y un número" required>
        <PasswordInput :id="id" v-model="form.next" autocomplete="new-password" :aria-describedby="describedBy" required />
      </Field>
      <Field v-slot="{ id, describedBy, invalid }" label="Repite la contraseña nueva" :error="mismatch" required>
        <PasswordInput :id="id" v-model="form.repeat" autocomplete="new-password" :aria-invalid="invalid || undefined" :aria-describedby="describedBy" required />
      </Field>
    </form>
    <template #footer="{ close }">
      <Button variant="outline" @click="close">Cancelar</Button>
      <LoadingButton type="submit" form="password-form" :loading="saving" loading-text="Guardando…">Cambiar contraseña</LoadingButton>
    </template>
  </ResponsiveModal>
</template>
