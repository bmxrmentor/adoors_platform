<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink } from 'vue-router';
import authApi from '@/api/auth';
import { errorMessage } from '@/api/api';
import { Input } from '@/components/ui/input';
import Field from '@/components/ui/Field.vue';
import LoadingButton from '@/components/ui/LoadingButton.vue';

const email = ref('');
const sending = ref(false);
const sent = ref(false);
const error = ref<string | null>(null);

const submit = async () => {
  error.value = null;
  sending.value = true;
  try {
    await authApi.forgot(email.value);
    // Siempre se muestra lo mismo: no revela si el correo existe
    sent.value = true;
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <h1 class="t-h2 mb-1">Recuperar contraseña</h1>

  <div v-if="sent" role="status" class="mt-4 flex flex-col gap-4">
    <p>Si hay una cuenta con ese correo, te mandamos un enlace para crear una contraseña nueva. Sirve una sola vez durante la próxima hora.</p>
    <RouterLink :to="{ name: 'login' }" class="text-primary underline underline-offset-4">Volver al acceso</RouterLink>
  </div>

  <form v-else class="mt-4 flex flex-col gap-4" novalidate @submit.prevent="submit">
    <p class="text-muted-foreground">Escribe tu correo y te mandamos un enlace.</p>
    <p v-if="error" role="alert" class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">{{ error }}</p>
    <Field v-slot="{ id }" label="Correo" required>
      <Input :id="id" v-model="email" type="email" autocomplete="email" inputmode="email" required />
    </Field>
    <LoadingButton type="submit" size="lg" block :loading="sending" loading-text="Enviando…">Enviar enlace</LoadingButton>
    <RouterLink :to="{ name: 'login' }" class="t-body-sm self-center text-primary underline underline-offset-4">Volver al acceso</RouterLink>
  </form>
</template>
